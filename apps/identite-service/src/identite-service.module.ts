import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConsulModule } from '@app/consul';
import { AppConfig, DatabaseConfig } from './config/app-config';
import { validateEnvironment } from './config/validate-environment';
import { HealthController } from './health/health.controller';
import { RedisModule } from './redis/redis.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnvironment,
    }),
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
          autoLoadEntities: true,
          synchronize: false,
        };
      },
    }),
    RedisModule,
    // /health/live et /health/ready sont fournis par HealthController (sonde PostgreSQL et Redis).
    ConsulModule.forRoot({
      serviceName: 'identite-service',
      defaultPort: 3001,
      tags: ['identite'],
      healthController: false,
    }),
  ],
  controllers: [HealthController],
})
export class IdentiteServiceModule {}
