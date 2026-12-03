import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { ValidationProblemException } from '../common/errors/problem-exception';
import { ProblemExceptionFilter } from '../common/problem-exception.filter';
import { SessionController } from './session.controller';
import { SessionService } from './session.service';

describe('session endpoints', () => {
  let app: INestApplication;
  const sessions = {
    rafraichir: jest.fn().mockResolvedValue({
      accessToken: 'access-token',
      refreshToken: 'r'.repeat(43),
      tokenType: 'Bearer',
      expiresIn: 900,
      utilisateur: {
        id: 'user-id',
        nom: 'Nkom',
        prenom: 'Aline',
        role: 'CONDUCTEUR',
        emailVerifie: true,
      },
    }),
    deconnecter: jest.fn().mockResolvedValue(undefined),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [SessionController],
      providers: [{ provide: SessionService, useValue: sessions }],
    }).compile();
    app = moduleRef.createNestApplication<App>();
    app.useGlobalFilters(new ProblemExceptionFilter());
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        exceptionFactory: (errors) =>
          new ValidationProblemException(
            errors.map((error) => ({
              champ: error.property,
              message: Object.values(error.constraints ?? {}).join(', '),
            })),
          ),
      }),
    );
    await app.init();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rotates a web cookie without returning the refresh token in JSON', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', `refresh_token=${'o'.repeat(43)}`)
      .send({})
      .expect(200);

    expect(sessions.rafraichir).toHaveBeenCalledWith(
      'o'.repeat(43),
      expect.any(String),
    );
    expect(response.body).toMatchObject({
      accessToken: 'access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    expect(response.body.refreshToken).toBeUndefined();
    expect(response.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(response.headers['set-cookie'][0]).toContain('Secure');
    expect(response.headers['set-cookie'][0]).toContain('SameSite=Strict');
    expect(response.headers['set-cookie'][0]).toContain('Path=/api/v1/auth');
  });

  it('returns refresh tokens in mobile JSON and does not set a cookie', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: 'm'.repeat(43) })
      .expect(200);

    expect(response.body.refreshToken).toBe('r'.repeat(43));
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('keeps logout idempotent and clears the web cookie', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .set('Cookie', `refresh_token=${'x'.repeat(43)}`)
      .send({})
      .expect(204);

    expect(sessions.deconnecter).toHaveBeenCalledWith(
      'x'.repeat(43),
      false,
      'unknown',
      '127.0.0.1',
    );
    expect(response.headers['set-cookie'][0]).toContain('Path=/api/v1/auth');
    expect(response.headers['set-cookie'][0]).toContain('Expires=');
  });

  it('accepts an unknown refresh token on logout', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ refreshToken: 'u'.repeat(43), partout: true })
      .expect(204);

    expect(sessions.deconnecter).toHaveBeenCalledWith(
      'u'.repeat(43),
      true,
      'unknown',
      '127.0.0.1',
    );
  });

  it('returns 204 if the logout body is omitted', async () => {
    await request(app.getHttpServer()).post('/api/v1/auth/logout').expect(204);

    expect(sessions.deconnecter).toHaveBeenCalledWith(
      undefined,
      false,
      'unknown',
      '127.0.0.1',
    );
  });

  it('rejects malformed refresh tokens using the validation problem contract', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: 'bad' })
      .expect(400)
      .expect('Content-Type', /application\/problem\+json/);

    expect(response.body).toMatchObject({
      code: 'VALIDATION',
      erreurs: [expect.objectContaining({ champ: 'refreshToken' })],
    });
  });

  it('rejects null for optional contract fields', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/logout')
      .send({ partout: null })
      .expect(400);

    expect(response.body).toMatchObject({
      code: 'VALIDATION',
      erreurs: [expect.objectContaining({ champ: 'partout' })],
    });
  });
});
