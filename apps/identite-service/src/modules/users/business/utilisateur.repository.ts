import type { Utilisateur } from '../data-access/entities/utilisateur.entity';
import type { Langue, Role, StatutCompte } from './utilisateur';

export const UTILISATEUR_REPOSITORY = Symbol('UTILISATEUR_REPOSITORY');

export interface NouvelUtilisateur {
  nom: string;
  prenom: string;
  email: string | null;
  telephone: string | null;
  motDePasseHash: string | null;
  statut: StatutCompte;
  role?: Role;
  emailVerifie?: boolean;
  conditionsAccepteesLe?: Date | null;
  consentementLocalisation?: boolean;
  consentementLocalisationLe?: Date | null;
  /** Français si absent. */
  langue?: Langue;
}

export interface FiltreUtilisateurs {
  roles?: Role[];
  /** Rôles écartés du résultat (le super-administrateur, pour un administrateur). */
  rolesExclus?: Role[];
  /** Sans statut, les comptes supprimés sont exclus. */
  statut?: StatutCompte;
  /** Recherche partielle, sans casse, sur nom, prénom, e-mail et téléphone. */
  recherche?: string;
  page: number;
  taille: number;
}

export interface PageUtilisateurs {
  elements: Utilisateur[];
  total: number;
}

/** Accès aux comptes. Les identifiants reçus sont déjà normalisés. */
export interface UtilisateurRepository {
  trouverParId(id: string): Promise<Utilisateur | null>;
  /** Recherche par e-mail ou par téléphone selon la forme de l'identifiant. */
  trouverParIdentifiant(identifiant: string): Promise<Utilisateur | null>;
  /** Lève IDENTIFIANT_EXISTANT si l'e-mail ou le téléphone est déjà pris. */
  creer(donnees: NouvelUtilisateur): Promise<Utilisateur>;
  enregistrer(utilisateur: Utilisateur): Promise<Utilisateur>;
  /** Comptes les plus récents d'abord. */
  rechercher(filtre: FiltreUtilisateurs): Promise<PageUtilisateurs>;
  compterSuperAdministrateursActifs(): Promise<number>;
  /** Vrai s'il existe un super-administrateur non supprimé, quel que soit son statut. */
  existeSuperAdministrateur(): Promise<boolean>;
}
