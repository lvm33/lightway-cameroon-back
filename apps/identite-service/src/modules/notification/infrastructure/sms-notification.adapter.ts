import { Injectable } from '@nestjs/common';
import type { NotificationPort } from '../domain/notification.port';
import type { NotificationCode } from '../domain/notification.types';
import { creerMessage } from '../templates/notification.templates';

@Injectable()
export class SmsNotificationAdapter implements NotificationPort {
  async envoyerCode(notification: NotificationCode): Promise<void> {
    const url = process.env.SMS_API_URL;

    if (!url) {
      throw new Error('Configuration SMS_API_URL manquante.');
    }

    const message = creerMessage(notification);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (process.env.SMS_API_TOKEN) {
      headers.Authorization = `Bearer ${process.env.SMS_API_TOKEN}`;
    }

    const reponse = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: notification.destinataire,
        sender: process.env.SMS_SENDER ?? 'LightWay',
        message: message.texte,
      }),
    });

    if (!reponse.ok) {
      throw new Error(`Échec de l'envoi SMS : HTTP ${reponse.status}.`);
    }
  }
}
