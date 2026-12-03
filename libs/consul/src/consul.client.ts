import { Inject, Injectable } from '@nestjs/common';
import { CONSUL_OPTIONS, type ConsulOptions } from './consul.options';

/** État d'une sonde Consul. */
export type CheckStatus = 'passing' | 'warning' | 'critical';

export interface ConsulServiceEntry {
  Node: { Node: string; Address: string };
  Service: {
    ID: string;
    Service: string;
    Address: string;
    Port: number;
    Tags: string[] | null;
    Meta: Record<string, string> | null;
  };
  Checks: {
    CheckID: string;
    Name: string;
    Status: CheckStatus;
    Output: string;
    ServiceID: string;
  }[];
}

export interface ServiceRegistration {
  ID: string;
  Name: string;
  Address: string;
  Port: number;
  Tags: string[];
  Meta: Record<string, string>;
  Check: {
    HTTP: string;
    Method: 'GET';
    Interval: string;
    Timeout: string;
    DeregisterCriticalServiceAfter: string;
    Status: CheckStatus;
  };
}

/** Échec d'un appel à l'agent Consul (réseau, délai dépassé ou réponse non 2xx). */
export class ConsulError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ConsulError';
  }
}

/** Client minimal de l'API HTTP de l'agent Consul (v1). */
@Injectable()
export class ConsulClient {
  constructor(
    @Inject(CONSUL_OPTIONS) private readonly options: ConsulOptions,
  ) {}

  register(registration: ServiceRegistration): Promise<void> {
    return this.call('PUT', '/v1/agent/service/register', registration).then(
      () => undefined,
    );
  }

  deregister(serviceId: string): Promise<void> {
    return this.call(
      'PUT',
      `/v1/agent/service/deregister/${encodeURIComponent(serviceId)}`,
    ).then(() => undefined);
  }

  /** Instances d'un service avec leurs sondes ; `passingOnly` ne garde que les instances saines. */
  async health(
    serviceName: string,
    passingOnly: boolean,
  ): Promise<ConsulServiceEntry[]> {
    const query = passingOnly ? '?passing=true' : '';
    const body = await this.call(
      'GET',
      `/v1/health/service/${encodeURIComponent(serviceName)}${query}`,
    );
    return (body as ConsulServiceEntry[]) ?? [];
  }

  /** Noms des services du catalogue et leurs étiquettes. */
  async services(): Promise<Record<string, string[]>> {
    return (
      ((await this.call('GET', '/v1/catalog/services')) as Record<
        string,
        string[]
      >) ?? {}
    );
  }

  /** Adresse du leader Raft (chaîne vide s'il n'y en a pas). */
  async leader(): Promise<string> {
    return ((await this.call('GET', '/v1/status/leader')) as string) ?? '';
  }

  private async call(
    method: 'GET' | 'PUT',
    path: string,
    body?: unknown,
  ): Promise<unknown> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.options.token) headers['x-consul-token'] = this.options.token;

    let response: Response;
    try {
      const init: RequestInit = {
        method,
        headers,
        signal: AbortSignal.timeout(this.options.requestTimeoutMs),
      };
      if (body !== undefined) init.body = JSON.stringify(body);
      response = await fetch(this.options.consulUrl + path, init);
    } catch (error) {
      throw new ConsulError(
        `Consul injoignable (${method} ${path}) : ${(error as Error).message}`,
      );
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new ConsulError(
        `Consul a répondu ${response.status} (${method} ${path}) ${text}`.trim(),
        response.status,
      );
    }
    const text = await response.text();
    return text ? JSON.parse(text) : undefined;
  }
}
