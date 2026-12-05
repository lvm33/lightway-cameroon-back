import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type { RequeteLightway } from '../../../shared/http/requete';
import { TokenService } from '../../tokens/business/token.service';
import { CLE_PUBLIC } from './public.decorator';

/**
 * Garde globale (A8) : exige un jeton d'accès Bearer valide, sauf sur les routes @Public().
 * L'utilisateur authentifié est placé dans `req.utilisateur`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const estPublic = this.reflector.getAllAndOverride<boolean>(CLE_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (estPublic) return true;

    const req = context.switchToHttp().getRequest<RequeteLightway>();
    const [schema, jeton] = (req.headers.authorization ?? '').split(' ');
    if (schema?.toLowerCase() !== 'bearer' || !jeton)
      throw new ErreurMetier('NON_AUTHENTIFIE');
    req.utilisateur = await this.tokens.verifierAcces(jeton);
    return true;
  }
}
