import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import { creerContexte } from '../../../../test/doubles/contexte';
import { CodeService, DUREE_CODE_S, ESSAIS_MAX } from './code.service';

const DEST = {
  utilisateurId: 'u1',
  adresse: 'aicha@exemple.cm',
  canal: 'EMAIL' as const,
  langue: 'fr' as const,
};

async function codeAttendu(promesse: Promise<unknown>, code: string) {
  await expect(promesse).rejects.toEqual(expect.objectContaining({ code }));
}

describe('CodeService', () => {
  let ctx: Awaited<ReturnType<typeof creerContexte>>;
  let maintenant: number;
  let service: CodeService;

  beforeEach(async () => {
    ctx = await creerContexte();
    maintenant = Date.parse('2026-12-03T10:00:00Z');
    service = new CodeService(ctx.redis, ctx.notifications, () => maintenant);
  });

  it('envoie un code de 6 chiffres et ne stocke que son empreinte', async () => {
    await service.creerCode(DEST, 'VERIFICATION');
    const code = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    expect(code).toMatch(/^\d{6}$/);
    const stocke = await ctx.redisClient.hgetall('otp:VERIFICATION:u1');
    expect(JSON.stringify(stocke)).not.toContain(code);
  });

  it('accepte le bon code une seule fois', async () => {
    await service.creerCode(DEST, 'VERIFICATION');
    const code = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    await expect(
      service.verifierCode('u1', 'VERIFICATION', code),
    ).resolves.toBeUndefined();
    await codeAttendu(
      service.verifierCode('u1', 'VERIFICATION', code),
      'CODE_INVALIDE',
    );
  });

  it('sépare les objets : un code de vérification ne sert pas à réinitialiser', async () => {
    await service.creerCode(DEST, 'VERIFICATION');
    const code = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    await codeAttendu(
      service.verifierCode('u1', 'REINITIALISATION', code),
      'CODE_INVALIDE',
    );
  });

  it(`invalide le code après ${ESSAIS_MAX} essais incorrects`, async () => {
    await service.creerCode(DEST, 'VERIFICATION');
    const code = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    const faux = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < ESSAIS_MAX; i++)
      await codeAttendu(
        service.verifierCode('u1', 'VERIFICATION', faux),
        'CODE_INVALIDE',
      );
    await codeAttendu(
      service.verifierCode('u1', 'VERIFICATION', code),
      'CODE_INVALIDE',
    );
  });

  it('ne dépasse pas le plafond avec des essais simultanés', async () => {
    await service.creerCode(DEST, 'VERIFICATION');
    const code = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    const faux = code === '000000' ? '111111' : '000000';
    const essais = await Promise.allSettled(
      [...Array<string>(ESSAIS_MAX).fill(faux), code].map((c) =>
        service.verifierCode('u1', 'VERIFICATION', c),
      ),
    );
    expect(essais.every((e) => e.status === 'rejected')).toBe(true);
  });

  it('n’accepte qu’une fois le bon code présenté simultanément', async () => {
    await service.creerCode(DEST, 'VERIFICATION');
    const code = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    const essais = await Promise.allSettled(
      Array.from({ length: 4 }, () =>
        service.verifierCode('u1', 'VERIFICATION', code),
      ),
    );
    expect(essais.filter((e) => e.status === 'fulfilled')).toHaveLength(1);
  });

  it('répond CODE_EXPIRE (410) après 10 minutes', async () => {
    await service.creerCode(DEST, 'VERIFICATION');
    const code = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    maintenant += DUREE_CODE_S * 1000;
    const erreur = await service
      .verifierCode('u1', 'VERIFICATION', code)
      .catch((e: ErreurMetier) => e);
    expect(erreur).toMatchObject({ code: 'CODE_EXPIRE', status: 410 });
  });

  it('remplace le code précédent', async () => {
    await service.creerCode(DEST, 'VERIFICATION');
    const ancien = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    await service.creerCode(DEST, 'VERIFICATION');
    const nouveau = ctx.notifications.dernierCode(DEST.adresse, 'VERIFICATION');
    if (ancien !== nouveau)
      await codeAttendu(
        service.verifierCode('u1', 'VERIFICATION', ancien),
        'CODE_INVALIDE',
      );
    await expect(
      service.verifierCode('u1', 'VERIFICATION', nouveau),
    ).resolves.toBeUndefined();
  });
});
