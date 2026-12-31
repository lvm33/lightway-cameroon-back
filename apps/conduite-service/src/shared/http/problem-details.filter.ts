import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch(HttpException)
export class ProblemDetailsFilter implements ExceptionFilter<HttpException> {
  catch(exception: HttpException, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const status = exception.getStatus();
    const body = exception.getResponse();
    const detail = extractDetail(body, exception.message);
    const requestId = request.header('x-request-id');

    response
      .status(status)
      .type('application/problem+json')
      .json({
        type: 'about:blank',
        title: titleFor(status),
        status,
        code: codeFor(status),
        detail,
        ...(requestId ? { traceId: requestId } : {}),
      });
  }
}

function extractDetail(body: string | object, fallback: string): string {
  if (typeof body === 'string') return body;
  const message = (body as { message?: unknown }).message;
  if (typeof message === 'string') return message;
  if (Array.isArray(message)) {
    return message.filter((item): item is string => typeof item === 'string').join('; ');
  }
  return fallback;
}

function titleFor(status: number): string {
  return HttpStatus[status] ?? 'Erreur';
}

function codeFor(status: number): string {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'VALIDATION';
    case HttpStatus.UNAUTHORIZED:
      return 'NON_AUTHENTIFIE';
    case HttpStatus.FORBIDDEN:
      return 'ACCES_INTERDIT';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'TROP_DE_REQUETES';
    case HttpStatus.GATEWAY_TIMEOUT:
      return 'FOURNISSEUR_DELAI_DEPASSE';
    case HttpStatus.SERVICE_UNAVAILABLE:
      return 'FOURNISSEUR_INDISPONIBLE';
    default:
      return 'ERREUR_HTTP';
  }
}
