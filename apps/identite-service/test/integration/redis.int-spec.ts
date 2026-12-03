import Redis from 'ioredis';
import { RedisService } from '../../src/core/redis/redis.service';
import { LimiteurTentatives } from '../../src/modules/security/rate-limit/limiteur-tentatives.service';
import { RedisThrottlerStorage } from '../../src/modules/security/rate-limit/redis-throttler.storage';
import { CodeService } from '../../src/modules/verification/business/code.service';
import { NotificationsCapturees } from '../doubles/memoire';

/** Commandes Redis réelles (EXPIRE NX, MULTI, HINCRBY) : Redis 7 de la CI ou local. */
describe('Redis (intégration)', () => {
  let client: Redis;
  let redis: RedisService;

  beforeAll(async () => {
    client = new Redis({
      host: process.env.REDIS_HOST ?? 'localhost',
      port: Number(process.env.REDIS_PORT ?? 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      db: 15,
      lazyConnect: true,
    });
    redis = new RedisService(client);
    await redis.onModuleInit();
  });

  afterAll(async () => {
    await redis.onModuleDestroy();
  });

  beforeEach(async () => {
    await client.flushdb();
  });

  it('garde la fenêtre du premier échec (EXPIRE NX)', async () => {
    const limiteur = new LimiteurTentatives(redis);
    await limiteur.compterEchec(['id:x']);
    await client.expire('echecs:id:x', 100);
    await limiteur.compterEchec(['id:x']);
    expect(await client.ttl('echecs:id:x')).toBeLessThanOrEqual(100);
  });

  it('limite le débit et bloque', async () => {
    const storage = new RedisThrottlerStorage(redis);
    await storage.increment('k', 60_000, 1, 5_000, 'default');
    const r = await storage.increment('k', 60_000, 1, 5_000, 'default');
    expect(r).toMatchObject({ isBlocked: true, timeToBlockExpire: 5 });
  });

  it('crée et consomme un code à usage unique', async () => {
    const notifications = new NotificationsCapturees();
    const codes = new CodeService(redis, notifications);
    await codes.creerCode(
      { utilisateurId: 'u', adresse: 'a@b.cm', canal: 'EMAIL', langue: 'fr' },
      'VERIFICATION',
    );
    const code = notifications.dernierCode('a@b.cm', 'VERIFICATION');
    await expect(
      codes.verifierCode('u', 'VERIFICATION', code),
    ).resolves.toBeUndefined();
    await expect(
      codes.verifierCode('u', 'VERIFICATION', code),
    ).rejects.toMatchObject({ code: 'CODE_INVALIDE' });
  });
});
