# Persistance et authentification

Le service d'identite utilise PostgreSQL pour les comptes et les sessions, et Redis
pour les codes OTP, les limites de demandes et la liste de revocation des jetons
d'acces.

## Configuration locale

Definir `POSTGRES_PASSWORD` avant de lancer les services :

```powershell
$env:POSTGRES_PASSWORD = "<secret-local>"
docker compose up -d postgres redis
$env:DATABASE_URL = "postgres://lightway:$($env:POSTGRES_PASSWORD)@localhost:5432/lightway"
$env:REDIS_URL = "redis://localhost:6379"
```

Le service exige egalement `CODE_HASH_SECRET` (au moins 32 caracteres) et
`JWT_PRIVATE_KEY`. `JWT_KEY_ID` identifie la cle de signature active; il vaut
`active` par defaut. Les anciennes cles publiques peuvent etre conservees pendant
une rotation dans `JWT_PUBLIC_KEYS`, un objet JSON dont les cles sont les `kid`
et les valeurs les cles PEM publiques.

Les migrations TypeORM sont executees au demarrage du service. La synchronisation
automatique du schema est desactivee; les changements de schema doivent passer par
une migration versionnee.

## Sessions et invalidation

Les jetons de rafraichissement sont conserves sous forme d'empreinte SHA-256 dans
PostgreSQL. Chaque rotation marque l'ancien jeton comme utilise et cree son
remplacant dans la meme transaction. La re-presentation d'un jeton utilise revoque
toute sa famille.

Les familles et les jetons d'acces sont aussi suivis dans PostgreSQL. Les `jti`
revoques sont mis en cache dans Redis jusqu'a l'expiration de leur jeton. Les routes
protegees doivent utiliser `AccessTokenGuard`, qui verifie la signature, le `kid`,
le `jti` et l'etat durable de la famille de session.

## Reinitialisation du mot de passe

Le code est reserve atomiquement dans Redis avant la transaction PostgreSQL. Si la
transaction echoue, la reservation est liberee. La transaction enregistre l'identifiant
de l'operation, le nouveau hash du mot de passe et la revocation des sessions. Ce
marqueur durable empeche le rejeu du code si Redis devient indisponible apres le
commit; le code n'est finalise dans Redis qu'apres la transaction.
