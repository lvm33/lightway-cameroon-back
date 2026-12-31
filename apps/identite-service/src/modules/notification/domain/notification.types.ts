export type CanalNotification = 'EMAIL' | 'SMS';

export type LangueNotification = 'fr' | 'en';

export type ObjetCode = 'VERIFICATION' | 'REINITIALISATION' | 'SECOND_FACTEUR';

export interface NotificationCode {
  destinataire: string;
  canal: CanalNotification;
  code: string;
  objet: ObjetCode;
  langue: LangueNotification;
}

/** Invitation d'un administrateur : lien d'activation à durée limitée, toujours par e-mail. */
export interface NotificationInvitation {
  destinataire: string;
  prenom: string;
  role: 'ADMINISTRATEUR' | 'SUPER_ADMINISTRATEUR';
  lien: string;
  /** Validité du lien, en heures. */
  validiteH: number;
  langue: LangueNotification;
}
