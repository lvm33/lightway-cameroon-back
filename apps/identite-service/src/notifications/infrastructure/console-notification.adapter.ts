import { Injectable, Logger } from '@nestjs/common';
import type { NotificationPort } from '../domain/notification.port';
import type { NotificationCode } from '../domain/notification.types';

@Injectable()
export class ConsoleNotificationAdapter implements NotificationPort {
  private readonly logger = new Logger(ConsoleNotificationAdapter.name);

  async envoyerCode(notification: NotificationCode): Promise<void> {
    this.logger.log(
      [
        '========== NOTIFICATION DE DÉVELOPPEMENT ==========',
        `Canal : ${notification.canal}`,
        `Destinataire : ${notification.destinataire}`,
        `Objet : ${notification.objet}`,
        `Langue : ${notification.langue}`,
        `Code : ${notification.code}`,
        '===================================================',
      ].join('\n'),
    );
  }
}
