import { Module } from '@nestjs/common';
import { RedisService } from '../../core/redis/redis.service';
import type { NotificationPort } from '../notification/domain/notification.port';
import { NotificationModule } from '../notification/notification.module';
import { NOTIFICATION_PORT } from '../notification/notification.tokens';
import { CodeService } from './business/code.service';

/** Codes à usage unique (création, envoi, vérification). */
@Module({
  imports: [NotificationModule],
  providers: [
    {
      provide: CodeService,
      inject: [RedisService, NOTIFICATION_PORT],
      useFactory: (redis: RedisService, notifications: NotificationPort) =>
        new CodeService(redis, notifications),
    },
  ],
  exports: [CodeService],
})
export class VerificationModule {}
