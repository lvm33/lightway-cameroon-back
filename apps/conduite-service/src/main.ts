import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import {
  CONSUL_OPTIONS,
  type ConsulOptions,
  ServiceRegistrar,
} from '@app/consul';
import { ConduiteServiceModule } from './conduite-service.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(
    ConduiteServiceModule,
  );
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));
  app.use(helmet());
  app.enableShutdownHooks();
  const { port } = app.get<ConsulOptions>(CONSUL_OPTIONS);
  await app.listen(port);
  await app.get(ServiceRegistrar).start();
}
void bootstrap();
