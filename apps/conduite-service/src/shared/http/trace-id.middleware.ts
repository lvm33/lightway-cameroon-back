import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import type { RequeteLightway } from './requete';

const ID_VALIDE = /^[\w.:-]{1,128}$/;

/** Reprend le X-Request-Id posé par la passerelle (ou en crée un) et le renvoie au client. */
export function traceIdMiddleware(
  req: RequeteLightway,
  res: Response,
  next: NextFunction,
): void {
  const recu = req.headers['x-request-id'];
  req.traceId =
    typeof recu === 'string' && ID_VALIDE.test(recu) ? recu : randomUUID();
  res.setHeader('x-request-id', req.traceId);
  next();
}
