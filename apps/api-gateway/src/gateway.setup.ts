import type { INestApplication } from '@nestjs/common';
import helmet from 'helmet';
import { GATEWAY_CONFIG, type GatewayConfig } from './gateway.config';
import { ProblemFilter } from './problem.filter';

/**
 * Réglages HTTP de la passerelle, communs à main.ts et aux tests.
 * L'application doit être créée avec `bodyParser: false` : les corps sont transmis en flux.
 */
export function setupGateway(app: INestApplication): void {
  const config = app.get<GatewayConfig>(GATEWAY_CONFIG);
  app.use(helmet());
  if (config.corsOrigins.length > 0) {
    app.enableCors({
      origin: config.corsOrigins,
      // Le jeton de rafraîchissement du client web voyage dans un cookie HttpOnly.
      credentials: true,
      exposedHeaders: ['x-request-id', 'retry-after'],
      maxAge: 600,
    });
  }
  app.useGlobalFilters(new ProblemFilter());
  app.enableShutdownHooks();
}
