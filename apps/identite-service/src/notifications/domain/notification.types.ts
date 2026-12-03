export type CanalNotification = 'EMAIL' | 'SMS';

export type LangueNotification = 'fr' | 'en';

export type ObjetCode =
  | 'VERIFICATION'
  | 'REINITIALISATION'
  | 'SECOND_FACTEUR';

export interface NotificationCode {
  destinataire: string;
  canal: CanalNotification;
  code: string;
  objet: ObjetCode;
  langue: LangueNotification;
}
