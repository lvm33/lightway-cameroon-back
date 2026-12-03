import { NouvelUtilisateur, Utilisateur } from '../models/utilisateur';

export interface UtilisateurRepository {
  trouverParIdentifiant(identifiant: string): Promise<Utilisateur | null>;
  trouverParId(id: string): Promise<Utilisateur | null>;
  creer(utilisateur: NouvelUtilisateur): Promise<Utilisateur>;
  mettreAJour(utilisateur: Utilisateur): Promise<void>;
}
