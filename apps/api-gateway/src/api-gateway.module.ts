import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
  RequestMethod,
} from '@nestjs/common';
import { ConsulModule } from '@app/consul';
import { GATEWAY_CONFIG, gatewayConfigFromEnv } from './gateway.config';
import { ProxyMiddleware } from './proxy.middleware';

@Module({
  imports: [
    ConsulModule.forRoot({
      serviceName: 'api-gateway',
      defaultPort: 3000,
      tags: ['passerelle'],
    }),
  ],
  providers: [
    { provide: GATEWAY_CONFIG, useFactory: () => gatewayConfigFromEnv() },
    ProxyMiddleware,
  ],
})
export class ApiGatewayModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(ProxyMiddleware)
      .forRoutes({ path: '{*chemin}', method: RequestMethod.ALL });
  }
}
