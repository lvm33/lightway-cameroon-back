import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import {
  getConduiteConfig,
  type ConduiteConfigService,
} from '../config/conduite-config';

@Injectable()
export class ConductorJwtGuard implements CanActivate {
  private readonly jwks;
  private readonly config;

  constructor(
    @Inject(ConfigService) configService: ConduiteConfigService,
  ) {
    this.config = getConduiteConfig(configService);
    this.jwks = createRemoteJWKSet(new URL(this.config.jwt.jwksUrl), {
      timeoutDuration: 5_000,
    });
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      headers: { authorization?: string | string[] };
    }>();
    const authorization = request.headers.authorization;
    const match =
      typeof authorization === 'string'
        ? /^Bearer ([^\s]+)$/i.exec(authorization)
        : undefined;
    if (!match) {
      throw new UnauthorizedException('Un jeton Bearer valide est requis.');
    }

    let payload;
    try {
      ({ payload } = await jwtVerify(match[1], this.jwks, {
        issuer: this.config.jwt.issuer,
        audience: this.config.jwt.audience,
        algorithms: ['RS256'],
      }));
    } catch (error) {
      if (isTokenRejection(error)) {
        throw new UnauthorizedException('Le jeton Bearer est invalide.');
      }
      throw new ServiceUnavailableException(
        'Le service de vérification des jetons est indisponible.',
      );
    }

    if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
      throw new UnauthorizedException('Le jeton ne contient pas de sujet valide.');
    }
    if (payload.role !== 'CONDUCTEUR') {
      throw new ForbiddenException('Le rôle CONDUCTEUR est requis.');
    }
    return true;
  }
}

function isTokenRejection(error: unknown): boolean {
  return (
    error instanceof errors.JWTExpired ||
    error instanceof errors.JWTClaimValidationFailed ||
    error instanceof errors.JWTInvalid ||
    error instanceof errors.JWSInvalid ||
    error instanceof errors.JWSSignatureVerificationFailed ||
    error instanceof errors.JWKSNoMatchingKey
  );
}
