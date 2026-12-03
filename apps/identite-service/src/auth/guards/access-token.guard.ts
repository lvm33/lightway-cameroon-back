import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SessionService } from '../application/session.service';
import {
  TokenService,
  type ClaimsJetonAcces,
} from '../application/token.service';

type RequestAuthentifie = Request & { user?: ClaimsJetonAcces };

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestAuthentifie>();
    const authorization = request.headers.authorization;
    const correspondance =
      typeof authorization === 'string'
        ? /^Bearer ([A-Za-z0-9._-]+)$/.exec(authorization)
        : null;

    if (!correspondance) {
      throw new UnauthorizedException();
    }

    const claims = this.tokens.verifierJetonAcces(correspondance[1]);
    const sessionActive = await this.sessions.sessionEtJetonActifs(
      claims.sub,
      claims.sid,
      claims.jti,
    );

    if (!sessionActive) {
      throw new UnauthorizedException({
        code: 'JETON_REVOQUE',
        message: 'La session est expirée ou révoquée.',
      });
    }

    request.user = claims;
    return true;
  }
}
