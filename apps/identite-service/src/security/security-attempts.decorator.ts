import { SetMetadata } from '@nestjs/common';
import { TypeEvenementSecurite } from '../domain/models/auth-enums';

export const SECURITY_ATTEMPTS_KEY = 'identity:security-attempts';

export interface SecurityAttemptsOptions {
  identifiantChamp: string;
  successEvent: TypeEvenementSecurite;
  failureEvent: TypeEvenementSecurite;
}

export const SecurityAttempts = (
  options: SecurityAttemptsOptions,
): MethodDecorator & ClassDecorator =>
  SetMetadata(SECURITY_ATTEMPTS_KEY, options);
