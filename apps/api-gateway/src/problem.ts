import type { ServerResponse } from 'node:http';

/** Codes d'erreur propres à la passerelle (en plus de ceux des microservices). */
export type GatewayErrorCode =
  | 'ROUTE_INCONNUE'
  | 'SERVICE_INDISPONIBLE'
  | 'ERREUR_PASSERELLE'
  | 'DELAI_DEPASSE'
  | 'ERREUR_INTERNE';

const PROBLEMS: Record<
  GatewayErrorCode,
  { status: number; type: string; title: string }
> = {
  ROUTE_INCONNUE: {
    status: 404,
    type: '/erreurs/route-inconnue',
    title: 'Route inconnue',
  },
  SERVICE_INDISPONIBLE: {
    status: 503,
    type: '/erreurs/service-indisponible',
    title: 'Service temporairement indisponible',
  },
  ERREUR_PASSERELLE: {
    status: 502,
    type: '/erreurs/erreur-passerelle',
    title: 'Le service a répondu de façon inattendue',
  },
  DELAI_DEPASSE: {
    status: 504,
    type: '/erreurs/delai-depasse',
    title: 'Le service a mis trop de temps à répondre',
  },
  ERREUR_INTERNE: {
    status: 500,
    type: '/erreurs/erreur-interne',
    title: 'Erreur interne',
  },
};

export interface Problem {
  type: string;
  title: string;
  status: number;
  code: GatewayErrorCode;
  detail?: string;
  instance?: string;
  traceId: string;
}

export function problem(
  code: GatewayErrorCode,
  traceId: string,
  instance?: string,
  detail?: string,
): Problem {
  const p = PROBLEMS[code];
  return {
    type: p.type,
    title: p.title,
    status: p.status,
    code,
    detail,
    instance,
    traceId,
  };
}

/** Écrit une réponse « Problem Details » (RFC 9457), même format que les microservices. */
export function sendProblem(
  res: ServerResponse,
  body: Problem,
  extraHeaders: Record<string, string> = {},
): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const json = JSON.stringify(body);
  res.writeHead(body.status, {
    ...extraHeaders,
    'content-type': 'application/problem+json; charset=utf-8',
    'content-length': Buffer.byteLength(json),
    'cache-control': 'no-store',
  });
  res.end(json);
}
