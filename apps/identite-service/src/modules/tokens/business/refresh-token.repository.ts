import type { RefreshToken } from '../data-access/refresh-token.entity';

export const REFRESH_TOKEN_REPOSITORY = Symbol('REFRESH_TOKEN_REPOSITORY');

export interface NouveauRefreshToken {
  hash: string;
  utilisateurId: string;
  familleId: string;
  appareil: string;
  expireLe: Date;
}

export interface RefreshTokenRepository {
  creer(donnees: NouveauRefreshToken): Promise<RefreshToken>;
  trouverParHash(hash: string): Promise<RefreshToken | null>;
  /**
   * Marque le jeton comme utilisé s'il est encore valide (non utilisé, non révoqué, non
   * expiré), en une seule instruction : deux renouvellements simultanés ne peuvent pas
   * consommer le même jeton. Retourne null si le jeton n'a pas pu être consommé.
   */
  consommer(hash: string, maintenant: Date): Promise<RefreshToken | null>;
  revoquerFamille(familleId: string, maintenant: Date): Promise<void>;
  revoquerTous(utilisateurId: string, maintenant: Date): Promise<void>;
  /** Supprime les jetons expirés avant la date donnée ; retourne leur nombre. */
  supprimerExpires(avant: Date): Promise<number>;
}
