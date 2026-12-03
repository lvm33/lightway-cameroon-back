import { AppConfig } from './app-config';

export function validateEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const config: AppConfig = {
    port: readPort(environment.PORT, 'PORT', 3000),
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
    },
    redis: {
      host: readString(environment.REDIS_HOST, 'REDIS_HOST', 'localhost'),
      port: readPort(environment.REDIS_PORT, 'REDIS_PORT', 6379),
      password: readOptionalString(
        environment.REDIS_PASSWORD,
        'REDIS_PASSWORD',
      ),
    },
    tokens: {
      activeKid: readOptionalString(
        environment.JWT_ACTIVE_KID,
        'JWT_ACTIVE_KID',
      ),
      privateKey: readBase64Pem(
        environment.JWT_PRIVATE_KEY_B64,
        'JWT_PRIVATE_KEY_B64',
      ),
      publicKeys: readPublicKeys(environment.JWT_PUBLIC_KEYS_B64),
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
      expiresInSeconds: 900,
    },
    security: {
      attemptLimitHashKey: readOptionalString(
        environment.ATTEMPT_LIMIT_HASH_KEY,
        'ATTEMPT_LIMIT_HASH_KEY',
      ),
    },
  };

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

function readPublicKeys(value: unknown): Record<string, string> {
  if (value === undefined || value === '') {
    return {};
  }
  if (typeof value !== 'string') {
    throw new Error('JWT_PUBLIC_KEYS_B64 must be a JSON object');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error('JWT_PUBLIC_KEYS_B64 must be a JSON object');
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('JWT_PUBLIC_KEYS_B64 must be a JSON object');
  }

  const publicKeys: Record<string, string> = {};
  for (const [kid, encodedKey] of Object.entries(parsed)) {
    if (!kid || typeof encodedKey !== 'string') {
      throw new Error(
        'JWT_PUBLIC_KEYS_B64 must map key IDs to base64 PEM values',
      );
    }
    const pem = readBase64Pem(encodedKey, `JWT_PUBLIC_KEYS_B64.${kid}`);
    if (!pem) {
      throw new Error(`JWT_PUBLIC_KEYS_B64.${kid} must not be empty`);
    }
    publicKeys[kid] = pem;
  }
  return publicKeys;
}

function readBase64Pem(value: unknown, name: string): string | undefined {
  const encoded = readOptionalString(value, name);
  if (encoded === undefined) {
    return undefined;
  }

  const decoded = Buffer.from(encoded, 'base64');
  if (
    decoded.length === 0 ||
    decoded.toString('base64').replace(/=+$/, '') !== encoded.replace(/=+$/, '')
  ) {
    throw new Error(`${name} must be a base64-encoded PEM key`);
  }
  return decoded.toString('utf8');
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
