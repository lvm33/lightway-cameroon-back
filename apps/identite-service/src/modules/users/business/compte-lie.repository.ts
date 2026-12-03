import type { CompteLie } from '../data-access/entities/compte-lie.entity';
import type { Fournisseur } from './utilisateur';

export const COMPTE_LIE_REPOSITORY = Symbol('COMPTE_LIE_REPOSITORY');

export interface CompteLieRepository {
  /** Compte lié avec son utilisateur chargé. */
  trouver(
    fournisseur: Fournisseur,
    idFournisseur: string,
  ): Promise<CompteLie | null>;
  lier(donnees: {
    utilisateurId: string;
    fournisseur: Fournisseur;
    idFournisseur: string;
    email: string | null;
  }): Promise<CompteLie>;
}
