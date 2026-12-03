import { NestFactory } from '@nestjs/core';
import {
  CONSUL_OPTIONS,
  type ConsulOptions,
  ServiceRegistrar,
} from '@app/consul';
import { DiscoveryModule } from './discovery.module';

async function bootstrap() {
  const app = await NestFactory.create(DiscoveryModule);
  app.enableShutdownHooks();
  const { port } = app.get<ConsulOptions>(CONSUL_OPTIONS);
  await app.listen(port);
  await app.get(ServiceRegistrar).start();
}
void bootstrap();
