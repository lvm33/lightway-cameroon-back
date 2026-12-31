import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConsulModule } from '@app/consul';
import { CoreModule } from './core/core.module';
import { ItinerairesModule } from './modules/itineraires/itineraires.module';
import { ProblemDetailsFilter } from './shared/http/problem-details.filter';
import { traceIdMiddleware } from './shared/http/trace-id.middleware';
import { creerValidationPipe } from './shared/http/validation';

/** Requêtes par minute et par adresse IP, par instance du service. */
const LIMITE_GLOBALE = { ttl: 60_000, limit: 60 };

@Module({
  imports: [
    CoreModule,
    ThrottlerModule.forRoot([LIMITE_GLOBALE]),
    ItinerairesModule,
    ConsulModule.forRoot({
      serviceName: 'conduite-service',
      defaultPort: 3003,
      tags: ['conduite'],
      healthController: false,
    }),
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_PIPE, useFactory: creerValidationPipe },
  ],
})
export class ConduiteServiceModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(traceIdMiddleware).forRoutes('*path');
  }
}
