import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig, SmsConfig } from '../../../core/config/app-config';
import type { NotificationPort } from '../domain/notification.port';
import type {
  NotificationCode,
  NotificationInvitation,
} from '../domain/notification.types';
import { creerMessage } from '../templates/notification.templates';

@Injectable()
export class SmsNotificationAdapter implements NotificationPort {
  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  async envoyerCode(notification: NotificationCode): Promise<void> {
    const {
      apiUrl: url,
      apiToken,
      sender,
    } = this.config.getOrThrow<SmsConfig>('sms');

    if (!url) {
      throw new Error('Configuration SMS_API_URL manquante.');
    }

    const message = creerMessage(notification);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (apiToken) {
      headers.Authorization = `Bearer ${apiToken}`;
    }

    const reponse = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: notification.destinataire,
        sender,
        message: message.texte,
      }),
    });

    if (!reponse.ok) {
      throw new Error(`Échec de l'envoi SMS : HTTP ${reponse.status}.`);
    }
  }

  /** Les invitations partent uniquement par e-mail : les administrateurs ont tous une adresse. */
  envoyerInvitation(_invitation: NotificationInvitation): Promise<void> {
    return Promise.reject(
      new Error("Les invitations ne s'envoient pas par SMS."),
    );
  }
}
