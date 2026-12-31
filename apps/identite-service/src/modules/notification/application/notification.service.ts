import { Inject, Injectable } from '@nestjs/common';
import type { AppConfig } from '../../../core/config/app-config';
import type { NotificationPort } from '../domain/notification.port';
import type {
  NotificationCode,
  NotificationInvitation,
} from '../domain/notification.types';
import {
  CONSOLE_NOTIFICATION,
  EMAIL_NOTIFICATION,
  MODE_NOTIFICATION,
  SMS_NOTIFICATION,
} from '../notification.tokens';

/**
 * Choisit l'adaptateur d'envoi : la console si NOTIFICATION_ADAPTER=console (refusé en
 * production), sinon l'e-mail ou le SMS selon le canal.
 */
@Injectable()
export class NotificationService implements NotificationPort {
  constructor(
    @Inject(CONSOLE_NOTIFICATION)
    private readonly consoleAdapter: NotificationPort,
    @Inject(EMAIL_NOTIFICATION)
    private readonly emailAdapter: NotificationPort,
    @Inject(SMS_NOTIFICATION)
    private readonly smsAdapter: NotificationPort,
    @Inject(MODE_NOTIFICATION)
    private readonly mode: AppConfig['notification'],
  ) {}

  async envoyerCode(notification: NotificationCode): Promise<void> {
    if (this.mode === 'console') {
      return this.consoleAdapter.envoyerCode(notification);
    }

    if (notification.canal === 'EMAIL') {
      return this.emailAdapter.envoyerCode(notification);
    }

    return this.smsAdapter.envoyerCode(notification);
  }

  async envoyerInvitation(invitation: NotificationInvitation): Promise<void> {
    if (this.mode === 'console')
      return this.consoleAdapter.envoyerInvitation(invitation);
    return this.emailAdapter.envoyerInvitation(invitation);
  }
}
