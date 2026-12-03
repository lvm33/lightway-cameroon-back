import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Response } from 'express';
import {
  FieldError,
  ProblemDefinition,
  ProblemCode,
  ProblemException,
  ValidationProblemException,
} from './errors/problem-exception';
import { TraceRequest } from './trace-id.middleware';

interface ProblemBody {
  type: string;
  title: string;
  status: number;
  code: ProblemCode;
  detail: string;
  instance: string;
  traceId: string;
  erreurs?: FieldError[];
}

interface ResolvedProblem extends ProblemDefinition {
  retryAfterSeconds?: number;
}

@Catch()
@Injectable()
export class ProblemExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<TraceRequest>();
    const response = http.getResponse<Response>();
    const traceId = request.traceId ?? randomUUID();
    const problem = this.toProblem(exception);
    const body: ProblemBody = {
      type: `/erreurs/${problem.code.toLowerCase().replace(/_/g, '-')}`,
      title: problem.title,
      status: problem.status,
      code: problem.code,
      detail: problem.detail,
      instance: request.originalUrl.split('?')[0],
      traceId,
    };

    if (problem.errors && problem.code === 'VALIDATION') {
      body.erreurs = problem.errors;
    }

    if (problem.retryAfterSeconds !== undefined) {
      response.setHeader('Retry-After', problem.retryAfterSeconds);
    }
    response.setHeader('X-Trace-Id', traceId);
    response.status(problem.status).type('application/problem+json').json(body);

    const logMessage = JSON.stringify({
      traceId,
      status: problem.status,
      code: problem.code,
      method: request.method,
      path: request.path,
    });
    if (problem.status >= 500) {
      this.logger.error(logMessage);
    } else {
      this.logger.warn(logMessage);
    }
  }

  private toProblem(exception: unknown): ResolvedProblem {
    if (exception instanceof ProblemException) {
      return {
        ...exception.problem,
        retryAfterSeconds: exception.retryAfterSeconds,
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const validationErrors = this.readValidationErrors(response);
      if (status === HttpStatus.BAD_REQUEST) {
        return new ValidationProblemException(validationErrors).problem;
      }
      if (status === HttpStatus.UNAUTHORIZED) {
        return {
          code: 'NON_AUTHENTIFIE',
          title: 'Authentification requise',
          status,
          detail: 'Un jeton d’accès valide est requis.',
        };
      }
      if (status === HttpStatus.FORBIDDEN) {
        return {
          code: 'ACCES_INTERDIT',
          title: 'Accès interdit',
          status,
          detail: 'Vous ne disposez pas des droits nécessaires.',
        };
      }
      if (status === HttpStatus.TOO_MANY_REQUESTS) {
        return {
          code: 'TROP_DE_TENTATIVES',
          title: 'Trop de tentatives',
          status,
          detail: 'Trop de tentatives. Réessayez après le délai indiqué.',
        };
      }
      if (status === HttpStatus.CONFLICT) {
        return {
          code: 'IDENTIFIANT_EXISTANT',
          title: 'Identifiant déjà utilisé',
          status,
          detail: 'Un compte existe déjà avec cet identifiant.',
        };
      }
      if (status === HttpStatus.GONE) {
        return {
          code: 'CODE_EXPIRE',
          title: 'Code expiré',
          status,
          detail: 'Le code a expiré. Demandez-en un nouveau.',
        };
      }
      if (status === HttpStatus.NOT_FOUND) {
        return {
          code: 'ERREUR_INTERNE',
          title: 'Ressource introuvable',
          status,
          detail: 'La ressource demandée est introuvable.',
        };
      }
      if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
        return {
          code: 'ERREUR_INTERNE',
          title: 'Erreur interne',
          status,
          detail: 'Une erreur inattendue est survenue.',
        };
      }
      return {
        code: 'ERREUR_INTERNE',
        title: 'Requête refusée',
        status,
        detail: 'La requête ne peut être traitée.',
      };
    }

    return {
      code: 'ERREUR_INTERNE',
      title: 'Erreur interne',
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      detail: 'Une erreur inattendue est survenue.',
    };
  }

  private readValidationErrors(response: unknown): FieldError[] {
    if (!response || typeof response !== 'object') {
      return [];
    }

    const errors = (response as { erreurs?: unknown; message?: unknown })
      .erreurs;
    if (Array.isArray(errors)) {
      return errors.filter(
        (error): error is FieldError =>
          typeof error === 'object' &&
          error !== null &&
          typeof (error as FieldError).champ === 'string' &&
          typeof (error as FieldError).message === 'string',
      );
    }

    const messages = (response as { message?: unknown }).message;
    if (!Array.isArray(messages)) {
      return [];
    }

    return messages.map((message: unknown) => {
      if (typeof message !== 'string') {
        return { champ: 'requête', message: 'Valeur invalide.' };
      }
      const separator = message.indexOf(' ');
      return {
        champ: separator > 0 ? message.slice(0, separator) : 'requête',
        message: separator > 0 ? message.slice(separator + 1) : message,
      };
    });
  }
}
