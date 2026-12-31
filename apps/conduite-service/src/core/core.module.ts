import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './config/validate-environment';
import { HealthController } from './health/health.controller';
import { RedisModule } from './redis/redis.module';

/** Configuration, Redis et sondes de santé. */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }),
    RedisModule,
  ],
  controllers: [HealthController],
})
export class CoreModule {}
