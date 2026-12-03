import { ConfigService } from '@nestjs/config';
import {
  generateKeyPairSync,
  sign,
  verify,
  createPublicKey,
} from 'node:crypto';
import { AppConfig, TokenConfig } from '../config/app-config';
import { Role } from '../domain/models/auth-enums';
import { TokenService } from './token.service';

function createRsaKeys() {
  return generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
}

function createService(tokens: TokenConfig): TokenService {
  const config = {
    getOrThrow: () => tokens,
  } as ConfigService<AppConfig, true>;
  return new TokenService(config);
}

function signToken(
  kid: string,
  privateKey: string,
  claims: Record<string, unknown>,
): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');
  const input = `${encode({ alg: 'RS256', typ: 'JWT', kid })}.${encode(claims)}`;
  return `${input}.${sign('RSA-SHA256', Buffer.from(input), privateKey).toString('base64url')}`;
}

describe('TokenService', () => {
  const active = createRsaKeys();
  const previous = createRsaKeys();
  const config: TokenConfig = {
    activeKid: 'key-2',
    privateKey: active.privateKey,
    publicKeys: {
      'key-1': previous.publicKey,
      'key-2': active.publicKey,
    },
    issuer: 'lightway-identite',
    audience: 'lightway-api',
    expiresInSeconds: 900,
  };

  it('signs RS256 access tokens with the contract claims and 15-minute expiry', () => {
    const service = createService(config);
    const token = service.signAccessToken({
      id: 'a0ddc5f3-78a2-4cda-9a9d-bc0a42670f92',
      role: Role.CONDUCTEUR,
    });
    const [encodedHeader, encodedClaims, encodedSignature] = token.split('.');
    const header = JSON.parse(
      Buffer.from(encodedHeader, 'base64url').toString('utf8'),
    );
    const claims = JSON.parse(
      Buffer.from(encodedClaims, 'base64url').toString('utf8'),
    );
    const jwk = service.getJwks().keys.find((key) => key.kid === header.kid);
    const publicKey = createPublicKey({ key: jwk, format: 'jwk' });

    expect(header).toEqual({ alg: 'RS256', typ: 'JWT', kid: 'key-2' });
    expect(claims).toMatchObject({
      sub: 'a0ddc5f3-78a2-4cda-9a9d-bc0a42670f92',
      role: Role.CONDUCTEUR,
      iss: 'lightway-identite',
      aud: 'lightway-api',
    });
    expect(claims.exp - claims.iat).toBe(900);
    expect(
      verify(
        'RSA-SHA256',
        Buffer.from(`${encodedHeader}.${encodedClaims}`),
        publicKey,
        Buffer.from(encodedSignature, 'base64url'),
      ),
    ).toBe(true);
    expect(service.verifyAccessToken(token)).toMatchObject(claims);
  });

  it('verifies tokens signed by a retiring key still present in the JWKS', () => {
    const service = createService(config);
    const now = Math.floor(Date.now() / 1000);
    const token = signToken('key-1', previous.privateKey, {
      sub: 'user-id',
      role: Role.ADMINISTRATEUR,
      iss: 'lightway-identite',
      aud: 'lightway-api',
      iat: now,
      exp: now + 900,
      jti: 'old-key-token',
    });

    expect(service.getJwks().keys.map((key) => key.kid)).toEqual([
      'key-1',
      'key-2',
    ]);
    expect(service.verifyAccessToken(token)).toMatchObject({
      sub: 'user-id',
      role: Role.ADMINISTRATEUR,
      jti: 'old-key-token',
    });
  });

  it('rejects expired, wrong-audience, tampered, and unknown-kid tokens', () => {
    const service = createService(config);
    const now = Math.floor(Date.now() / 1000);
    const expired = signToken('key-2', active.privateKey, {
      sub: 'user-id',
      role: Role.CONDUCTEUR,
      iss: 'lightway-identite',
      aud: 'lightway-api',
      iat: now - 901,
      exp: now - 1,
      jti: 'expired',
    });
    const wrongAudience = signToken('key-2', active.privateKey, {
      sub: 'user-id',
      role: Role.CONDUCTEUR,
      iss: 'lightway-identite',
      aud: 'other-api',
      iat: now,
      exp: now + 900,
      jti: 'wrong-audience',
    });
    const unknownKid = signToken('not-published', active.privateKey, {
      sub: 'user-id',
      role: Role.CONDUCTEUR,
      iss: 'lightway-identite',
      aud: 'lightway-api',
      iat: now,
      exp: now + 900,
      jti: 'unknown-kid',
    });
    const valid = service.signAccessToken({
      id: 'user-id',
      role: Role.CONDUCTEUR,
    });

    expect(service.verifyAccessToken(expired)).toBeNull();
    expect(service.verifyAccessToken(wrongAudience)).toBeNull();
    expect(service.verifyAccessToken(unknownKid)).toBeNull();
    expect(service.verifyAccessToken(`${valid.slice(0, -1)}x`)).toBeNull();
    expect(service.verifyAccessToken('not-a-jwt')).toBeNull();
  });

  it('fails startup if the signing private key does not match the active public key', () => {
    expect(() =>
      createService({
        ...config,
        privateKey: previous.privateKey,
      }),
    ).toThrow('JWT signing key does not match the active public key');
  });
});
