import { validateEnvironment } from './validate-environment';

describe('validateEnvironment', () => {
  it('uses local development defaults', () => {
    expect(validateEnvironment({})).toEqual({
      port: 3000,
      database: {
        host: 'localhost',
        port: 5432,
        username: 'postgres',
        password: 'postgres',
        name: 'lightway_identity',
      },
      redis: {
        host: 'localhost',
        port: 6379,
        password: undefined,
      },
      tokens: {
        activeKid: undefined,
        privateKey: undefined,
        publicKeys: {},
        issuer: 'lightway-identite',
        audience: 'lightway-api',
        expiresInSeconds: 900,
      },
      security: {
        attemptLimitHashKey: undefined,
      },
    });
  });

  it('converts configured ports to numbers', () => {
    expect(
      validateEnvironment({
        PORT: '3100',
        DATABASE_PORT: '5433',
        REDIS_PORT: '6380',
      }),
    ).toMatchObject({
      port: 3100,
      database: { port: 5433 },
      redis: { port: 6380 },
    });
  });

  it('rejects invalid ports and blank required values', () => {
    expect(() => validateEnvironment({ DATABASE_PORT: '0' })).toThrow(
      'DATABASE_PORT must be an integer between 1 and 65535',
    );
    expect(() => validateEnvironment({ DATABASE_HOST: ' ' })).toThrow(
      'DATABASE_HOST must be a non-empty string',
    );
  });

  it('decodes configured signing and verification keys', () => {
    const privateKey = '-----BEGIN PRIVATE KEY-----\nprivate\n';
    const publicKey = '-----BEGIN PUBLIC KEY-----\npublic\n';

    expect(
      validateEnvironment({
        JWT_ACTIVE_KID: 'key-1',
        JWT_PRIVATE_KEY_B64: Buffer.from(privateKey).toString('base64'),
        JWT_PUBLIC_KEYS_B64: JSON.stringify({
          'key-1': Buffer.from(publicKey).toString('base64'),
          'key-old': Buffer.from('old public').toString('base64'),
        }),
        ATTEMPT_LIMIT_HASH_KEY: 'test-secret',
      }),
    ).toMatchObject({
      tokens: {
        activeKid: 'key-1',
        privateKey,
        publicKeys: { 'key-1': publicKey, 'key-old': 'old public' },
      },
      security: { attemptLimitHashKey: 'test-secret' },
    });
  });

  it('rejects malformed public key configuration', () => {
    expect(() =>
      validateEnvironment({ JWT_PUBLIC_KEYS_B64: 'not-json' }),
    ).toThrow('JWT_PUBLIC_KEYS_B64 must be a JSON object');
  });
});
