import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import type { AppConfig, SmtpConfig } from '../../../core/config/app-config';
import type { NotificationPort } from '../domain/notification.port';
import type {
  NotificationCode,
  NotificationInvitation,
} from '../domain/notification.types';
import {
  creerMessage,
  creerMessageInvitation,
  type MessageNotification,
} from '../templates/notification.templates';

@Injectable()
export class EmailNotificationAdapter implements NotificationPort {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  async envoyerCode(notification: NotificationCode): Promise<void> {
    await this.envoyer(notification.destinataire, creerMessage(notification));
  }

  async envoyerInvitation(invitation: NotificationInvitation): Promise<void> {
    await this.envoyer(
      invitation.destinataire,
      creerMessageInvitation(invitation),
    );
  }

  private async envoyer(
    destinataire: string,
    message: MessageNotification,
  ): Promise<void> {
    const { host, port, user, password, from } =
      this.config.getOrThrow<SmtpConfig>('smtp');

    if (!host || !user || !password) {
      throw new Error('Configuration SMTP incomplète.');
    }

    const transporteur = createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass: password },
    });

    await transporteur.sendMail({
      from: from ?? user,
      to: destinataire,
      subject: message.sujet,
      text: message.texte,
    });
  }
}
