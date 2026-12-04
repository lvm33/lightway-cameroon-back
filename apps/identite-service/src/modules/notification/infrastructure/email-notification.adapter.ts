import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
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
    const host = process.env.SMTP_HOST;
    const user = process.env.SMTP_USER;
    const password = process.env.SMTP_PASSWORD;

    if (!host || !user || !password) {
      throw new Error('Configuration SMTP incomplète.');
    }

    const port = Number(process.env.SMTP_PORT ?? 587);
    const transporteur = createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass: password },
    });

    await transporteur.sendMail({
      from: process.env.SMTP_FROM ?? user,
      to: destinataire,
      subject: message.sujet,
      text: message.texte,
    });
  }
}
