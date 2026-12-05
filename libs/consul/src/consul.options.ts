import { hostname, networkInterfaces } from 'node:os';

/** Configuration d'un service vis-à-vis de Consul (enregistrement et résolution). */
export interface ConsulOptions {
  /** Adresse de l'agent Consul, par exemple http://consul:8500. */
  consulUrl: string;
  /** Jeton ACL Consul, si les ACL sont activées. */
  token?: string;
  /** Nom logique du service dans le registre (identite-service, api-gateway…). */
  serviceName: string;
  /** Identifiant unique de l'instance ; par défaut nom-hôte-port. */
  serviceId: string;
  /** Adresse annoncée aux autres services (nom DNS du conteneur, IP, ou « auto » : première IPv4 non locale). */
  serviceAddress: string;
  /** Adresse utilisée par Consul pour la sonde de santé ; par défaut serviceAddress. */
  checkAddress: string;
  /** Port d'écoute HTTP du service. */
  port: number;
  /** Chemin de la sonde de vivacité appelée par Consul. */
  healthPath: string;
  /** Intervalle entre deux sondes (format Consul : 10s, 1m…). */
  checkInterval: string;
  /** Délai après lequel une instance en échec est retirée du registre. */
  deregisterAfter: string;
  tags: string[];
  meta: Record<string, string>;
  /** Durée de mise en cache des instances résolues, en millisecondes. */
  cacheTtlMs: number;
  /** Délai d'attente des appels à Consul, en millisecondes. */
  requestTimeoutMs: number;
}

export const CONSUL_OPTIONS = Symbol('CONSUL_OPTIONS');

export interface ConsulModuleOptions extends Partial<ConsulOptions> {
  serviceName: string;
  /** Port utilisé si la variable PORT n'est pas définie. */
  defaultPort: number;
  /** Ajoute le contrôleur GET /health/live (vrai par défaut). */
  healthController?: boolean;
}

/** Lit la configuration dans l'environnement ; les valeurs passées en code servent de défaut. */
export function resolveConsulOptions(
  input: ConsulModuleOptions,
  env: NodeJS.ProcessEnv = process.env,
): ConsulOptions {
  const port = Number(env.PORT ?? input.port ?? input.defaultPort);
  const serviceName = env.SERVICE_NAME ?? input.serviceName;
  const requested = env.SERVICE_ADDRESS ?? input.serviceAddress ?? '127.0.0.1';
  const serviceAddress =
    requested === 'auto' ? (firstExternalIPv4() ?? '127.0.0.1') : requested;
  return {
    consulUrl: (
      env.CONSUL_URL ??
      input.consulUrl ??
      'http://127.0.0.1:8500'
    ).replace(/\/+$/, ''),
    token: env.CONSUL_TOKEN ?? input.token,
    serviceName,
    serviceId:
      env.SERVICE_ID ??
      input.serviceId ??
      `${serviceName}-${hostname()}-${port}`,
    serviceAddress,
    checkAddress:
      env.CONSUL_CHECK_ADDRESS ?? input.checkAddress ?? serviceAddress,
    port,
    healthPath: input.healthPath ?? '/health/live',
    checkInterval: env.CONSUL_CHECK_INTERVAL ?? input.checkInterval ?? '10s',
    deregisterAfter:
      env.CONSUL_DEREGISTER_AFTER ?? input.deregisterAfter ?? '1m',
    tags: input.tags ?? [],
    meta: { version: env.npm_package_version ?? '0.0.0', ...input.meta },
    cacheTtlMs: Number(env.CONSUL_CACHE_TTL_MS ?? input.cacheTtlMs ?? 5000),
    requestTimeoutMs: Number(
      env.CONSUL_TIMEOUT_MS ?? input.requestTimeoutMs ?? 3000,
    ),
  };
}

/** Première adresse IPv4 non locale de la machine (adresse du conteneur sur son réseau Docker). */
export function firstExternalIPv4(): string | undefined {
  for (const addresses of Object.values(networkInterfaces())) {
    const found = addresses?.find((a) => a.family === 'IPv4' && !a.internal);
    if (found) return found.address;
  }
  return undefined;
}
