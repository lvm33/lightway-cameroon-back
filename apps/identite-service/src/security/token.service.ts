import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  KeyObject,
  createPrivateKey,
  createPublicKey,
  createSign,
  createVerify,
  randomUUID,
} from 'node:crypto';
import { AppConfig, TokenConfig } from '../config/app-config';
import { Role } from '../domain/models/auth-enums';

export interface AccessTokenClaims {
  sub: string;
  role: Role;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  jti: string;
}

interface JwksKey {
  kty: 'RSA';
  kid: string;
  use: 'sig';
  alg: 'RS256';
  n: string;
  e: string;
}

@Injectable()
export class TokenService {
  private readonly config: TokenConfig;
  private readonly activeKid: string;
  private readonly privateKey: KeyObject;
  private readonly publicKeys = new Map<string, KeyObject>();
  private readonly jwksKeys: JwksKey[];

  constructor(config: ConfigService<AppConfig, true>) {
    this.config = config.getOrThrow<TokenConfig>('tokens');
    const activeKid = this.config.activeKid;
    if (
      !activeKid ||
      !this.config.privateKey ||
      !this.config.publicKeys[activeKid]
    ) {
      throw new Error(
        'Configure JWT_ACTIVE_KID, JWT_PRIVATE_KEY_B64 and JWT_PUBLIC_KEYS_B64 before starting the identity service',
      );
    }

    this.activeKid = activeKid;
    this.privateKey = createPrivateKey(this.config.privateKey);
    this.assertRsaKey(this.privateKey, 'active private key');
    this.jwksKeys = Object.entries(this.config.publicKeys).map(([kid, pem]) => {
      const key = createPublicKey(pem);
      this.assertRsaKey(key, `public key ${kid}`);
      this.publicKeys.set(kid, key);
      const jwk = key.export({ format: 'jwk' });
      if (!jwk.n || !jwk.e) {
        throw new Error(
          `Public key ${kid} cannot be represented as an RSA JWK`,
        );
      }
      return {
        kty: 'RSA',
        kid,
        use: 'sig',
        alg: 'RS256',
        n: jwk.n,
        e: jwk.e,
      };
    });

    if (!this.matchesActiveKey(activeKid)) {
      throw new Error('JWT signing key does not match the active public key');
    }
  }

  signAccessToken(
    subject: { id: string; role: Role },
    nowSeconds = Math.floor(Date.now() / 1000),
  ): string {
    const header = {
      alg: 'RS256',
      typ: 'JWT',
      kid: this.activeKid,
    };
    const claims: AccessTokenClaims = {
      sub: subject.id,
      role: subject.role,
      iss: this.config.issuer,
      aud: this.config.audience,
      iat: nowSeconds,
      exp: nowSeconds + this.config.expiresInSeconds,
      jti: randomUUID(),
    };
    const signingInput = `${this.encodeJson(header)}.${this.encodeJson(claims)}`;
    const signer = createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    return `${signingInput}.${signer.sign(this.privateKey).toString('base64url')}`;
  }

  verifyAccessToken(
    token: string,
    nowSeconds = Math.floor(Date.now() / 1000),
  ): AccessTokenClaims | null {
    if (token.length > 8192) {
      return null;
    }

    const parts = token.split('.');
    if (parts.length !== 3 || parts.some((part) => part.length === 0)) {
      return null;
    }

    const header = this.decodeJson(parts[0]);
    const claims = this.decodeJson(parts[1]);
    if (
      !header ||
      header.alg !== 'RS256' ||
      header.typ !== 'JWT' ||
      typeof header.kid !== 'string'
    ) {
      return null;
    }
    const key = this.publicKeys.get(header.kid);
    if (
      !key ||
      !this.verifySignature(key, `${parts[0]}.${parts[1]}`, parts[2])
    ) {
      return null;
    }

    if (
      !claims ||
      typeof claims.sub !== 'string' ||
      !Object.values(Role).includes(claims.role as Role) ||
      claims.iss !== this.config.issuer ||
      claims.aud !== this.config.audience ||
      !Number.isInteger(claims.iat) ||
      !Number.isInteger(claims.exp) ||
      typeof claims.jti !== 'string' ||
      claims.jti.length === 0 ||
      claims.exp <= nowSeconds ||
      claims.iat > nowSeconds + 60 ||
      claims.exp - claims.iat !== this.config.expiresInSeconds
    ) {
      return null;
    }

    return claims as AccessTokenClaims;
  }

  getJwks(): { keys: JwksKey[] } {
    return { keys: this.jwksKeys.map((key) => ({ ...key })) };
  }

  get accessTokenLifetimeSeconds(): number {
    return this.config.expiresInSeconds;
  }

  private matchesActiveKey(kid: string): boolean {
    const publicKey = this.publicKeys.get(kid);
    if (!publicKey) {
      return false;
    }
    const probe = 'lightway-active-key-check';
    const signer = createSign('RSA-SHA256');
    signer.update(probe);
    signer.end();
    const signature = signer.sign(this.privateKey);
    const verifier = createVerify('RSA-SHA256');
    verifier.update(probe);
    verifier.end();
    return verifier.verify(publicKey, signature);
  }

  private assertRsaKey(key: KeyObject, description: string): void {
    if (
      key.asymmetricKeyType !== 'rsa' ||
      (key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
    ) {
      throw new Error(
        `${description} must be an RSA key of at least 2048 bits`,
      );
    }
  }

  private encodeJson(value: object): string {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }

  private decodeJson(value: string): Record<string, unknown> | null {
    try {
      const parsed: unknown = JSON.parse(
        Buffer.from(value, 'base64url').toString('utf8'),
      );
      return parsed !== null &&
        typeof parsed === 'object' &&
        !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }

  private verifySignature(
    key: KeyObject,
    signingInput: string,
    signature: string,
  ): boolean {
    try {
      const verifier = createVerify('RSA-SHA256');
      verifier.update(signingInput);
      verifier.end();
      return verifier.verify(key, Buffer.from(signature, 'base64url'));
    } catch {
      return false;
    }
  }
}
