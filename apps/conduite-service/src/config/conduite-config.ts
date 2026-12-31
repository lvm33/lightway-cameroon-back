import type { ConfigService } from '@nestjs/config';

export interface ConduiteConfig {
  nodeEnv: string;
  port: number;
  jwt: {
    jwksUrl: string;
    issuer: string;
    audience: string;
  };
  here: {
    apiKey?: string;
    timeoutMs: number;
  };
}

export type ConduiteConfigService = ConfigService<
  { conduite: ConduiteConfig },
  true
>;

export function validateConduiteEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const nodeEnv = readString(environment.NODE_ENV, 'NODE_ENV', 'development');
  const port = readInteger(environment.PORT, 'PORT', 3003, 1, 65535);
  const jwksUrl = readString(
    environment.IDENTITY_JWKS_URL,
    'IDENTITY_JWKS_URL',
    'http://127.0.0.1:3001/.well-known/jwks.json',
  );
  const issuer = readString(
    environment.JWT_ISSUER,
    'JWT_ISSUER',
    'lightway-identite',
  );
  const audience = readString(
    environment.JWT_AUDIENCE,
    'JWT_AUDIENCE',
    'lightway-api',
  );
  const apiKey = readOptionalString(environment.HERE_API_KEY, 'HERE_API_KEY');
  const timeoutMs = readInteger(
    environment.HERE_TIMEOUT_MS,
    'HERE_TIMEOUT_MS',
    20_000,
    1_000,
    30_000,
  );

  let url: URL;
  try {
    url = new URL(jwksUrl);
  } catch {
    throw new Error('IDENTITY_JWKS_URL must be a valid http(s) URL');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('IDENTITY_JWKS_URL must use http or https');
  }
  if (nodeEnv === 'production' && !apiKey) {
    throw new Error('HERE_API_KEY is required in production');
  }

  const conduite: ConduiteConfig = {
    nodeEnv,
    port,
    jwt: { jwksUrl, issuer, audience },
    here: { apiKey, timeoutMs },
  };
  return { ...environment, conduite };
}

function readString(value: unknown, name: string, defaultValue: string): string {
  if (value === undefined) return defaultValue;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value.trim();
}

function readOptionalString(value: unknown, name: string): string | undefined {
  if (value === undefined || value === '') return undefined;
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`${name} must be a non-empty string`);
  }
  return value.trim();
}

function readInteger(
  value: unknown,
  name: string,
  defaultValue: number,
  minimum: number,
  maximum: number,
): number {
  if (value === undefined) return defaultValue;
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim() !== ''
        ? Number(value)
        : Number.NaN;
  if (
    !Number.isInteger(parsed) ||
    parsed < minimum ||
    parsed > maximum
  ) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}`);
  }
  return parsed;
}

export function getConduiteConfig(
  config: ConduiteConfigService,
): ConduiteConfig {
  return config.getOrThrow<ConduiteConfig>('conduite');
}
