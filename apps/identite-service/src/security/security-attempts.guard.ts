import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { ValidationProblemException } from '../common/errors/problem-exception';
import { LimiteurTentatives } from './limiteur-tentatives.service';
import {
  SECURITY_ATTEMPTS_KEY,
  SecurityAttemptsOptions,
} from './security-attempts.decorator';

@Injectable()
export class SecurityAttemptsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: LimiteurTentatives,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const options = this.reflector.getAllAndOverride<
      SecurityAttemptsOptions | undefined
    >(SECURITY_ATTEMPTS_KEY, [context.getHandler(), context.getClass()]);
    if (!options) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const body = request.body as Record<string, unknown> | undefined;
    const identifiant =
      typeof body?.[options.identifiantChamp] === 'string'
        ? body[options.identifiantChamp].trim()
        : '';
    const adresseIp = request.ip ?? '';

    if (!identifiant || !adresseIp) {
      throw new ValidationProblemException([
        {
          champ: !identifiant ? options.identifiantChamp : 'adresseIp',
          message: 'Cette valeur est obligatoire.',
        },
      ]);
    }

    await this.limiter.verifier(identifiant, adresseIp);
    return true;
  }
}
