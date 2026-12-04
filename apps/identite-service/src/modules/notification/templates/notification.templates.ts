import type {
  NotificationCode,
  NotificationInvitation,
} from '../domain/notification.types';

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

const LIBELLES_ROLE = {
  fr: {
    ADMINISTRATEUR: 'administrateur',
    SUPER_ADMINISTRATEUR: 'super-administrateur',
  },
  en: {
    ADMINISTRATEUR: 'administrator',
    SUPER_ADMINISTRATEUR: 'super administrator',
  },
} as const;

export function creerMessageInvitation(
  invitation: NotificationInvitation,
): MessageNotification {
  const role = LIBELLES_ROLE[invitation.langue][invitation.role];
  if (invitation.langue === 'en')
    return {
      sujet: 'Activate your LightWay administration account',
      texte: [
        `Hello ${invitation.prenom},`,
        '',
        `A LightWay Cameroon ${role} account has been created for you.`,
        'Open the link below to choose your password and activate it:',
        invitation.lien,
        '',
        `This link is valid for ${invitation.validiteH} hours and can be used only once.`,
        'If you were not expecting this message, ignore it.',
      ].join('\n'),
    };
  return {
    sujet: 'Activez votre compte d’administration LightWay',
    texte: [
      `Bonjour ${invitation.prenom},`,
      '',
      `Un compte ${role} LightWay Cameroon vient d’être créé pour vous.`,
      'Ouvrez le lien ci-dessous pour choisir votre mot de passe et l’activer :',
      invitation.lien,
      '',
      `Ce lien est valable ${invitation.validiteH} heures et ne sert qu’une fois.`,
      'Si vous n’attendiez pas ce message, ignorez-le.',
    ].join('\n'),
  };
}
