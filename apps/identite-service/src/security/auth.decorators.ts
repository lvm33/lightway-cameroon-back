import { SetMetadata } from '@nestjs/common';
import { Role } from '../domain/models/auth-enums';

export const IS_PUBLIC_KEY = 'identity:is-public';
export const REQUIRED_ROLES_KEY = 'identity:required-roles';

export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);

export const roles = (...requiredRoles: Role[]): MethodDecorator =>
  SetMetadata(REQUIRED_ROLES_KEY, requiredRoles);
