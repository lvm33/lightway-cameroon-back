import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../core/config/app-config';
import { NotificationService } from './application/notification.service';
import { ConsoleNotificationAdapter } from './infrastructure/console-notification.adapter';
import { EmailNotificationAdapter } from './infrastructure/email-notification.adapter';
import { SmsNotificationAdapter } from './infrastructure/sms-notification.adapter';
import {
  NOTIFICATION_PORT,
  CONSOLE_NOTIFICATION,
  EMAIL_NOTIFICATION,
  MODE_NOTIFICATION,
  SMS_NOTIFICATION,
} from './notification.tokens';

@Module({
  providers: [
    ConsoleNotificationAdapter,
    EmailNotificationAdapter,
    SmsNotificationAdapter,
    {
      provide: CONSOLE_NOTIFICATION,
      useExisting: ConsoleNotificationAdapter,
    },
    {
      provide: EMAIL_NOTIFICATION,
      useExisting: EmailNotificationAdapter,
    },
    {
      provide: SMS_NOTIFICATION,
      useExisting: SmsNotificationAdapter,
    },
    {
      provide: MODE_NOTIFICATION,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) =>
        config.getOrThrow<AppConfig['notification']>('notification'),
    },
    NotificationService,
    {
      provide: NOTIFICATION_PORT,
      useExisting: NotificationService,
    },
  ],
  exports: [NOTIFICATION_PORT, NotificationService],
})
export class NotificationModule {}
