import { NestFactory } from '@nestjs/core';
import {
  CONSUL_OPTIONS,
  type ConsulOptions,
  ServiceRegistrar,
} from '@app/consul';
import { ApiGatewayModule } from './api-gateway.module';
import { setupGateway } from './gateway.setup';

async function bootstrap() {
  // Pas d'analyse des corps : la passerelle les transmet tels quels aux services.
  const app = await NestFactory.create(ApiGatewayModule, { bodyParser: false });
  setupGateway(app);
  const { port } = app.get<ConsulOptions>(CONSUL_OPTIONS);
  await app.listen(port);
  await app.get(ServiceRegistrar).start();
}
void bootstrap();
