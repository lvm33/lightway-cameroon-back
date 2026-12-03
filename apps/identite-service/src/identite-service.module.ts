import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfig, DatabaseConfig } from './config/app-config';
import { validateEnvironment } from './config/validate-environment';
import { ProblemExceptionFilter } from './common/problem-exception.filter';
import {
  CompteLieEntity,
  JournalSecuriteEntity,
  RefreshTokenEntity,
  UtilisateurEntity,
} from './database/entities';
import { InitialIdentitySchema1796169233094 } from './database/migrations/1796169233094-initial-identity-schema';
import { HealthController } from './health/health.controller';
import { PersistenceModule } from './infrastructure/persistence/persistence.module';
import { RedisModule } from './redis/redis.module';
import { AccessTokenGuard } from './security/access-token.guard';
import { RetryAfterThrottlerGuard } from './security/retry-after-throttler.guard';
import { SecurityModule } from './security/security.module';
import { SecurityAttemptsGuard } from './security/security-attempts.guard';
import { SecurityAttemptsInterceptor } from './security/security-attempts.interceptor';
import { SessionModule } from './sessions/session.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
    ThrottlerModule.forRoot([
      {
        ttl: 60_000,
        limit: 100,
      },
    ]),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const database = config.getOrThrow<DatabaseConfig>('database');
        return {
          type: 'postgres' as const,
          host: database.host,
          port: database.port,
          username: database.username,
          password: database.password,
          database: database.name,
          entities: [
            UtilisateurEntity,
            CompteLieEntity,
            RefreshTokenEntity,
            JournalSecuriteEntity,
          ],
          migrations: [InitialIdentitySchema1796169233094],
          migrationsRun: true,
          synchronize: false,
        };
      },
    }),
    PersistenceModule,
    RedisModule,
    SecurityModule,
    SessionModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: ProblemExceptionFilter },
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: RetryAfterThrottlerGuard },
    { provide: APP_GUARD, useClass: SecurityAttemptsGuard },
    { provide: APP_INTERCEPTOR, useClass: SecurityAttemptsInterceptor },
  ],
})
export class IdentiteServiceModule {}
