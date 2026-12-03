import {
  BeforeApplicationShutdown,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConsulClient, type ServiceRegistration } from './consul.client';
import { CONSUL_OPTIONS, type ConsulOptions } from './consul.options';

/**
 * Enregistre l'instance dans Consul une fois le serveur HTTP à l'écoute, avec une sonde de
 * vivacité HTTP, puis la retire à l'arrêt. Si Consul n'est pas joignable au démarrage,
 * l'enregistrement est retenté en arrière-plan sans empêcher le service de démarrer.
 */
@Injectable()
export class ServiceRegistrar implements BeforeApplicationShutdown {
  private readonly logger = new Logger(ServiceRegistrar.name);
  private retryTimer?: NodeJS.Timeout;
  private registered = false;
  private stopped = false;

  constructor(
    private readonly consul: ConsulClient,
    @Inject(CONSUL_OPTIONS) private readonly options: ConsulOptions,
  ) {}

  /** Description envoyée à Consul. */
  registration(): ServiceRegistration {
    const o = this.options;
    return {
      ID: o.serviceId,
      Name: o.serviceName,
      Address: o.serviceAddress,
      Port: o.port,
      Tags: o.tags,
      Meta: o.meta,
      Check: {
        HTTP: `http://${o.checkAddress}:${o.port}${o.healthPath}`,
        Method: 'GET',
        Interval: o.checkInterval,
        Timeout: '5s',
        DeregisterCriticalServiceAfter: o.deregisterAfter,
        // Appelé après app.listen() : l'instance répond déjà, inutile d'attendre la première sonde.
        Status: 'passing',
      },
    };
  }

  /** À appeler après `app.listen()`. Ne lève jamais : les échecs sont retentés. */
  async start(maxDelayMs = 30_000): Promise<void> {
    this.stopped = false;
    await this.attempt(1, maxDelayMs);
  }

  get isRegistered(): boolean {
    return this.registered;
  }

  private async attempt(n: number, maxDelayMs: number): Promise<void> {
    if (this.stopped) return;
    try {
      await this.consul.register(this.registration());
      this.registered = true;
      this.logger.log(
        `Instance ${this.options.serviceId} enregistrée dans Consul (${this.options.serviceAddress}:${this.options.port}).`,
      );
    } catch (error) {
      const delay = Math.min(1000 * 2 ** (n - 1), maxDelayMs);
      this.logger.warn(
        `Enregistrement Consul impossible (essai ${n}), nouvel essai dans ${delay} ms : ${(error as Error).message}`,
      );
      this.retryTimer = setTimeout(
        () => void this.attempt(n + 1, maxDelayMs),
        delay,
      );
      this.retryTimer.unref();
    }
  }

  async beforeApplicationShutdown(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    if (!this.registered) return;
    try {
      await this.consul.deregister(this.options.serviceId);
      this.registered = false;
      this.logger.log(`Instance ${this.options.serviceId} retirée de Consul.`);
    } catch (error) {
      // Consul la retirera de lui-même après deregisterAfter, la sonde étant en échec.
      this.logger.warn(
        `Retrait Consul impossible : ${(error as Error).message}`,
      );
    }
  }
}
