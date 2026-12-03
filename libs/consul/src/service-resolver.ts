import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConsulClient } from './consul.client';
import { CONSUL_OPTIONS, type ConsulOptions } from './consul.options';

export interface ServiceInstance {
  id: string;
  address: string;
  port: number;
  /** URL de base, par exemple http://identite-service:3001. */
  url: string;
  meta: Record<string, string>;
}

/** Aucune instance saine du service n'est enregistrée. */
export class NoHealthyInstanceError extends Error {
  constructor(readonly serviceName: string) {
    super(`Aucune instance saine du service « ${serviceName} ».`);
    this.name = 'NoHealthyInstanceError';
  }
}

/** Consul est injoignable et aucune liste d'instances n'est en cache. */
export class RegistryUnavailableError extends Error {
  constructor(
    readonly serviceName: string,
    cause: Error,
  ) {
    super(
      `Registre Consul indisponible pour « ${serviceName} » : ${cause.message}`,
    );
    this.name = 'RegistryUnavailableError';
  }
}

interface CacheEntry {
  instances: ServiceInstance[];
  fetchedAt: number;
}

/**
 * Résout un nom de service en instance saine (sondes Consul au vert), avec répartition
 * tournante. La liste est gardée en cache quelques secondes ; si Consul devient injoignable,
 * la dernière liste connue continue d'être utilisée.
 */
@Injectable()
export class ServiceResolver {
  private readonly logger = new Logger(ServiceResolver.name);
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inflight = new Map<string, Promise<ServiceInstance[]>>();
  private readonly cursor = new Map<string, number>();

  constructor(
    private readonly consul: ConsulClient,
    @Inject(CONSUL_OPTIONS) private readonly options: ConsulOptions,
    /** Horloge injectable pour les tests. */
    private readonly now: () => number = Date.now,
  ) {}

  /** Toutes les instances saines du service. */
  async instances(serviceName: string): Promise<ServiceInstance[]> {
    const cached = this.cache.get(serviceName);
    if (cached && this.now() - cached.fetchedAt < this.options.cacheTtlMs)
      return cached.instances;

    let pending = this.inflight.get(serviceName);
    if (!pending) {
      pending = this.fetch(serviceName).finally(() =>
        this.inflight.delete(serviceName),
      );
      this.inflight.set(serviceName, pending);
    }
    try {
      return await pending;
    } catch (error) {
      if (cached) {
        this.logger.warn(
          `${(error as Error).message} — liste en cache utilisée.`,
        );
        return cached.instances;
      }
      throw new RegistryUnavailableError(serviceName, error as Error);
    }
  }

  /** Une instance saine, choisie à tour de rôle. */
  async resolve(serviceName: string): Promise<ServiceInstance> {
    const list = await this.instances(serviceName);
    if (list.length === 0) throw new NoHealthyInstanceError(serviceName);
    const i = (this.cursor.get(serviceName) ?? 0) % list.length;
    this.cursor.set(serviceName, i + 1);
    return list[i];
  }

  /** Oublie la liste en cache (par exemple après un échec de connexion à une instance). */
  invalidate(serviceName: string): void {
    this.cache.delete(serviceName);
  }

  private async fetch(serviceName: string): Promise<ServiceInstance[]> {
    const entries = await this.consul.health(serviceName, true);
    const instances = entries
      .map((e) => {
        const address = e.Service.Address || e.Node.Address;
        return {
          id: e.Service.ID,
          address,
          port: e.Service.Port,
          url: `http://${address.includes(':') ? `[${address}]` : address}:${e.Service.Port}`,
          meta: e.Service.Meta ?? {},
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id));
    this.cache.set(serviceName, { instances, fetchedAt: this.now() });
    return instances;
  }
}
