import type { Request } from 'express';

/** Requête enrichie par le middleware de trace. */
export interface RequeteLightway extends Request {
  traceId?: string;
}
