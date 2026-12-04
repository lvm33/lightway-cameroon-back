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
  // Chargés à la demande : le service et la commande déclarent chacun leur source de données.
  const { IdentiteServiceModule } = await import('./identite-service.module');
  const app = await NestFactory.create<NestExpressApplication>(
    IdentiteServiceModule,
  );
  // Derrière la passerelle : l'adresse du client est lue dans X-Forwarded-For
  // (limitation des tentatives par adresse IP).
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));
  app.use(helmet());
  app.enableShutdownHooks();
  const { port } = app.get<ConsulOptions>(CONSUL_OPTIONS);
  await app.listen(port);
  await app.get(ServiceRegistrar).start();
}
// `main creer-super-admin …` exécute la commande d'exploitation au lieu de démarrer le service.
if (process.argv[2] === COMMANDE_SUPER_ADMIN)
  void import('./cli/creer-super-administrateur')
    .then(({ creerSuperAdministrateur }) =>
      creerSuperAdministrateur(process.argv.slice(3)),
    )
    .then((code) => {
      process.exitCode = code;
    });
else void bootstrap();
