import {
  HttpException,
  HttpStatus,
  INestApplication,
  UnauthorizedException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthController } from './auth.controller';
import { AuthService } from './application/auth.service';
import { SessionService } from './application/session.service';

describe('AuthController - POST /login', () => {
  let app: INestApplication;

  const authService = {
    connecter: jest.fn(),
    validerSecondFacteur: jest.fn(),
    demanderReinitialisation: jest.fn(),
    reinitialiserMotDePasse: jest.fn(),
  };
  const sessionService = {
    rafraichir: jest.fn(),
    deconnecter: jest.fn(),
  };

  const dtoConnexion = {
    identifiant: 'jean@example.com',
    motDePasse: 'MotDePasse123',
    appareil: 'telephone-test',
  };

  const jetons = {
    accessToken: 'access-token',
    tokenType: 'Bearer',
    expiresIn: 900,
    utilisateur: {
      id: '00000000-0000-4000-8000-000000000001',
      nom: 'Doe',
      prenom: 'Jean',
      role: 'CONDUCTEUR',
      emailVerifie: true,
    },
    refreshToken: 'a'.repeat(43),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    authService.demanderReinitialisation.mockResolvedValue(undefined);
    authService.reinitialiserMotDePasse.mockResolvedValue(undefined);
    sessionService.rafraichir.mockResolvedValue(jetons);
    sessionService.deconnecter.mockResolvedValue(undefined);

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: SessionService, useValue: sessionService },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('place le jeton de rafraîchissement web dans un cookie sécurisé', async () => {
    authService.connecter.mockResolvedValue(jetons);

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Origin', 'https://frontend.example')
      .send(dtoConnexion);

    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty('refreshToken');
    expect(response.body).toMatchObject({
      accessToken: 'access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    expect(response.headers['set-cookie'][0]).toContain(
      'refresh_token=' + jetons.refreshToken,
    );
    expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(response.headers['set-cookie'][0]).toContain('Secure');
    expect(response.headers['set-cookie'][0]).toContain('SameSite=Strict');
    expect(response.headers['set-cookie'][0]).toContain('Path=/api/v1/auth');
  });

  it('retourne le jeton de rafraîchissement mobile dans le corps', async () => {
    authService.connecter.mockResolvedValue(jetons);

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send(dtoConnexion);

    expect(response.status).toBe(200);
    expect(response.body.refreshToken).toBe(jetons.refreshToken);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('renvoie les erreurs de connexion au format Problem Details', async () => {
    authService.connecter.mockRejectedValue(
      new UnauthorizedException({
        code: 'IDENTIFIANTS_INCORRECTS',
        message: 'Identifiant ou mot de passe incorrect.',
      }),
    );

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send(dtoConnexion);

    expect(response.status).toBe(401);
    expect(response.headers['content-type']).toContain(
      'application/problem+json',
    );
    expect(response.body).toMatchObject({
      type: '/erreurs/identifiants-incorrects',
      title: 'Identifiants incorrects',
      status: 401,
      code: 'IDENTIFIANTS_INCORRECTS',
      detail: 'Identifiant ou mot de passe incorrect.',
      instance: '/api/v1/auth/login',
    });
    expect(response.body.traceId).toEqual(expect.any(String));
  });

  it('indique le délai avant une nouvelle tentative bloquée', async () => {
    authService.connecter.mockRejectedValue(
      new HttpException(
        {
          code: 'TROP_DE_TENTATIVES',
          message: 'Trop de tentatives. Réessayez ultérieurement.',
          retryAfterSeconds: 45,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      ),
    );

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send(dtoConnexion);

    expect(response.status).toBe(429);
    expect(response.headers['retry-after']).toBe('45');
    expect(response.body).toMatchObject({
      code: 'TROP_DE_TENTATIVES',
      status: 429,
    });
  });

  it('termine la connexion admin uniquement via la route second-factor', async () => {
    authService.validerSecondFacteur.mockResolvedValue(jetons);

    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login/second-factor')
      .set('Origin', 'https://frontend.example')
      .send({
        identifiant: 'admin@example.com',
        code: '123456',
        appareil: 'navigateur',
      });

    expect(response.status).toBe(200);
    expect(response.body.accessToken).toBe('access-token');
    expect(response.body).not.toHaveProperty('refreshToken');
    expect(response.headers['set-cookie'][0]).toContain('refresh_token=');
    expect(authService.validerSecondFacteur).toHaveBeenCalledWith({
      identifiant: 'admin@example.com',
      code: '123456',
      appareil: 'navigateur',
    });
  });

  it('renvoie 202 pour la demande générique de mot de passe oublié', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/password/forgot')
      .send({ identifiant: 'inconnu@example.com' });

    expect(response.status).toBe(202);
    expect(response.body).toEqual({});
    expect(authService.demanderReinitialisation).toHaveBeenCalledWith({
      identifiant: 'inconnu@example.com',
    });
  });

  it('renvoie 204 après la réinitialisation du mot de passe', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/password/reset')
      .send({
        identifiant: 'admin@example.com',
        code: '123456',
        nouveauMotDePasse: 'NouveauMotDePasse123',
      });

    expect(response.status).toBe(204);
    expect(authService.reinitialiserMotDePasse).toHaveBeenCalled();
  });

  it('renouvelle une session web depuis le cookie sans exposer le refresh token', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Origin', 'https://frontend.example')
      .set('Cookie', `refresh_token=${jetons.refreshToken}`)
      .send({});

    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty('refreshToken');
    expect(response.headers['set-cookie'][0]).toContain('refresh_token=');
    expect(sessionService.rafraichir).toHaveBeenCalledWith(jetons.refreshToken);
  });

  it('déconnecte de manière idempotente et supprime le cookie refresh', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ refreshToken: 'b'.repeat(43) });

    expect(response.status).toBe(204);
    expect(response.headers['set-cookie'][0]).toContain('refresh_token=;');
    expect(sessionService.deconnecter).toHaveBeenCalledWith(
      'b'.repeat(43),
      false,
    );
  });

  it('retourne le nouveau refresh token mobile dans le corps', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: jetons.refreshToken });

    expect(response.status).toBe(200);
    expect(response.body.refreshToken).toBe(jetons.refreshToken);
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(sessionService.rafraichir).toHaveBeenCalledWith(jetons.refreshToken);
  });
});
