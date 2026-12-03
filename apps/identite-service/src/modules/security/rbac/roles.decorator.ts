import { SetMetadata } from '@nestjs/common';
import type { Role } from '../../users/business/utilisateur';

export const CLE_ROLES = 'lightway:roles';

/** Rôles autorisés sur la route ; sans ce décorateur, tout utilisateur authentifié passe. */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator =>
  SetMetadata(CLE_ROLES, roles);
