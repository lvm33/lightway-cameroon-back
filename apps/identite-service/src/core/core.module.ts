import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import type { AppConfig, DatabaseConfig } from './config/app-config';
import { validateEnvironment } from './config/validate-environment';
import { optionsBaseDeDonnees } from './database/database.options';
import { EventPublisher } from './events/event-publisher';
import { HealthController } from './health/health.controller';
import { RedisModule } from './redis/redis.module';

/** Configuration, PostgreSQL (migrations au démarrage), Redis, événements, sondes de santé. */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => {
        const database = config.getOrThrow<DatabaseConfig>('database');
        return optionsBaseDeDonnees(database, database.migrationsRun);
      },
    }),
    RedisModule,
  ],
  controllers: [HealthController],
  providers: [EventPublisher],
  exports: [EventPublisher],
})
export class CoreModule {}
