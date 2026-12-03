import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import {
  AccessForbiddenException,
  AuthenticationRequiredException,
} from '../common/errors/problem-exception';
import { Role } from '../domain/models/auth-enums';
import { AccessTokenClaims, TokenService } from './token.service';
import { IS_PUBLIC_KEY, REQUIRED_ROLES_KEY } from './auth.decorators';

export type AuthenticatedRequest = Request & { user?: AccessTokenClaims };

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokenService: TokenService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const match =
      typeof authorization === 'string'
        ? /^Bearer ([^\s]+)$/i.exec(authorization)
        : null;
    const claims = match ? this.tokenService.verifyAccessToken(match[1]) : null;
    if (!claims) {
      throw new AuthenticationRequiredException();
    }

    request.user = claims;
    const requiredRoles = this.reflector.getAllAndOverride<Role[]>(
      REQUIRED_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (requiredRoles && !requiredRoles.includes(claims.role)) {
      throw new AccessForbiddenException();
    }
    return true;
  }
}
