import { decodeJwt, decodeProtectedHeader } from 'jose';
import { creerContexte } from '../../../../test/doubles/contexte';

describe('TokenService', () => {
  let ctx: Awaited<ReturnType<typeof creerContexte>>;
  const sujet = {
    id: '7b1c5c1e-2d1f-4c55-9d7a-0b1e0d6f2a11',
    role: 'CONDUCTEUR',
  };

  beforeEach(async () => {
    ctx = await creerContexte();
  });

  it('émet un JWT RS256 conforme (kid, iss, aud, jti, exp à 15 minutes)', async () => {
    const { accessToken, refreshToken, expiresIn } = await ctx.tokens.emettre(
      sujet,
      'Pixel 7',
    );
    const entete = decodeProtectedHeader(accessToken);
    const charge = decodeJwt(accessToken);
    expect(entete).toMatchObject({ alg: 'RS256', kid: ctx.cles.active().kid });
    expect(charge).toMatchObject({
      sub: sujet.id,
      role: 'CONDUCTEUR',
      iss: 'lightway-identite',
      aud: 'lightway-api',
    });
    expect(charge.jti).toEqual(expect.any(String));
    expect(charge.exp! - charge.iat!).toBe(900);
    expect(expiresIn).toBe(900);
    expect(refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(ctx.refreshTokens.lignes[0].hash).not.toBe(refreshToken);
    await expect(ctx.tokens.verifierAcces(accessToken)).resolves.toEqual(sujet);
  });

  it('refuse un jeton altéré ou signé par une autre clé', async () => {
    const { accessToken } = await ctx.tokens.emettre(sujet, 'x');
    const altere =
      accessToken.slice(0, -4) +
      (accessToken.endsWith('AAAA') ? 'BBBB' : 'AAAA');
    await expect(ctx.tokens.verifierAcces(altere)).rejects.toMatchObject({
      code: 'NON_AUTHENTIFIE',
    });
    const autre = await creerContexte();
    const etranger = (await autre.tokens.emettre(sujet, 'x')).accessToken;
    await expect(ctx.tokens.verifierAcces(etranger)).rejects.toMatchObject({
      code: 'NON_AUTHENTIFIE',
    });
  });

  it('fait tourner le jeton de rafraîchissement et révoque la famille en cas de réutilisation', async () => {
    const { refreshToken } = await ctx.tokens.emettre(sujet, 'x');
    const premier = await ctx.tokens.consommer(refreshToken);
    expect(premier.statut).toBe('consomme');
    if (premier.statut !== 'consomme') return;
    const suivant = await ctx.tokens.emettre(
      sujet,
      'x',
      premier.jeton.familleId,
    );

    expect(await ctx.tokens.consommer(refreshToken)).toEqual({
      statut: 'reutilise',
      utilisateurId: sujet.id,
    });
    expect(await ctx.tokens.consommer(suivant.refreshToken)).toEqual({
      statut: 'invalide',
    });
  });

  it('déconnecte une session ou toutes', async () => {
    const a = await ctx.tokens.emettre(sujet, 'a');
    const b = await ctx.tokens.emettre(sujet, 'b');
    expect(await ctx.tokens.deconnecter(a.refreshToken, false)).toBe(sujet.id);
    expect((await ctx.tokens.consommer(b.refreshToken)).statut).toBe(
      'consomme',
    );
    const c = await ctx.tokens.emettre(sujet, 'c');
    const d = await ctx.tokens.emettre(sujet, 'd');
    await ctx.tokens.deconnecter(c.refreshToken, true);
    expect((await ctx.tokens.consommer(d.refreshToken)).statut).toBe(
      'invalide',
    );
    expect(await ctx.tokens.deconnecter('inconnu', false)).toBeNull();
  });
});
