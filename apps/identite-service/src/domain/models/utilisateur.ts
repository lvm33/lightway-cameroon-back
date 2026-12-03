import { Role, StatutCompte } from './auth-enums';

export interface Utilisateur {
  id: string;
  nom: string;
  prenom: string;
  email: string | null;
  telephone: string | null;
  motDePasseHash: string | null;
  emailVerifie: boolean;
  telephoneVerifie: boolean;
  role: Role;
  statut: StatutCompte;
  langue: string;
  dateCreation: Date;
  derniereConnexion: Date | null;
}

export type NouvelUtilisateur = Omit<Utilisateur, 'id' | 'dateCreation'>;
