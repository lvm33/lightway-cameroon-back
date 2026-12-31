import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import RedisMock from 'ioredis-mock';
import { DataSource } from 'typeorm';
import { EventPublisher } from '../../src/core/events/event-publisher';
import { HealthController } from '../../src/core/health/health.controller';
import { REDIS_CLIENT, RedisService } from '../../src/core/redis/redis.service';

/**
 * Remplace CoreModule dans les tests e2e : configuration fixe, Redis simulé, et une source de
 * données factice (les dépôts TypeORM sont remplacés par des doublures en mémoire).
 */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ignoreEnvFile: true,
      load: [
        () => ({
          nodeEnv: 'test',
          port: 3001,
          jwt: { issuer: 'lightway-identite', audience: 'lightway-api' },
          googleClientIds: ['client-test.apps.googleusercontent.com'],
          webOrigins: ['https://admin.lightway.test'],
          webAdminUrl: 'https://admin.lightway.test',
          notification: 'console',
        }),
      ],
    }),
  ],
  controllers: [HealthController],
  providers: [
    { provide: REDIS_CLIENT, useFactory: () => new RedisMock() },
    RedisService,
    EventPublisher,
    {
      provide: DataSource,
      useValue: {
        options: { type: 'postgres' },
        entityMetadatas: [],
        getRepository: () => ({}),
        query: () => Promise.resolve([{ '?column?': 1 }]),
      },
    },
  ],
  exports: [REDIS_CLIENT, RedisService, EventPublisher, DataSource],
})
export class CoreTestModule {}
