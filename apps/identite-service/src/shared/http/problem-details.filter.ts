import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  type CodeErreur,
  CODES_ERREUR,
  typeErreur,
} from '../erreurs/code-erreur';
import { type ErreurChamp, ErreurMetier } from '../erreurs/erreur-metier';
import type { RequeteLightway } from './requete';

/** Corps d'erreur du contrat (schéma Probleme, RFC 9457). */
export interface Probleme {
  type: string;
  title: string;
  status: number;
  code: CodeErreur;
  detail: string;
  instance: string;
  traceId: string;
  erreurs?: ErreurChamp[];
}

const CODE_PAR_STATUT: Record<number, CodeErreur> = {
  400: 'VALIDATION',
  401: 'NON_AUTHENTIFIE',
  403: 'ACCES_INTERDIT',
  404: 'ROUTE_INCONNUE',
  429: 'TROP_DE_TENTATIVES',
};

/** Filtre global : toute erreur sort en application/problem+json avec un code métier et un traceId. */
@Catch()
export class ProblemDetailsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Erreurs');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<RequeteLightway>();
    const res = http.getResponse<Response>();
    const traceId = req.traceId ?? 'inconnu';
    const { code, detail, erreurs, retryAfter } = this.traduire(exception);
    const definition = CODES_ERREUR[code];

    if (definition.status >= 500) {
      this.logger.error(
        `[${traceId}] ${req.method} ${req.path} : ${(exception as Error)?.stack ?? String(exception)}`,
      );
    }
    if (retryAfter !== undefined)
      res.setHeader('Retry-After', String(retryAfter));

    const corps: Probleme = {
      type: typeErreur(code),
      title: definition.titre,
      status: definition.status,
      code,
      detail,
      instance: req.originalUrl.split('?', 1)[0],
      traceId,
      ...(erreurs ? { erreurs } : {}),
    };
    res.status(definition.status).type('application/problem+json').json(corps);
  }

  private traduire(exception: unknown): {
    code: CodeErreur;
    detail: string;
    erreurs?: ErreurChamp[];
    retryAfter?: number;
  } {
    if (exception instanceof ErreurMetier) {
      return {
        code: exception.code,
        detail: exception.message,
        erreurs: exception.options.erreurs,
        retryAfter: exception.options.retryAfter,
      };
    }
    if (exception instanceof ThrottlerException) {
      return {
        code: 'TROP_DE_TENTATIVES',
        detail: CODES_ERREUR.TROP_DE_TENTATIVES.detail,
      };
    }
    if (exception instanceof HttpException) {
      const code = CODE_PAR_STATUT[exception.getStatus()];
      // Corps JSON illisible, etc. : erreur du client, sans détail interne.
      if (code) return { code, detail: CODES_ERREUR[code].detail };
    }
    return {
      code: 'ERREUR_INTERNE',
      detail: CODES_ERREUR.ERREUR_INTERNE.detail,
    };
  }
}
