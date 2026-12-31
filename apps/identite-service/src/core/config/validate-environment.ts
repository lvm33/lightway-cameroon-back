import type { AppConfig } from './app-config';

/**
 * Configuration typée et validée au démarrage : une valeur invalide arrête le service
 * avec un message explicite plutôt que de provoquer une erreur plus tard.
 */
export function validateEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const nodeEnv = readString(environment.NODE_ENV, 'NODE_ENV', 'development');
  const production = nodeEnv === 'production';
  const config: AppConfig = {
    nodeEnv,
    port: readPort(environment.PORT, 'PORT', 3001),
    database: {
      host: readString(environment.DATABASE_HOST, 'DATABASE_HOST', 'localhost'),
      port: readPort(environment.DATABASE_PORT, 'DATABASE_PORT', 5432),
      username: readString(
        environment.DATABASE_USER,
        'DATABASE_USER',
        'postgres',
      ),
      password: readString(
        environment.DATABASE_PASSWORD,
        'DATABASE_PASSWORD',
        'postgres',
      ),
      name: readString(
        environment.DATABASE_NAME,
        'DATABASE_NAME',
        'lightway_identity',
      ),
      migrationsRun: readBoolean(
        environment.DATABASE_MIGRATIONS_RUN,
        'DATABASE_MIGRATIONS_RUN',
        true,
      ),
    },
    redis: {
      host: readString(environment.REDIS_HOST, 'REDIS_HOST', 'localhost'),
      port: readPort(environment.REDIS_PORT, 'REDIS_PORT', 6379),
      password: readOptionalString(
        environment.REDIS_PASSWORD,
        'REDIS_PASSWORD',
      ),
    },
    jwt: {
      keysDir: readOptionalString(environment.JWT_KEYS_DIR, 'JWT_KEYS_DIR'),
      activeKid: readOptionalString(
        environment.JWT_ACTIVE_KID,
        'JWT_ACTIVE_KID',
      ),
      issuer: readString(
        environment.JWT_ISSUER,
        'JWT_ISSUER',
        'lightway-identite',
      ),
      audience: readString(
        environment.JWT_AUDIENCE,
        'JWT_AUDIENCE',
        'lightway-api',
      ),
    },
    googleClientIds: readList(environment.GOOGLE_CLIENT_IDS),
    webOrigins: readList(environment.WEB_CLIENT_ORIGINS),
    webAdminUrl: readString(
      environment.WEB_ADMIN_URL,
      'WEB_ADMIN_URL',
      'http://localhost:4200',
    ),
    notification: readChoice(
      environment.NOTIFICATION_ADAPTER,
      'NOTIFICATION_ADAPTER',
      ['console', 'reel'] as const,
      production ? 'reel' : 'console',
    ),
    // Lus ici : seules les valeurs validées parviennent au reste du service.
    smtp: {
      host: readOptionalString(environment.SMTP_HOST, 'SMTP_HOST'),
      port: readPort(environment.SMTP_PORT, 'SMTP_PORT', 587),
      user: readOptionalString(environment.SMTP_USER, 'SMTP_USER'),
      password: readOptionalString(environment.SMTP_PASSWORD, 'SMTP_PASSWORD'),
      from: readOptionalString(environment.SMTP_FROM, 'SMTP_FROM'),
    },
    sms: {
      apiUrl: readOptionalString(environment.SMS_API_URL, 'SMS_API_URL'),
      apiToken: readOptionalString(environment.SMS_API_TOKEN, 'SMS_API_TOKEN'),
      sender: readString(environment.SMS_SENDER, 'SMS_SENDER', 'LightWay'),
    },
  };

  if (production && !config.jwt.keysDir) {
    throw new Error(
      'JWT_KEYS_DIR is required in production (RS256 signing keys)',
    );
  }
  if (production && config.notification === 'console') {
    throw new Error(
      'NOTIFICATION_ADAPTER=console is not allowed in production',
    );
  }
  if (!/^https?:\/\/[^\s/]+/.test(config.webAdminUrl)) {
    throw new Error('WEB_ADMIN_URL must be an http(s) URL');
  }
  if (production && !config.webAdminUrl.startsWith('https://')) {
    throw new Error('WEB_ADMIN_URL must use https in production');
  }
  return { ...config };
}

function readString(
  value: unknown,
  name: string,
  defaultValue: string,
): string {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value.trim();
}

function readOptionalString(value: unknown, name: string): string | undefined {
  if (value === undefined || value === '') {
    return undefined;
  }
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string when provided`);
  }
  return value.trim();
}

function readPort(value: unknown, name: string, defaultValue: number): number {
  if (value === undefined) {
    return defaultValue;
  }
  const port = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535`);
  }
  return port;
}

function readList(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

function readChoice<T extends string>(
  value: unknown,
  name: string,
  choices: readonly T[],
  defaultValue: T,
): T {
  if (value === undefined || value === '') return defaultValue;
  if (typeof value !== 'string' || !choices.includes(value as T)) {
    throw new Error(`${name} must be one of: ${choices.join(', ')}`);
  }
  return value as T;
}

function readBoolean(
  value: unknown,
  name: string,
  defaultValue: boolean,
): boolean {
  if (value === undefined || value === '') return defaultValue;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new Error(`${name} must be true or false`);
}
