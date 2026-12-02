import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import type { NotificationPort } from '../domain/notification.port';
import type { NotificationCode } from '../domain/notification.types';
import { creerMessage } from '../templates/notification.templates';

@Injectable()
export class EmailNotificationAdapter implements NotificationPort {
  async envoyerCode(notification: NotificationCode): Promise<void> {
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

    const message = creerMessage(notification);

    await transporteur.sendMail({
      from: process.env.SMTP_FROM ?? user,
      to: notification.destinataire,
      subject: message.sujet,
      text: message.texte,
    });
  }
}
