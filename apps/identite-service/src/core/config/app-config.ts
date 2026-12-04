export interface DatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  name: string;
  /** Applique les migrations en attente au démarrage (défaut : vrai). */
  migrationsRun: boolean;
}

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
}

export interface JwtConfig {
  /** Dossier des clés privées RS256 (<kid>.pem) ; vide en développement : clé éphémère. */
  keysDir?: string;
  /** Clé de signature active ; par défaut la dernière par ordre alphabétique. */
  activeKid?: string;
  issuer: string;
  audience: string;
}

export interface AppConfig {
  nodeEnv: string;
  port: number;
  database: DatabaseConfig;
  redis: RedisConfig;
  jwt: JwtConfig;
  /** Identifiants clients OAuth acceptés comme audience des idToken Google. */
  googleClientIds: string[];
  /** Origines de la plateforme web : leurs réponses passent le jeton de rafraîchissement en cookie. */
  webOrigins: string[];
  /** Adresse de la plateforme web d'administration (liens d'activation des administrateurs). */
  webAdminUrl: string;
  /** console : codes affichés dans le journal (développement) ; reel : e-mail et SMS. */
  notification: 'console' | 'reel';
}
