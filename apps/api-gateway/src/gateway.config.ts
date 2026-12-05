import { GATEWAY_ROUTES, type GatewayRoute } from './gateway.routes';

export interface GatewayConfig {
  routes: GatewayRoute[];
  /** Délai maximal d'attente d'une réponse d'un service, en millisecondes. */
  upstreamTimeoutMs: number;
  /** Origines autorisées par CORS (plateforme web d'administration). Vide : CORS désactivé. */
  corsOrigins: string[];
}

export const GATEWAY_CONFIG = Symbol('GATEWAY_CONFIG');

export function gatewayConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): GatewayConfig {
  return {
    routes: GATEWAY_ROUTES,
    upstreamTimeoutMs: Number(env.GATEWAY_UPSTREAM_TIMEOUT_MS ?? 30_000),
    corsOrigins: (env.GATEWAY_CORS_ORIGINS ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  };
}
