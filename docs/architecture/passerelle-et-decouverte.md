# Passerelle d'API et découverte de services (Consul)

## Vue d'ensemble

```
clients (mobile, web) ──HTTP──▶ api-gateway :3000 ──▶ identite-service :3001 (n instances)
                                    │   ▲                    │
                     résolution     │   │ enregistrement     │ enregistrement + sonde /health/live
                                    ▼   │                    ▼
                                  Consul :8500  ◀─────── discovery :3002 (lecture du registre)
```

- **Consul** est le registre : chaque instance s'y enregistre au démarrage avec une sonde HTTP
  (`GET /health/live` toutes les 10 s). Une instance dont la sonde échoue n'est plus proposée,
  puis elle est retirée au bout d'une minute.
- **`libs/consul`** (`@app/consul`) est commun à tous les microservices :
  - `ConsulModule.forRoot({ serviceName, defaultPort })` : configuration, client Consul et sonde
    `GET /health/live` ;
  - `ServiceRegistrar` : enregistrement après `app.listen()` (retenté avec un délai croissant si
    Consul est injoignable, sans bloquer le démarrage) et retrait à l'arrêt ;
  - `ServiceResolver` : instance saine d'un service, choisie à tour de rôle. La liste est gardée
    en cache 5 s, et la dernière liste connue reste utilisée si Consul tombe.
- **`apps/api-gateway`** est le point d'entrée unique des clients :
  - la table `gateway.routes.ts` associe un préfixe à un service Consul. Les chemins ne sont
    pas réécrits ;
  - les requêtes sont transmises en flux continu ; la passerelle n'analyse pas les corps ;
  - en-têtes ajoutés : `X-Forwarded-For`, `X-Forwarded-Proto`, `X-Forwarded-Host` et
    `X-Request-Id`. Ce dernier reprend celui du client s'il est valide, sinon il est généré, et
    il est renvoyé dans la réponse ;
  - helmet, et CORS limité à `GATEWAY_CORS_ORIGINS` avec les cookies autorisés (le jeton de
    rafraîchissement du client web voyage dans un cookie) ;
  - les erreurs de la passerelle sont au format Problem Details, comme celles des services
    (voir le tableau ci-dessous).
- **`apps/discovery`** est une API interne, en lecture seule, de supervision du registre
  (BF-ADM-13). Les services ne passent pas par elle pour se trouver : ils interrogent Consul
  directement.
  - `GET /api/v1/discovery/status` : agent joignable, leader élu ;
  - `GET /api/v1/discovery/services` : services et résumé de leur santé ;
  - `GET /api/v1/discovery/services/:nom` : instances et détail des sondes.

| Code | HTTP | Cas |
|---|---|---|
| `ROUTE_INCONNUE` | 404 | chemin absent de la table de routage |
| `SERVICE_INDISPONIBLE` | 503 | aucune instance saine, Consul injoignable sans cache, ou instance qui refuse la connexion |
| `ERREUR_PASSERELLE` | 502 | le service a coupé la connexion de façon inattendue |
| `DELAI_DEPASSE` | 504 | pas de réponse dans `GATEWAY_UPSTREAM_TIMEOUT_MS` |

Ce que la passerelle ne fait pas, conformément au cahier de conception :

- **Vérification des jetons** : chaque microservice vérifie lui-même le JWT RS256 avec la clé
  publiée sur `/.well-known/jwks.json`.
- **Limitation des tentatives** : elle est faite par le service d'identité, dans Redis, par
  identifiant et par adresse IP. Ce service lit l'adresse du client dans `X-Forwarded-For`
  (`trust proxy`).

## Lancer en local

Avec Docker (Consul, passerelle, discovery et identité) :

```bash
docker compose up --build
docker compose up --build --scale identite-service=2   # répartition entre deux instances
```

Interfaces : Consul sur http://localhost:8500, passerelle sur http://localhost:3000 et discovery
sur http://localhost:3002.

Sans Docker pour les services, avec Consul lancé seul (`docker compose up consul`) :

```bash
npx nest build identite-service && CONSUL_CHECK_ADDRESS=host.docker.internal PORT=3001 node dist/apps/identite-service/main.js
npx nest build api-gateway && CONSUL_CHECK_ADDRESS=host.docker.internal PORT=3000 node dist/apps/api-gateway/main.js
```

`CONSUL_CHECK_ADDRESS` indique à Consul, qui tourne dans Docker, comment joindre la sonde d'un
service lancé sur la machine. Toutes les variables sont décrites dans `.env.example`.

## Ajouter un microservice

1. Importer `ConsulModule.forRoot({ serviceName: 'mon-service', defaultPort: 30xx })`.
2. Dans `main.ts`, après `app.listen(port)`, appeler `await app.get(ServiceRegistrar).start()`,
   puis `app.enableShutdownHooks()`.
3. Ajouter ses préfixes dans `apps/api-gateway/src/gateway.routes.ts`.
4. Ajouter le service dans `docker-compose.yml`.
