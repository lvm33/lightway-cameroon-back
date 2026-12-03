import { UnauthorizedException } from '@nestjs/common';
import { generateKeyPairSync } from 'node:crypto';
import { TokenService } from './token.service';

describe('TokenService', () => {
  const clesActives = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const clesPrecedentes = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const clePriveeOriginale = process.env.JWT_PRIVATE_KEY;
  const kidOriginal = process.env.JWT_KEY_ID;
  const clesPubliquesOriginales = process.env.JWT_PUBLIC_KEYS;

  beforeEach(() => {
    process.env.JWT_PRIVATE_KEY = clesActives.privateKey
      .export({ type: 'pkcs8', format: 'pem' })
      .toString();
    process.env.JWT_KEY_ID = 'cle-active';
    process.env.JWT_PUBLIC_KEYS = JSON.stringify({
      'cle-precedente': clesPrecedentes.publicKey
        .export({ type: 'spki', format: 'pem' })
        .toString(),
    });
  });

  afterAll(() => {
    if (clePriveeOriginale === undefined) {
      delete process.env.JWT_PRIVATE_KEY;
    } else {
      process.env.JWT_PRIVATE_KEY = clePriveeOriginale;
    }

    if (kidOriginal === undefined) {
      delete process.env.JWT_KEY_ID;
    } else {
      process.env.JWT_KEY_ID = kidOriginal;
    }

    if (clesPubliquesOriginales === undefined) {
      delete process.env.JWT_PUBLIC_KEYS;
    } else {
      process.env.JWT_PUBLIC_KEYS = clesPubliquesOriginales;
    }
  });

  it('signe un JWT RS256 avec kid et le vérifie à partir de la clé publiée', () => {
    const service = new TokenService();
    const signe = service.creerJetonAcces(
      { id: '00000000-0000-4000-8000-000000000001', role: 'ADMINISTRATEUR' },
      '00000000-0000-4000-8000-000000000002',
    );

    expect(
      JSON.parse(
        Buffer.from(signe.accessToken.split('.')[0], 'base64url').toString(),
      ),
    ).toMatchObject({
      alg: 'RS256',
      typ: 'JWT',
      kid: 'cle-active',
    });
    expect(service.verifierJetonAcces(signe.accessToken)).toMatchObject({
      sub: '00000000-0000-4000-8000-000000000001',
      role: 'ADMINISTRATEUR',
      sid: '00000000-0000-4000-8000-000000000002',
      iss: 'lightway-identite',
      aud: 'lightway-api',
      jti: signe.jti,
    });
  });

  it('publie la clé active et conserve les clés publiques précédentes pour la rotation', () => {
    const jwks = new TokenService().obtenirJwks();

    expect(jwks.keys.map((cle) => cle.kid)).toEqual([
      'cle-active',
      'cle-precedente',
    ]);
    expect(
      jwks.keys.every((cle) => cle.kty === 'RSA' && cle.alg === 'RS256'),
    ).toBe(true);
  });

  it('rejette un jeton signé avec un algorithme interdit', () => {
    const service = new TokenService();
    const invalide = [
      Buffer.from(
        JSON.stringify({ alg: 'none', typ: 'JWT', kid: 'cle-active' }),
      ).toString('base64url'),
      Buffer.from('{}').toString('base64url'),
      'signature',
    ].join('.');

    expect(() => service.verifierJetonAcces(invalide)).toThrow(
      UnauthorizedException,
    );
  });
});
