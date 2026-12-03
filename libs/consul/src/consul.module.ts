import { type DynamicModule, Module } from '@nestjs/common';
import { ConsulClient } from './consul.client';
import {
  CONSUL_OPTIONS,
  type ConsulModuleOptions,
  type ConsulOptions,
  resolveConsulOptions,
} from './consul.options';
import { HealthController } from './health.controller';
import { ServiceRegistrar } from './service-registrar';
import { ServiceResolver } from './service-resolver';

/**
 * Intégration Consul commune à tous les microservices : enregistrement de l'instance,
 * sonde de vivacité et résolution des autres services.
 *
 * Dans main.ts, après `app.listen()` : `await app.get(ServiceRegistrar).start()`,
 * et `app.enableShutdownHooks()` pour que l'instance soit retirée à l'arrêt.
 */
@Module({})
export class ConsulModule {
  static forRoot(options: ConsulModuleOptions): DynamicModule {
    return {
      module: ConsulModule,
      global: true,
      controllers: options.healthController === false ? [] : [HealthController],
      providers: [
        // Lu à la création du module (et non à l'import) : l'environnement peut être fixé avant.
        {
          provide: CONSUL_OPTIONS,
          useFactory: () => resolveConsulOptions(options),
        },
        ConsulClient,
        ServiceRegistrar,
        {
          provide: ServiceResolver,
          useFactory: (client: ConsulClient, opts: ConsulOptions) =>
            new ServiceResolver(client, opts),
          inject: [ConsulClient, CONSUL_OPTIONS],
        },
      ],
      exports: [
        CONSUL_OPTIONS,
        ConsulClient,
        ServiceRegistrar,
        ServiceResolver,
      ],
    };
  }
}
