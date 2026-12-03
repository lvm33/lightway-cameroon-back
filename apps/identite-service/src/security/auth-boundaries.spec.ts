import { Controller, Get, INestApplication, Req } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ProblemExceptionFilter } from '../common/problem-exception.filter';
import { TraceIdMiddleware } from '../common/trace-id.middleware';
import { Role } from '../domain/models/auth-enums';
import { AccessTokenGuard, AuthenticatedRequest } from './access-token.guard';
import { Public, roles } from './auth.decorators';
import { JwksController } from './jwks.controller';
import { AccessTokenClaims, TokenService } from './token.service';

const adminClaims: AccessTokenClaims = {
  sub: 'admin-id',
  role: Role.ADMINISTRATEUR,
  iss: 'lightway-identite',
  aud: 'lightway-api',
  iat: 1,
  exp: 901,
  jti: 'admin-token',
};
const conductorClaims: AccessTokenClaims = {
  ...adminClaims,
  sub: 'conductor-id',
  role: Role.CONDUCTEUR,
  jti: 'conductor-token',
};

@Controller('guard-test')
class GuardTestController {
  @Get('private')
  privateRoute(@Req() request: AuthenticatedRequest): { sub: string } {
    return { sub: request.user!.sub };
  }

  @Get('admin')
  @roles(Role.ADMINISTRATEUR)
  adminRoute(): { status: string } {
    return { status: 'ok' };
  }

  @Get('public')
  @Public()
  publicRoute(): { status: string } {
    return { status: 'public' };
  }
}

describe('access token guard', () => {
  let app: INestApplication;
  const tokenService = {
    verifyAccessToken: jest.fn((token: string) =>
      token === 'valid-admin'
        ? adminClaims
        : token === 'valid-conductor'
          ? conductorClaims
          : null,
    ),
    getJwks: jest.fn(() => ({
      keys: [
        {
          kty: 'RSA',
          kid: 'key-2',
          use: 'sig',
          alg: 'RS256',
          n: 'modulus',
          e: 'AQAB',
        },
      ],
    })),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [GuardTestController, JwksController],
      providers: [
        AccessTokenGuard,
        { provide: TokenService, useValue: tokenService },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalGuards(app.get(AccessTokenGuard));
    app.useGlobalFilters(new ProblemExceptionFilter());
    const traceMiddleware = new TraceIdMiddleware();
    app.use(traceMiddleware.use.bind(traceMiddleware));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 401 in Problem Details format when bearer token is absent or invalid', async () => {
    const missing = await request(app.getHttpServer())
      .get('/guard-test/private')
      .expect(401)
      .expect('Content-Type', /application\/problem\+json/);
    expect(missing.body).toMatchObject({
      status: 401,
      code: 'NON_AUTHENTIFIE',
      instance: '/guard-test/private',
    });
    expect(missing.headers['x-trace-id']).toBe(missing.body.traceId);

    await request(app.getHttpServer())
      .get('/guard-test/private')
      .set('Authorization', 'Bearer invalid')
      .expect(401);
  });

  it('attaches validated claims and rejects insufficient roles with 403', async () => {
    await request(app.getHttpServer())
      .get('/guard-test/private')
      .set('Authorization', 'Bearer valid-admin')
      .expect(200)
      .expect({ sub: 'admin-id' });

    await request(app.getHttpServer())
      .get('/guard-test/admin')
      .set('Authorization', 'Bearer valid-admin')
      .expect(200)
      .expect({ status: 'ok' });

    await request(app.getHttpServer())
      .get('/guard-test/admin')
      .set('Authorization', 'Bearer valid-conductor')
      .expect(403)
      .expect((response) =>
        expect(response.body).toMatchObject({
          code: 'ACCES_INTERDIT',
          status: 403,
        }),
      );
  });

  it('allows public routes without a token', async () => {
    await request(app.getHttpServer())
      .get('/guard-test/public')
      .expect(200)
      .expect({ status: 'public' });
  });

  it('publishes the key set at the OpenAPI JWKS path with cache control', async () => {
    const response = await request(app.getHttpServer())
      .get('/.well-known/jwks.json')
      .expect(200);

    expect(response.body).toEqual({
      keys: [expect.objectContaining({ kid: 'key-2', alg: 'RS256' })],
    });
    expect(response.headers['cache-control']).toBe('public, max-age=3600');
  });
});
