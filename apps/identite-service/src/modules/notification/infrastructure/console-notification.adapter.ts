import { Injectable, Logger } from '@nestjs/common';
import type { NotificationPort } from '../domain/notification.port';
import type {
  NotificationCode,
  NotificationInvitation,
} from '../domain/notification.types';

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

  async envoyerInvitation(invitation: NotificationInvitation): Promise<void> {
    this.logger.log(
      [
        '========== INVITATION DE DÉVELOPPEMENT ==========',
        `Destinataire : ${invitation.destinataire}`,
        `Rôle : ${invitation.role}`,
        `Lien d'activation (${invitation.validiteH} h) : ${invitation.lien}`,
        '=================================================',
      ].join('\n'),
    );
  }
}
