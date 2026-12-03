import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import { Observable, catchError, concatMap, from, throwError } from 'rxjs';
import { ResultatSecurite } from '../domain/models/auth-enums';
import { JournalSecuriteService } from './journal-securite.service';
import { LimiteurTentatives } from './limiteur-tentatives.service';
import {
  SECURITY_ATTEMPTS_KEY,
  SecurityAttemptsOptions,
} from './security-attempts.decorator';

@Injectable()
export class SecurityAttemptsInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: LimiteurTentatives,
    private readonly journal: JournalSecuriteService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const options = this.reflector.getAllAndOverride<
      SecurityAttemptsOptions | undefined
    >(SECURITY_ATTEMPTS_KEY, [context.getHandler(), context.getClass()]);
    if (!options) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const body = request.body as Record<string, unknown> | undefined;
    const identifiant =
      typeof body?.[options.identifiantChamp] === 'string'
        ? body[options.identifiantChamp].trim()
        : null;
    const adresseIp = request.ip ?? '';
    const agentUtilisateur =
      typeof request.headers['user-agent'] === 'string'
        ? request.headers['user-agent']
        : 'unknown';

    return next.handle().pipe(
      concatMap((result) => {
        if (!identifiant) {
          return from(Promise.resolve(result));
        }
        return from(
          this.journal.enregistrer({
            type: options.successEvent,
            utilisateurId: null,
            identifiantSaisi: identifiant,
            adresseIp,
            agentUtilisateur,
            resultat: ResultatSecurite.SUCCES,
          }),
        ).pipe(concatMap(() => from(Promise.resolve(result))));
      }),
      catchError((error: unknown) =>
        from(
          (async () => {
          if (identifiant) {
            await this.limiter.enregistrerEchec(identifiant, adresseIp);
          }
          await this.journal.enregistrer({
            type: options.failureEvent,
            utilisateurId: null,
            identifiantSaisi: identifiant,
            adresseIp,
            agentUtilisateur,
            resultat: ResultatSecurite.ECHEC,
          });
          })(),
        ).pipe(concatMap(() => throwError(() => error))),
      ),
    );
  }
}
