export interface DatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  name: string;
}

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
}

export interface TokenConfig {
  activeKid?: string;
  privateKey?: string;
  publicKeys: Record<string, string>;
  issuer: string;
  audience: string;
  expiresInSeconds: number;
}

export interface SecurityConfig {
  attemptLimitHashKey?: string;
}

export interface AppConfig {
  port: number;
  database: DatabaseConfig;
  redis: RedisConfig;
  tokens: TokenConfig;
  security: SecurityConfig;
}
