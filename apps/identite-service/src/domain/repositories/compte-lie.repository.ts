import { Fournisseur } from '../models/auth-enums';
import { CompteLie } from '../models/compte-lie';
import { Utilisateur } from '../models/utilisateur';

export interface CompteLieRepository {
  trouver(
    fournisseur: Fournisseur,
    idFournisseur: string,
  ): Promise<CompteLie | null>;
  lier(
    utilisateur: Utilisateur,
    fournisseur: Fournisseur,
    idFournisseur: string,
    emailFournisseur: string,
  ): Promise<CompteLie>;
}
