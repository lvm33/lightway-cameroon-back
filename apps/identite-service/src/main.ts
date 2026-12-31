import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import {
  CONSUL_OPTIONS,
  type ConsulOptions,
  ServiceRegistrar,
} from '@app/consul';

/** Nom de la commande d'exploitation (voir cli/creer-super-administrateur.ts). */
const COMMANDE_SUPER_ADMIN = 'creer-super-admin';

async function bootstrap() {
  const { IdentiteServiceModule } =
    require('./identite-service.module') as typeof import('./identite-service.module');
  const app = await NestFactory.create<NestExpressApplication>(
    IdentiteServiceModule,
  );
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));
  app.use(helmet());
  app.enableShutdownHooks();
  const { port } = app.get<ConsulOptions>(CONSUL_OPTIONS);
  await app.listen(port);
  await app.get(ServiceRegistrar).start();
}
// `main creer-super-admin …` exécute la commande d'exploitation au lieu de démarrer le service.
if (process.argv[2] === COMMANDE_SUPER_ADMIN) {
  const { creerSuperAdministrateur } =
    require('./cli/creer-super-administrateur') as typeof import('./cli/creer-super-administrateur');
  void creerSuperAdministrateur(process.argv.slice(3)).then((code) => {
    process.exitCode = code;
  });
} else void bootstrap();
