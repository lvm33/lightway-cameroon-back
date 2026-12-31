import {
  type ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createServer, type Server } from 'node:http';
import { generateKeyPairSync, type KeyObject } from 'node:crypto';
import { exportJWK, SignJWT } from 'jose';
import type { ConduiteConfig } from '../config/conduite-config';
import { ConductorJwtGuard } from './conductor-jwt.guard';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const config: ConduiteConfig = {
  nodeEnv: 'test',
  port: 3003,
  jwt: {
    jwksUrl: 'http://localhost:3001/.well-known/jwks.json',
    issuer: 'lightway-identite',
    audience: 'lightway-api',
  },
  here: { timeoutMs: 20_000 },
};

describe('ConductorJwtGuard', () => {
  let server: Server;
  let jwksUrl: string;

  beforeAll(async () => {
    const publicJwk = await exportJWK(publicKey);
    server = createServer((_request, response) => {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          keys: [{ ...publicJwk, kid: 'conduite-test', alg: 'RS256', use: 'sig' }],
        }),
      );
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Unable to start the local JWKS test server');
    }
    jwksUrl = `http://127.0.0.1:${address.port}/.well-known/jwks.json`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it.each([undefined, 'Basic invalid', 'Bearer'])(
    'rejects malformed or absent authorization header %s',
    async (authorization) => {
      const configService = new ConfigService<
        { conduite: ConduiteConfig },
        true
      >({ conduite: config });
      const guard = new ConductorJwtGuard(configService);
      const context = {
        switchToHttp: () => ({
          getRequest: () => ({ headers: { authorization } }),
        }),
      } as ExecutionContext;

      await expect(guard.canActivate(context)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    },
  );

  it('accepts a signed conductor token and rejects other roles', async () => {
    const conductorGuard = createGuard();
    const conductorToken = await createAccessToken('CONDUCTEUR');
    await expect(
      conductorGuard.canActivate(contextFor(`Bearer ${conductorToken}`)),
    ).resolves.toBe(true);

    const administratorToken = await createAccessToken('ADMINISTRATEUR');
    await expect(
      createGuard().canActivate(contextFor(`Bearer ${administratorToken}`)),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects a token signed with a different key', async () => {
    const { privateKey: otherPrivateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const invalidToken = await createAccessToken(
      'CONDUCTEUR',
      otherPrivateKey,
    );

    await expect(
      createGuard().canActivate(contextFor(`Bearer ${invalidToken}`)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  function createGuard(): ConductorJwtGuard {
    const testConfig = {
      ...config,
      jwt: { ...config.jwt, jwksUrl },
    };
    const configService = new ConfigService<
      { conduite: ConduiteConfig },
      true
    >({ conduite: testConfig });
    return new ConductorJwtGuard(configService);
  }

  function contextFor(authorization: string): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization } }),
      }),
    } as ExecutionContext;
  }

  function createAccessToken(
    role: string,
    signer: KeyObject = privateKey,
  ): Promise<string> {
    return new SignJWT({ role })
      .setProtectedHeader({ alg: 'RS256', kid: 'conduite-test' })
      .setSubject('driver-test')
      .setIssuer(config.jwt.issuer)
      .setAudience(config.jwt.audience)
      .setExpirationTime('5m')
      .sign(signer);
  }
});
