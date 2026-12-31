import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types';
import { CoreModule } from '../src/core/core.module';
import { REDIS_CLIENT } from '../src/core/redis/redis.service';
import { IdentiteServiceModule } from '../src/identite-service.module';
import { GOOGLE_VERIFIER } from '../src/modules/auth/business/google-verifier';
import { NOTIFICATION_PORT } from '../src/modules/notification/notification.tokens';
import { JOURNAL_SECURITE_REPOSITORY } from '../src/modules/security/audit/journal-securite.repository';
import { Roles } from '../src/modules/security/rbac/roles.decorator';
import { REFRESH_TOKEN_REPOSITORY } from '../src/modules/tokens/business/refresh-token.repository';
import { COMPTE_LIE_REPOSITORY } from '../src/modules/users/business/compte-lie.repository';
import { UTILISATEUR_REPOSITORY } from '../src/modules/users/business/utilisateur.repository';
import { CoreTestModule } from './doubles/core-test.module';
import {
  ComptesLiesEnMemoire,
  FauxGoogle,
  JournalEnMemoire,
  NotificationsCapturees,
  RefreshTokensEnMemoire,
  UtilisateursEnMemoire,
} from './doubles/memoire';

/** Routes protégées fictives pour vérifier les gardes globales. */
@Controller('api/v1/test')
class ControleurProtege {
  @Get('moi')
  moi() {
    return { ok: true };
  }

  @Get('admin')
  @Roles('ADMINISTRATEUR')
  admin() {
    return { ok: true };
  }
}

const WEB = 'https://admin.lightway.test';
const EMAIL = 'aicha.ndong@exemple.cm';
const MDP = 'MotDePasse2026';
const INSCRIPTION = {
  nom: 'Ndong',
  prenom: 'Aïcha',
  identifiant: EMAIL,
  motDePasse: MDP,
  accepteConditions: true,
  consentementLocalisation: false,
};

describe('Identité — routes /api/v1/auth (e2e)', () => {
  let app: INestApplication<App>;
  let notifications: NotificationsCapturees;
  let utilisateurs: UtilisateursEnMemoire;
  let google: FauxGoogle;

  beforeEach(async () => {
    utilisateurs = new UtilisateursEnMemoire();
    notifications = new NotificationsCapturees();
    google = new FauxGoogle();
    const moduleRef = await Test.createTestingModule({
      imports: [IdentiteServiceModule],
      controllers: [ControleurProtege],
    })
      .overrideModule(CoreModule)
      .useModule(CoreTestModule)
      .overrideProvider(UTILISATEUR_REPOSITORY)
      .useValue(utilisateurs)
      .overrideProvider(COMPTE_LIE_REPOSITORY)
      .useValue(new ComptesLiesEnMemoire(utilisateurs))
      .overrideProvider(REFRESH_TOKEN_REPOSITORY)
      .useValue(new RefreshTokensEnMemoire())
      .overrideProvider(JOURNAL_SECURITE_REPOSITORY)
      .useValue(new JournalEnMemoire())
      .overrideProvider(NOTIFICATION_PORT)
      .useValue(notifications)
      .overrideProvider(GOOGLE_VERIFIER)
      .useValue(google)
      .compile();
    moduleRef.useLogger(false);
    app = moduleRef.createNestApplication();
    await app.init();
    await app.get<Redis>(REDIS_CLIENT).flushall();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function inscrireEtVerifier(origine?: string) {
    await http()
      .post('/api/v1/auth/register')
      .send(INSCRIPTION)
      .expect(201)
      .expect({ canal: 'EMAIL' });
    const code = notifications.dernierCode(EMAIL, 'VERIFICATION');
    const req = http().post('/api/v1/auth/verify');
    if (origine) req.set('Origin', origine);
    return req
      .send({ identifiant: EMAIL, code, appareil: 'Pixel 7' })
      .expect(200);
  }

  it('inscrit, vérifie et renvoie les jetons au client mobile', async () => {
    const res = await inscrireEtVerifier();
    expect(res.body).toMatchObject({
      accessToken: expect.any(String),
      refreshToken: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/),
      tokenType: 'Bearer',
      expiresIn: 900,
      utilisateur: {
        nom: 'Ndong',
        prenom: 'Aïcha',
        role: 'CONDUCTEUR',
        emailVerifie: true,
      },
    });
    expect(res.headers['set-cookie']).toBeUndefined();
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('répond en Problem Details avec le détail par champ (VALIDATION)', async () => {
    const res = await http()
      .post('/api/v1/auth/register')
      .set('X-Request-Id', 'trace-123')
      .send({
        ...INSCRIPTION,
        identifiant: 'pas-un-email',
        motDePasse: 'court',
        inconnu: 1,
      })
      .expect(400)
      .expect('Content-Type', /application\/problem\+json/);
    expect(res.body).toMatchObject({
      type: '/erreurs/validation',
      status: 400,
      code: 'VALIDATION',
      instance: '/api/v1/auth/register',
      traceId: 'trace-123',
    });
    const champs = (res.body as { erreurs: { champ: string }[] }).erreurs
      .map((e) => e.champ)
      .sort();
    expect(champs).toEqual(['identifiant', 'inconnu', 'motDePasse']);
    expect(res.headers['x-request-id']).toBe('trace-123');
  });

  it('refuse les conditions non acceptées', async () => {
    const res = await http()
      .post('/api/v1/auth/register')
      .send({ ...INSCRIPTION, accepteConditions: false })
      .expect(400);
    expect(res.body.erreurs[0].champ).toBe('accepteConditions');
  });

  it('accepte la langue fr ou en et refuse les autres', async () => {
    const res = await http()
      .post('/api/v1/auth/register')
      .send({ ...INSCRIPTION, langue: 'de' })
      .expect(400);
    expect(res.body.erreurs[0]).toMatchObject({
      champ: 'langue',
      message: 'La langue doit être fr ou en.',
    });
    await http()
      .post('/api/v1/auth/register')
      .send({ ...INSCRIPTION, langue: 'en' })
      .expect(201);
    expect(notifications.envois[0].langue).toBe('en');
  });

  it('409 pour un identifiant existant, 403 avant vérification', async () => {
    await http().post('/api/v1/auth/register').send(INSCRIPTION).expect(201);
    await http()
      .post('/api/v1/auth/register')
      .send(INSCRIPTION)
      .expect(409)
      .expect((r) => expect(r.body.code).toBe('IDENTIFIANT_EXISTANT'));
    await http()
      .post('/api/v1/auth/login')
      .send({ identifiant: EMAIL, motDePasse: MDP, appareil: 'x' })
      .expect(403)
      .expect((r) => expect(r.body.code).toBe('COMPTE_NON_VERIFIE'));
  });

  it('connexion, 401 puis 429 avec Retry-After', async () => {
    await inscrireEtVerifier();
    await http()
      .post('/api/v1/auth/login')
      .send({ identifiant: EMAIL, motDePasse: MDP, appareil: 'x' })
      .expect(200);
    for (let i = 0; i < 5; i++)
      await http()
        .post('/api/v1/auth/login')
        .send({ identifiant: EMAIL, motDePasse: 'mauvais', appareil: 'x' })
        .expect(401)
        .expect((r) => expect(r.body.code).toBe('IDENTIFIANTS_INCORRECTS'));
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ identifiant: EMAIL, motDePasse: MDP, appareil: 'x' })
      .expect(429);
    expect(res.body.code).toBe('TROP_DE_TENTATIVES');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('client web : jeton en cookie HttpOnly, renouvellement et déconnexion par cookie', async () => {
    const res = await inscrireEtVerifier(WEB);
    expect(res.body.refreshToken).toBeUndefined();
    const cookie = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(cookie).toMatch(/^refresh_token=[A-Za-z0-9_-]{43};/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    expect(cookie).toMatch(/Max-Age=2592000/);

    const valeur = cookie.split(';')[0];
    const renouvele = await http()
      .post('/api/v1/auth/refresh')
      .set('Origin', WEB)
      .set('Cookie', valeur)
      .expect(200);
    const nouveau = (
      renouvele.headers['set-cookie'] as unknown as string[]
    )[0].split(';')[0];
    expect(nouveau).not.toBe(valeur);

    // L'ancien cookie, déjà utilisé, révoque la famille.
    await http()
      .post('/api/v1/auth/refresh')
      .set('Origin', WEB)
      .set('Cookie', valeur)
      .expect(401);
    await http()
      .post('/api/v1/auth/refresh')
      .set('Origin', WEB)
      .set('Cookie', nouveau)
      .expect(401);

    const sortie = await http()
      .post('/api/v1/auth/logout')
      .set('Origin', WEB)
      .set('Cookie', nouveau)
      .expect(204);
    expect((sortie.headers['set-cookie'] as unknown as string[])[0]).toMatch(
      /refresh_token=;/,
    );
  });

  it('client mobile : renouvellement par le corps et déconnexion idempotente', async () => {
    const { body } = await inscrireEtVerifier();
    const r = await http()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: body.refreshToken })
      .expect(200);
    await http()
      .post('/api/v1/auth/logout')
      .send({ refreshToken: r.body.refreshToken })
      .expect(204);
    await http()
      .post('/api/v1/auth/logout')
      .send({ refreshToken: r.body.refreshToken })
      .expect(204);
    await http()
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: r.body.refreshToken })
      .expect(401);
    await http()
      .post('/api/v1/auth/refresh')
      .send({})
      .expect(401)
      .expect((x) => expect(x.body.code).toBe('SESSION_EXPIREE'));
  });

  it('Google : 201 à la création, 200 ensuite, 401 pour un jeton invalide', async () => {
    google.jetons.set('ok', {
      id: 'g1',
      email: EMAIL,
      emailVerifie: true,
      prenom: 'Aïcha',
      nom: 'Ndong',
    });
    await http()
      .post('/api/v1/auth/google')
      .send({ idToken: 'ok', appareil: 'x' })
      .expect(201);
    await http()
      .post('/api/v1/auth/google')
      .send({ idToken: 'ok', appareil: 'x' })
      .expect(200);
    await http()
      .post('/api/v1/auth/google')
      .send({ idToken: 'faux', appareil: 'x' })
      .expect(401)
      .expect((r) => expect(r.body.code).toBe('JETON_GOOGLE_INVALIDE'));
  });

  it('mot de passe oublié (202) puis réinitialisation (204, 400 si faible)', async () => {
    await inscrireEtVerifier();
    await http()
      .post('/api/v1/auth/password/forgot')
      .send({ identifiant: 'personne@exemple.cm' })
      .expect(202);
    await http()
      .post('/api/v1/auth/password/forgot')
      .send({ identifiant: EMAIL })
      .expect(202);
    const code = notifications.dernierCode(EMAIL, 'REINITIALISATION');
    await http()
      .post('/api/v1/auth/password/reset')
      .send({ identifiant: EMAIL, code, nouveauMotDePasse: 'faible' })
      .expect(400)
      .expect((r) => expect(r.body.code).toBe('MOT_DE_PASSE_FAIBLE'));
    await http()
      .post('/api/v1/auth/password/reset')
      .send({ identifiant: EMAIL, code, nouveauMotDePasse: 'NouveauSecret42' })
      .expect(204);
    await http()
      .post('/api/v1/auth/password/reset')
      .send({ identifiant: EMAIL, code, nouveauMotDePasse: 'NouveauSecret42' })
      .expect(400)
      .expect((r) => expect(r.body.code).toBe('CODE_INVALIDE'));
  });

  it('second facteur pour un administrateur', async () => {
    const { body } = await inscrireEtVerifier();
    const u = (await utilisateurs.trouverParId(body.utilisateur.id))!;
    await utilisateurs.enregistrer(
      Object.assign(u, { role: 'ADMINISTRATEUR' }),
    );
    await http()
      .post('/api/v1/auth/login')
      .send({ identifiant: EMAIL, motDePasse: MDP, appareil: 'x' })
      .expect(200)
      .expect({ secondFacteurRequis: true, canal: 'EMAIL' });
    const code = notifications.dernierCode(EMAIL, 'SECOND_FACTEUR');
    const res = await http()
      .post('/api/v1/auth/login/second-factor')
      .send({ identifiant: EMAIL, code, appareil: 'x' })
      .expect(200);
    expect(res.body.utilisateur.role).toBe('ADMINISTRATEUR');
  });

  it('Google exige aussi le second facteur d’un administrateur : ni jeton ni cookie', async () => {
    const { body } = await inscrireEtVerifier();
    const u = (await utilisateurs.trouverParId(body.utilisateur.id))!;
    await utilisateurs.enregistrer(
      Object.assign(u, { role: 'ADMINISTRATEUR' }),
    );
    google.jetons.set('admin', {
      id: 'g2',
      email: EMAIL,
      emailVerifie: true,
      prenom: 'Aïcha',
      nom: 'Ndong',
    });
    await http()
      .post('/api/v1/auth/google')
      .set('Origin', WEB)
      .send({ idToken: 'admin', appareil: 'x' })
      .expect(200)
      .expect({ secondFacteurRequis: true, canal: 'EMAIL' })
      .expect((r) => expect(r.headers['set-cookie']).toBeUndefined());
  });

  it('gardes globales : 401 sans jeton, 403 sans le rôle, 200 sinon', async () => {
    await http()
      .get('/api/v1/test/moi')
      .expect(401)
      .expect((r) => expect(r.body.code).toBe('NON_AUTHENTIFIE'));
    await http()
      .get('/api/v1/test/moi')
      .set('Authorization', 'Bearer abc')
      .expect(401);
    const { body } = await inscrireEtVerifier();
    const auth = `Bearer ${body.accessToken}`;
    await http().get('/api/v1/test/moi').set('Authorization', auth).expect(200);
    await http()
      .get('/api/v1/test/admin')
      .set('Authorization', auth)
      .expect(403)
      .expect((r) => expect(r.body.code).toBe('ACCES_INTERDIT'));
  });

  it('publie le JWKS avec mise en cache, et 404 ROUTE_INCONNUE ailleurs', async () => {
    const res = await http().get('/.well-known/jwks.json').expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    expect(res.body.keys[0]).toMatchObject({
      kty: 'RSA',
      use: 'sig',
      alg: 'RS256',
      kid: expect.any(String),
    });
    await http()
      .get('/api/v1/auth/rien')
      .expect(404)
      .expect((r) => expect(r.body.code).toBe('ROUTE_INCONNUE'));
    await http().get('/health/live').expect(200);
  });
});
