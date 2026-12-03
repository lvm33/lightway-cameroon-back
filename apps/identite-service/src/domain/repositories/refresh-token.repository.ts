import { RefreshToken } from '../models/refresh-token';

export type RotationRefreshToken =
  | { status: 'rotated'; refreshToken: RefreshToken }
  | { status: 'not-found' | 'expired' | 'revoked' | 'reused' };

export interface RefreshTokenRepository {
  trouverParHash(hash: string): Promise<RefreshToken | null>;
  enregistrer(refreshToken: RefreshToken): Promise<void>;
  rotater(
    hash: string,
    maintenant: Date,
    creerSuivant: (courant: RefreshToken) => RefreshToken,
  ): Promise<RotationRefreshToken>;
  revoquerFamille(familleId: string): Promise<void>;
  revoquerUtilisateur(utilisateurId: string): Promise<void>;
}
