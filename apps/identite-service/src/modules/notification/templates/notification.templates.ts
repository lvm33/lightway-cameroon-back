import type {
  LangueNotification,
  NotificationCode,
  NotificationInvitation,
  ObjetCode,
} from '../domain/notification.types';
import { mettreEnPageEmail } from './email.layout';

export interface MessageNotification {
  sujet: string;
  /** Texte brut : SMS, et version texte des e-mails. */
  texte: string;
  /** Version HTML des e-mails (gabarit commun). */
  html: string;
}

const CONTENU_CODE: Record<
  LangueNotification,
  Record<
    ObjetCode,
    { sujet: string; texte: string; titre: string; intro: string }
  >
> = {
  fr: {
    VERIFICATION: {
      sujet: 'Vérification de votre compte LightWay',
      texte: 'Votre code de vérification LightWay est : {code}.',
      titre: 'Vérifiez votre compte',
      intro: 'Saisissez ce code pour vérifier votre compte Lightway :',
    },
    REINITIALISATION: {
      sujet: 'Réinitialisation de votre mot de passe LightWay',
      texte: 'Votre code de réinitialisation LightWay est : {code}.',
      titre: 'Nouveau mot de passe',
      intro: 'Saisissez ce code pour choisir un nouveau mot de passe :',
    },
    SECOND_FACTEUR: {
      sujet: 'Code de sécurité LightWay',
      texte: 'Votre code de sécurité LightWay est : {code}.',
      titre: 'Connexion',
      intro: 'Saisissez ce code pour terminer votre connexion :',
    },
  },
  en: {
    VERIFICATION: {
      sujet: 'Verify your LightWay account',
      texte: 'Your LightWay verification code is: {code}.',
      titre: 'Verify your account',
      intro: 'Enter this code to verify your Lightway account:',
    },
    REINITIALISATION: {
      sujet: 'Reset your LightWay password',
      texte: 'Your LightWay password reset code is: {code}.',
      titre: 'New password',
      intro: 'Enter this code to choose a new password:',
    },
    SECOND_FACTEUR: {
      sujet: 'LightWay security code',
      texte: 'Your LightWay security code is: {code}.',
      titre: 'Sign in',
      intro: 'Enter this code to finish signing in:',
    },
  },
};

const VALIDITE_CODE = {
  fr: 'Il est valable pendant 10 minutes.',
  en: 'It is valid for 10 minutes.',
} as const;

const NOTE_CODE = {
  fr: 'Ce code est valable 10 minutes. Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail.',
  en: 'This code is valid for 10 minutes. If you did not make this request, you can safely ignore this email.',
} as const;

export function creerMessage(
  notification: NotificationCode,
): MessageNotification {
  const { langue, objet, code } = notification;
  const contenu = CONTENU_CODE[langue][objet];

  return {
    sujet: contenu.sujet,
    texte: `${contenu.texte.replace('{code}', code)} ${VALIDITE_CODE[langue]}`,
    html: mettreEnPageEmail({
      langue,
      titre: contenu.titre,
      paragraphes: [contenu.intro],
      encadre: { texte: code, type: 'code' },
      note: NOTE_CODE[langue],
    }),
  };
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
      html: mettreEnPageEmail({
        langue: 'en',
        titre: 'Activate your account',
        paragraphes: [
          `Hello ${invitation.prenom},`,
          `A Lightway Cameroon ${role} account has been created for you. Click the button below to choose your password.`,
        ],
        bouton: { libelle: 'Activate my account', lien: invitation.lien },
        avantEncadre: 'Or copy and paste this link into your browser:',
        encadre: { texte: invitation.lien, type: 'lien' },
        note: `This link is valid for ${invitation.validiteH} hours and can be used only once. If you were not expecting this message, you can safely ignore it.`,
      }),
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
    html: mettreEnPageEmail({
      langue: 'fr',
      titre: 'Activez votre compte',
      paragraphes: [
        `Bonjour ${invitation.prenom},`,
        `Un compte ${role} Lightway Cameroon vient d’être créé pour vous. Cliquez sur le bouton ci-dessous pour choisir votre mot de passe.`,
      ],
      bouton: { libelle: 'Activer mon compte', lien: invitation.lien },
      avantEncadre: 'Ou copiez ce lien dans votre navigateur :',
      encadre: { texte: invitation.lien, type: 'lien' },
      note: `Ce lien est valable ${invitation.validiteH} heures et ne sert qu’une fois. Si vous n’attendiez pas ce message, ignorez-le.`,
    }),
  };
}
