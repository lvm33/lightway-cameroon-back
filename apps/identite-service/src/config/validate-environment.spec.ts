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
});
