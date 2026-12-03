import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { NextFunction, Request, Response } from 'express';

export type TraceRequest = Request & { traceId?: string };

@Injectable()
export class TraceIdMiddleware implements NestMiddleware {
  use(request: TraceRequest, response: Response, next: NextFunction): void {
    request.traceId = randomUUID();
    response.setHeader('X-Trace-Id', request.traceId);
    next();
  }
}
