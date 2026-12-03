import type { ObjetCode } from '../../notifications/domain/notification.types';

export type ResultatVerificationCode =
  'VERIFIE' | 'INVALIDE' | 'EXPIRE' | 'TROP_DE_TENTATIVES';

export type ResultatReservationCode =
  | {
      resultat: 'VERIFIE';
      operationId: string;
    }
  | {
      resultat: 'INVALIDE' | 'EXPIRE' | 'TROP_DE_TENTATIVES' | 'OCCUPE';
    };

export interface CodeStorePort {
  enregistrer(
    cle: string,
    empreinte: string,
    operationId: string,
  ): Promise<void>;
  verifier(cle: string, empreinte: string): Promise<ResultatVerificationCode>;
  reserver(
    cle: string,
    empreinte: string,
    reservationId: string,
  ): Promise<ResultatReservationCode>;
  finaliserReservation(
    cle: string,
    operationId: string,
    reservationId: string,
  ): Promise<boolean>;
  libererReservation(cle: string, reservationId: string): Promise<boolean>;
}

export type { ObjetCode };
