import { AppConfig } from './app-config';

export function validateEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const config: AppConfig = {
    port: readPort(environment.PORT, 'PORT', 3001),
    database: {
      host: readString(environment.DATABASE_HOST, 'DATABASE_HOST', 'localhost'),
      port: readPort(environment.DATABASE_PORT, 'DATABASE_PORT', 5432),
      username: readString(environment.DATABASE_USER, 'DATABASE_USER', 'postgres'),
      password: readString(environment.DATABASE_PASSWORD, 'DATABASE_PASSWORD', 'postgres'),
      name: readString(environment.DATABASE_NAME, 'DATABASE_NAME', 'lightway_identity'),
    },
    redis: {
      host: readString(environment.REDIS_HOST, 'REDIS_HOST', 'localhost'),
      port: readPort(environment.REDIS_PORT, 'REDIS_PORT', 6379),
      password: readOptionalString(environment.REDIS_PASSWORD, 'REDIS_PASSWORD'),
    },
  };

  return { ...config };
}

function readString(value: unknown, name: string, defaultValue: string): string {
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
