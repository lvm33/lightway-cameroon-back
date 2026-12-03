import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisContainer, StartedRedisContainer } from '@testcontainers/redis';
import { TooManyAttemptsException } from '../src/common/errors/problem-exception';
import { RedisService } from '../src/redis/redis.service';
import { LimiteurTentatives } from '../src/security/limiteur-tentatives.service';

describe('LimiteurTentatives (Redis integration)', () => {
  let container!: StartedRedisContainer;
  let moduleRef!: TestingModule;
  let limiter!: LimiteurTentatives;

  beforeAll(async () => {
    container = await new RedisContainer('redis:7-alpine').start();
    const config = {
      getOrThrow: (key: string) => {
        if (key === 'redis') {
          return {
            host: container.getHost(),
            port: container.getPort(),
            password: undefined,
          };
        }
        return { attemptLimitHashKey: 'integration-hmac-secret' };
      },
    };

    moduleRef = await Test.createTestingModule({
      providers: [
        RedisService,
        LimiteurTentatives,
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    await moduleRef.init();
    limiter = moduleRef.get(LimiteurTentatives);
  }, 120_000);

  afterAll(async () => {
    await moduleRef?.close();
    await container?.stop();
  }, 120_000);

  it('blocks an identifier after five failed attempts for fifteen minutes', async () => {
    const identifier = `attempt-${randomUUID()}@example.test`;
    const ip = '192.0.2.31';

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await limiter.verifier(identifier, ip);
      await limiter.enregistrerEchec(identifier, ip);
    }

    await expect(limiter.verifier(identifier, ip)).rejects.toMatchObject({
      problem: { code: 'TROP_DE_TENTATIVES', status: 429 },
      retryAfterSeconds: expect.any(Number),
    });
  });

  it('blocks other identifiers from an IP after five failures from that IP', async () => {
    const ip = '192.0.2.32';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await limiter.enregistrerEchec(`person-${attempt}@example.test`, ip);
    }

    await expect(
      limiter.verifier(`another-${randomUUID()}@example.test`, ip),
    ).rejects.toBeInstanceOf(TooManyAttemptsException);
  });
});
