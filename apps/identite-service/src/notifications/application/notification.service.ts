import { Inject, Injectable } from '@nestjs/common';
import type { NotificationPort } from '../domain/notification.port';
import type { NotificationCode } from '../domain/notification.types';
import {
  CONSOLE_NOTIFICATION,
  EMAIL_NOTIFICATION,
  SMS_NOTIFICATION,
} from '../notification.tokens';

@Injectable()
export class NotificationService implements NotificationPort {
  constructor(
    @Inject(CONSOLE_NOTIFICATION)
    private readonly consoleAdapter: NotificationPort,
    @Inject(EMAIL_NOTIFICATION)
    private readonly emailAdapter: NotificationPort,
    @Inject(SMS_NOTIFICATION)
    private readonly smsAdapter: NotificationPort,
  ) {}

  async envoyerCode(notification: NotificationCode): Promise<void> {
    if (process.env.NODE_ENV === 'development') {
      return this.consoleAdapter.envoyerCode(notification);
    }

    if (notification.canal === 'EMAIL') {
      return this.emailAdapter.envoyerCode(notification);
    }

    return this.smsAdapter.envoyerCode(notification);
  }
}
