/**
 * Table de routage de la passerelle : préfixe public → nom du service dans Consul.
 * Les chemins sont transmis tels quels (pas de réécriture) : chaque microservice expose
 * déjà ses routes sous /api/v1/<domaine>, comme le prévoit le contrat OpenAPI.
 */
export interface GatewayRoute {
  prefix: string;
  service: string;
}

export const GATEWAY_ROUTES: GatewayRoute[] = [
  // Microservice « Identité et accès » (contrat identite-service/docs/api/openapi.yaml).
  { prefix: '/api/v1/auth', service: 'identite-service' },
  { prefix: '/api/v1/users', service: 'identite-service' },
  { prefix: '/.well-known/jwks.json', service: 'identite-service' },
  // Microservice « Conduite » (contrat conduite-service/docs/api/openapi.yaml).
  { prefix: '/api/v1/conduite', service: 'conduite-service' },
];

/** Route dont le préfixe correspond au chemin (préfixe le plus long d'abord), ou undefined. */
export function matchRoute(
  pathname: string,
  routes: GatewayRoute[] = GATEWAY_ROUTES,
): GatewayRoute | undefined {
  let best: GatewayRoute | undefined;
  for (const route of routes) {
    const hit =
      pathname === route.prefix ||
      pathname.startsWith(
        route.prefix.endsWith('/') ? route.prefix : `${route.prefix}/`,
      );
    if (hit && (!best || route.prefix.length > best.prefix.length))
      best = route;
  }
  return best;
}
