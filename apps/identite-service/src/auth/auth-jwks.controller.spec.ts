import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthJwksController } from './auth-jwks.controller';
import { TokenService } from './application/token.service';

describe('AuthJwksController', () => {
  it('publie les clés publiques avec une durée de cache', async () => {
    const jwks = {
      keys: [
        {
          kty: 'RSA',
          n: 'modulus',
          e: 'AQAB',
          kid: 'cle-active',
          use: 'sig',
          alg: 'RS256',
        },
      ],
    };
    const tokens = { obtenirJwks: jest.fn().mockReturnValue(jwks) };
    const moduleRef = await Test.createTestingModule({
      controllers: [AuthJwksController],
      providers: [{ provide: TokenService, useValue: tokens }],
    }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    try {
      const response = await request(app.getHttpServer())
        .get('/.well-known/jwks.json')
        .expect(200);

      expect(response.body).toEqual(jwks);
      expect(response.headers['cache-control']).toBe('public, max-age=3600');
    } finally {
      await app.close();
    }
  });
});
