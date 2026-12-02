import type { NotificationCode } from '../domain/notification.types';

export interface MessageNotification {
  sujet: string;
  texte: string;
}

export function creerMessage(
  notification: NotificationCode,
): MessageNotification {
  const messages = {
    fr: {
      VERIFICATION: {
        sujet: 'Vérification de votre compte LightWay',
        texte: `Votre code de vérification LightWay est : ${notification.code}. Il est valable pendant 10 minutes.`,
      },
      REINITIALISATION: {
        sujet: 'Réinitialisation de votre mot de passe LightWay',
        texte: `Votre code de réinitialisation LightWay est : ${notification.code}. Il est valable pendant 10 minutes.`,
      },
      SECOND_FACTEUR: {
        sujet: 'Code de sécurité LightWay',
        texte: `Votre code de sécurité LightWay est : ${notification.code}. Il est valable pendant 10 minutes.`,
      },
    },
    en: {
      VERIFICATION: {
        sujet: 'Verify your LightWay account',
        texte: `Your LightWay verification code is: ${notification.code}. It is valid for 10 minutes.`,
      },
      REINITIALISATION: {
        sujet: 'Reset your LightWay password',
        texte: `Your LightWay password reset code is: ${notification.code}. It is valid for 10 minutes.`,
      },
      SECOND_FACTEUR: {
        sujet: 'LightWay security code',
        texte: `Your LightWay security code is: ${notification.code}. It is valid for 10 minutes.`,
      },
    },
  };

  return messages[notification.langue][notification.objet];
}
