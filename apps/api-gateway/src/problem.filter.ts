import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { problem, sendProblem } from './problem';

/** Erreurs produites par la passerelle elle-même (hors requêtes transmises) au format Problem Details. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<IncomingMessage & { originalUrl?: string }>();
    const res = http.getResponse<ServerResponse>();
    const traceId = randomUUID();
    const path = (req.originalUrl ?? req.url ?? '/').split('?', 1)[0];

    if (exception instanceof NotFoundException) {
      return sendProblem(res, problem('ROUTE_INCONNUE', traceId, path), {
        'x-request-id': traceId,
      });
    }
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const body = {
        ...problem('ERREUR_INTERNE', traceId, path),
        status: exception.getStatus(),
        title: exception.message,
      };
      return sendProblem(res, body, { 'x-request-id': traceId });
    }
    this.logger.error(
      `[${traceId}] ${(exception as Error)?.stack ?? String(exception)}`,
    );
    sendProblem(res, problem('ERREUR_INTERNE', traceId, path), {
      'x-request-id': traceId,
    });
  }
}
