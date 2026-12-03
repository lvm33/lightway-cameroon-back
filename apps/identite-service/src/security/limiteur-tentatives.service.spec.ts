import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { RedisService } from '../redis/redis.service';
import { LimiteurTentatives } from './limiteur-tentatives.service';

describe('LimiteurTentatives', () => {
  const redis = {
    valeurs: jest.fn().mockResolvedValue(['0', '0']),
    ttlSecondes: jest.fn().mockResolvedValue(0),
    incrementerFenetre: jest.fn().mockResolvedValue(1),
  };
  let limiter: LimiteurTentatives;

  beforeEach(async () => {
    jest.clearAllMocks();
    redis.valeurs.mockResolvedValue(['0', '0']);
    redis.ttlSecondes.mockResolvedValue(0);
    const config = {
      getOrThrow: () => ({ attemptLimitHashKey: 'test-key' }),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        LimiteurTentatives,
        { provide: RedisService, useValue: redis },
        { provide: ConfigService, useValue: config },
      ],
    }).compile();
    limiter = moduleRef.get(LimiteurTentatives);
  });

  it('increments HMACed identifier and IP keys with a 15-minute window', async () => {
    await limiter.enregistrerEchec('Aline@example.test', '192.0.2.10');

    expect(redis.incrementerFenetre).toHaveBeenCalledTimes(2);
    for (const [key, ttl] of redis.incrementerFenetre.mock.calls) {
      expect(key).not.toContain('Aline@example.test');
      expect(key).not.toContain('192.0.2.10');
      expect(ttl).toBe(900);
    }
  });

  it('blocks when either identifier or IP has five failures', async () => {
    redis.valeurs.mockResolvedValue(['5', '1']);
    redis.ttlSecondes.mockResolvedValueOnce(450).mockResolvedValueOnce(0);

    await expect(
      limiter.verifier('aline@example.test', '192.0.2.10'),
    ).rejects.toMatchObject({
      retryAfterSeconds: 450,
      problem: { code: 'TROP_DE_TENTATIVES' },
    });
  });
});
