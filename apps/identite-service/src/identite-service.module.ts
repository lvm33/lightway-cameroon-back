import {
  type MiddlewareConsumer,
  Module,
  type NestModule,
} from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConsulModule } from '@app/consul';
import { CoreModule } from './core/core.module';
import { AuthModule } from './modules/auth/auth.module';
import { JwtAuthGuard } from './modules/security/rbac/jwt-auth.guard';
import { RolesGuard } from './modules/security/rbac/roles.guard';
import { RedisThrottlerStorage } from './modules/security/rate-limit/redis-throttler.storage';
import { SecurityModule } from './modules/security/security.module';
import { TokensModule } from './modules/tokens/tokens.module';
import { ProblemDetailsFilter } from './shared/http/problem-details.filter';
import { traceIdMiddleware } from './shared/http/trace-id.middleware';
import { creerValidationPipe } from './shared/http/validation';

/** Requêtes par minute et par adresse IP, toutes routes confondues (hors sondes de santé). */
export const LIMITE_GLOBALE = { ttl: 60_000, limit: 120 };

@Module({
  imports: [
    CoreModule,
    ThrottlerModule.forRootAsync({
      imports: [SecurityModule],
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        throttlers: [{ name: 'default', ...LIMITE_GLOBALE }],
        storage,
      }),
    }),
    SecurityModule,
    TokensModule,
    AuthModule,
    // /health/live et /health/ready sont fournis par HealthController (sonde PostgreSQL et Redis).
    ConsulModule.forRoot({
      serviceName: 'identite-service',
      defaultPort: 3001,
      tags: ['identite'],
      healthController: false,
    }),
  ],
  providers: [
    // Ordre d'exécution : limitation de débit, authentification, rôles.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: ProblemDetailsFilter },
    { provide: APP_PIPE, useFactory: creerValidationPipe },
  ],
})
export class IdentiteServiceModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(traceIdMiddleware).forRoutes('*path');
  }
}
