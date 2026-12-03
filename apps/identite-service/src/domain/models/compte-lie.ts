import { Fournisseur } from './auth-enums';

export interface CompteLie {
  id: string;
  utilisateurId: string;
  fournisseur: Fournisseur;
  idFournisseur: string;
  emailFournisseur: string;
  dateLiaison: Date;
}
