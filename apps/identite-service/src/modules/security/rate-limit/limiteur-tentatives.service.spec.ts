import { creerContexte } from '../../../../test/doubles/contexte';
import { RedisThrottlerStorage } from './redis-throttler.storage';
import { SEUIL_ECHECS } from './limiteur-tentatives.service';

describe('LimiteurTentatives', () => {
  let ctx: Awaited<ReturnType<typeof creerContexte>>;
  beforeEach(async () => {
    ctx = await creerContexte();
  });

  it(`refuse avec 429 et Retry-After après ${SEUIL_ECHECS} échecs`, async () => {
    const cles = ['id:a@b.cm', 'ip:1.2.3.4'];
    for (let i = 1; i < SEUIL_ECHECS; i++)
      expect(await ctx.limiteur.compterEchec(cles)).toBe(false);
    expect(await ctx.limiteur.compterEchec(cles)).toBe(true);
    await expect(ctx.limiteur.verifier(cles)).rejects.toMatchObject({
      code: 'TROP_DE_TENTATIVES',
      status: 429,
      options: { retryAfter: expect.any(Number) },
    });
  });

  it("efface le compteur d'un identifiant sans toucher à celui de l'adresse IP", async () => {
    for (let i = 0; i < SEUIL_ECHECS; i++)
      await ctx.limiteur.compterEchec(['id:x', 'ip:9']);
    await ctx.limiteur.effacer(['id:x']);
    await expect(ctx.limiteur.verifier(['id:x'])).resolves.toBeUndefined();
    await expect(ctx.limiteur.verifier(['ip:9'])).rejects.toMatchObject({
      code: 'TROP_DE_TENTATIVES',
    });
  });

  it('consomme un quota puis refuse', async () => {
    for (let i = 0; i < 3; i++)
      await ctx.limiteur.consommerQuota('oubli:x', 3, 3600);
    await expect(
      ctx.limiteur.consommerQuota('oubli:x', 3, 3600),
    ).rejects.toMatchObject({ code: 'TROP_DE_TENTATIVES' });
  });
});

describe('RedisThrottlerStorage', () => {
  it('compte les requêtes et bloque au-delà de la limite', async () => {
    const ctx = await creerContexte();
    const storage = new RedisThrottlerStorage(ctx.redis);
    const r1 = await storage.increment('k', 60_000, 2, 0, 'default');
    const r2 = await storage.increment('k', 60_000, 2, 0, 'default');
    const r3 = await storage.increment('k', 60_000, 2, 0, 'default');
    expect([r1.totalHits, r2.totalHits, r3.totalHits]).toEqual([1, 2, 3]);
    expect(r2.isBlocked).toBe(false);
    expect(r3).toMatchObject({ isBlocked: true });
    expect(r3.timeToBlockExpire).toBeGreaterThan(0);
    expect(
      (await storage.increment('k', 60_000, 2, 0, 'default')).isBlocked,
    ).toBe(true);
  });
});
