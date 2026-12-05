import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type { RequeteLightway } from '../../../shared/http/requete';
import type { Role } from '../../users/business/utilisateur';
import { CLE_ROLES } from './roles.decorator';

/** Garde globale exécutée après JwtAuthGuard : vérifie le rôle exigé par @Roles() (A8). */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(
      CLE_ROLES,
      [context.getHandler(), context.getClass()],
    );
    if (!roles?.length) return true;
    const { utilisateur } = context
      .switchToHttp()
      .getRequest<RequeteLightway>();
    if (!utilisateur) throw new ErreurMetier('NON_AUTHENTIFIE');
    if (!roles.includes(utilisateur.role as Role))
      throw new ErreurMetier('ACCES_INTERDIT');
    return true;
  }
}
