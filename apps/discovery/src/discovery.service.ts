import {
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  type CheckStatus,
  ConsulClient,
  ConsulError,
  type ConsulServiceEntry,
} from '@app/consul';

export interface InstanceView {
  id: string;
  address: string;
  port: number;
  status: CheckStatus;
  meta: Record<string, string>;
  checks: { name: string; status: CheckStatus; output: string }[];
}

export interface ServiceSummary {
  name: string;
  tags: string[];
  status: CheckStatus;
  instances: { total: number; passing: number };
}

const SEVERITY: Record<CheckStatus, number> = {
  passing: 0,
  warning: 1,
  critical: 2,
};

/** État le plus dégradé d'une liste (une instance sans sonde est considérée saine). */
export function worst(statuses: CheckStatus[]): CheckStatus {
  return statuses.reduce<CheckStatus>(
    (acc, s) => (SEVERITY[s] > SEVERITY[acc] ? s : acc),
    'passing',
  );
}

/**
 * Vue en lecture du registre Consul pour la supervision (BF-ADM-13) : services enregistrés,
 * instances et état de leurs sondes. Les services se résolvent entre eux directement auprès
 * de Consul (bibliothèque @app/consul) ; ce service ne se trouve pas sur ce chemin critique.
 */
@Injectable()
export class DiscoveryService {
  constructor(private readonly consul: ConsulClient) {}

  async services(): Promise<ServiceSummary[]> {
    const catalog = await this.guard(() => this.consul.services());
    const names = Object.keys(catalog).sort();
    return Promise.all(
      names.map(async (name) => {
        const instances = (
          await this.guard(() => this.consul.health(name, false))
        ).map(toView);
        const passing = instances.filter((i) => i.status === 'passing').length;
        const status: CheckStatus =
          instances.length === 0 || passing === 0
            ? 'critical'
            : passing === instances.length
              ? 'passing'
              : 'warning';
        return {
          name,
          tags: catalog[name] ?? [],
          status,
          instances: { total: instances.length, passing },
        };
      }),
    );
  }

  async service(
    name: string,
  ): Promise<{ name: string; status: CheckStatus; instances: InstanceView[] }> {
    const instances = (
      await this.guard(() => this.consul.health(name, false))
    ).map(toView);
    if (instances.length === 0)
      throw new NotFoundException(`Service « ${name} » inconnu du registre.`);
    const passing = instances.filter((i) => i.status === 'passing').length;
    const status: CheckStatus =
      passing === 0
        ? 'critical'
        : passing === instances.length
          ? 'passing'
          : 'warning';
    return { name, status, instances };
  }

  async registryStatus(): Promise<{
    consul: { reachable: boolean; leader: string | null };
  }> {
    try {
      const leader = await this.consul.leader();
      return { consul: { reachable: true, leader: leader || null } };
    } catch {
      return { consul: { reachable: false, leader: null } };
    }
  }

  private async guard<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof ConsulError)
        throw new ServiceUnavailableException('Registre Consul indisponible.');
      throw error;
    }
  }
}

function toView(entry: ConsulServiceEntry): InstanceView {
  const checks = (entry.Checks ?? []).map((c) => ({
    name: c.Name,
    status: c.Status,
    output: c.Output,
  }));
  return {
    id: entry.Service.ID,
    address: entry.Service.Address || entry.Node.Address,
    port: entry.Service.Port,
    status: worst(checks.map((c) => c.status)),
    meta: entry.Service.Meta ?? {},
    checks,
  };
}
