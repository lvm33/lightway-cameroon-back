import { INestApplication, Logger } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { generateKeyPairSync } from 'node:crypto';
import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import { RedisContainer, StartedRedisContainer } from '@testcontainers/redis';
import { TraceIdMiddleware } from '../src/common/trace-id.middleware';

const configVariables = [
  'DATABASE_HOST',
  'DATABASE_PORT',
  'DATABASE_USER',
  'DATABASE_PASSWORD',
  'DATABASE_NAME',
  'REDIS_HOST',
  'REDIS_PORT',
  'REDIS_PASSWORD',
  'JWT_ISSUER',
  'JWT_AUDIENCE',
  'JWT_ACTIVE_KID',
  'JWT_PRIVATE_KEY_B64',
  'JWT_PUBLIC_KEYS_B64',
  'ATTEMPT_LIMIT_HASH_KEY',
] as const;

describe('identity service module (Docker integration)', () => {
  let postgres!: StartedPostgreSqlContainer;
  let redis!: StartedRedisContainer;
  let moduleRef!: TestingModule;
  let app!: INestApplication;
  const originalEnvironment = new Map(
    configVariables.map((name) => [name, process.env[name]]),
  );
  let warningLog: jest.SpyInstance;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:16-alpine').start();
    redis = await new RedisContainer('redis:7-alpine').start();

    const keys = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    process.env.DATABASE_HOST = postgres.getHost();
    process.env.DATABASE_PORT = String(postgres.getPort());
    process.env.DATABASE_USER = postgres.getUsername();
    process.env.DATABASE_PASSWORD = postgres.getPassword();
    process.env.DATABASE_NAME = postgres.getDatabase();
    process.env.REDIS_HOST = redis.getHost();
    process.env.REDIS_PORT = String(redis.getPort());
    process.env.REDIS_PASSWORD = '';
    process.env.JWT_ISSUER = 'lightway-identite';
    process.env.JWT_AUDIENCE = 'lightway-api';
    process.env.JWT_ACTIVE_KID = 'integration-key';
    process.env.JWT_PRIVATE_KEY_B64 = Buffer.from(keys.privateKey).toString(
      'base64',
    );
    process.env.JWT_PUBLIC_KEYS_B64 = JSON.stringify({
      'integration-key': Buffer.from(keys.publicKey).toString('base64'),
    });
    process.env.ATTEMPT_LIMIT_HASH_KEY = 'integration-test-hmac-key';

    const { IdentiteServiceModule } =
      await import('../src/identite-service.module');
    moduleRef = await Test.createTestingModule({
      imports: [IdentiteServiceModule],
    }).compile();
    app = moduleRef.createNestApplication<App>();
    const traceIdMiddleware = new TraceIdMiddleware();
    app.use(traceIdMiddleware.use.bind(traceIdMiddleware));
    await app.init();
  }, 180_000);

  afterAll(async () => {
    warningLog?.mockRestore();
    await app?.close();
    await postgres?.stop();
    await redis?.stop();
    for (const [name, value] of originalEnvironment) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }, 180_000);

  it('initializes migrations, Redis, global guards, filters, and JWKS', async () => {
    await request(app.getHttpServer())
      .get('/health/ready')
      .expect(200)
      .expect({
        status: 'ok',
        checks: { database: 'ok', redis: 'ok' },
      });

    const jwks = await request(app.getHttpServer())
      .get('/.well-known/jwks.json')
      .expect(200);
    expect(jwks.body.keys).toMatchObject([
      { kid: 'integration-key', alg: 'RS256', use: 'sig', kty: 'RSA' },
    ]);
  });

  it('returns trace-correlated Problem Details without logging a refresh token', async () => {
    warningLog = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const refreshToken = 'x'.repeat(43);
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken })
      .expect(401)
      .expect('Content-Type', /application\/problem\+json/);

    expect(response.body).toMatchObject({
      status: 401,
      code: 'SESSION_EXPIREE',
      instance: '/api/v1/auth/refresh',
    });
    expect(response.body.traceId).toBe(response.headers['x-trace-id']);
    expect(
      warningLog.mock.calls.some(([message]) =>
        String(message).includes(response.body.traceId),
      ),
    ).toBe(true);
    expect(warningLog.mock.calls.flat().join(' ')).not.toContain(refreshToken);
  });

  it('returns 204 when logout receives an unknown refresh token', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ refreshToken: 'z'.repeat(43) })
      .expect(204);
  });
});
