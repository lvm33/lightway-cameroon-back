import { Inject, Injectable, Logger } from '@nestjs/common';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import { normaliserIdentifiant } from '../../../shared/identifiant';
import { JournalSecuriteService } from '../../security/audit/journal-securite.service';
import { TokenService } from '../../tokens/business/token.service';
import type { Utilisateur } from '../data-access/entities/utilisateur.entity';
import { InvitationService } from './invitation.service';
import type { Langue, Role, StatutCompte } from './utilisateur';
import {
  type FiltreUtilisateurs,
  type PageUtilisateurs,
  UTILISATEUR_REPOSITORY,
  type UtilisateurRepository,
} from './utilisateur.repository';

export type RoleAdministration = 'ADMINISTRATEUR' | 'SUPER_ADMINISTRATEUR';

export const ROLES_ADMINISTRATION: readonly Role[] = [
  'ADMINISTRATEUR',
  'SUPER_ADMINISTRATEUR',
];

export interface NouvelAdministrateur {
  nom: string;
  prenom: string;
  email: string;
  role: RoleAdministration;
  langue?: Langue;
}

export interface ModificationCompte {
  nom?: string;
  prenom?: string;
  role?: RoleAdministration;
  langue?: Langue;
}

export interface CompteCree {
  utilisateur: Utilisateur;
  /** Faux si l'e-mail n'a pas pu partir : le compte existe, l'invitation peut être renvoyée. */
  invitationEnvoyee: boolean;
}

const estAdministration = (role: Role) => ROLES_ADMINISTRATION.includes(role);

/**
 * Gestion des comptes par l'administration (UC-AUTH-10, UC-ADM-08).
 * - Tout administrateur consulte les comptes, suspend, réactive et supprime les conducteurs.
 * - Seul le super-administrateur crée un compte administrateur, change un rôle ou agit sur un
 *   autre administrateur (RG-AUTH-07).
 * - Il n'y a qu'un super-administrateur : les comptes créés ou modifiés ici sont au plus
 *   administrateurs. Il ne peut être ni suspendu, ni supprimé, ni rétrogradé (RG-AUTH-08), et
 *   personne n'agit ainsi sur son propre compte.
 * - Le compte du super-administrateur est invisible pour les administrateurs : absent des
 *   listes, introuvable (404) en lecture comme pour toute action.
 * Les droits sont relus en base à chaque appel : un jeton d'accès émis avant une suspension ou
 * un changement de rôle ne suffit plus.
 */
@Injectable()
export class GestionComptesService {
  private readonly logger = new Logger(GestionComptesService.name);

  constructor(
    @Inject(UTILISATEUR_REPOSITORY)
    private readonly utilisateurs: UtilisateurRepository,
    private readonly invitations: InvitationService,
    private readonly tokens: TokenService,
    private readonly journal: JournalSecuriteService,
  ) {}

  async lister(
    acteurId: string,
    filtre: FiltreUtilisateurs,
  ): Promise<PageUtilisateurs> {
    const acteur = await this.acteur(acteurId);
    if (acteur.role === 'SUPER_ADMINISTRATEUR')
      return this.utilisateurs.rechercher(filtre);
    if (filtre.roles?.includes('SUPER_ADMINISTRATEUR'))
      return { elements: [], total: 0 };
    return this.utilisateurs.rechercher({
      ...filtre,
      rolesExclus: ['SUPER_ADMINISTRATEUR'],
    });
  }

  async lire(acteurId: string, id: string): Promise<Utilisateur> {
    const acteur = await this.acteur(acteurId);
    return this.cible(acteur, id);
  }

  async creerAdministrateur(
    acteurId: string,
    donnees: NouvelAdministrateur,
    ip: string,
  ): Promise<CompteCree> {
    const acteur = await this.acteur(acteurId);
    this.exigerSuperAdministrateur(acteur);
    if (donnees.role === 'SUPER_ADMINISTRATEUR')
      throw new ErreurMetier('SUPER_ADMINISTRATEUR_UNIQUE');
    const email = normaliserIdentifiant(donnees.email);
    if (await this.utilisateurs.trouverParIdentifiant(email))
      throw new ErreurMetier('IDENTIFIANT_EXISTANT');

    const utilisateur = await this.utilisateurs.creer({
      nom: donnees.nom,
      prenom: donnees.prenom,
      email,
      telephone: null,
      motDePasseHash: null,
      statut: 'EN_ATTENTE',
      role: donnees.role,
      langue: donnees.langue ?? 'fr',
    });
    await this.journal.consigner('COMPTE_ADMIN_CREE', {
      utilisateurId: utilisateur.id,
      identifiant: email,
      ip,
      details: { acteurId, role: donnees.role },
    });
    return {
      utilisateur,
      invitationEnvoyee: await this.essayerInviter(utilisateur, acteurId, ip),
    };
  }

  async renvoyerInvitation(
    acteurId: string,
    id: string,
    ip: string,
  ): Promise<boolean> {
    const acteur = await this.acteur(acteurId);
    this.exigerSuperAdministrateur(acteur);
    const cible = await this.cible(acteur, id);
    if (cible.statut !== 'EN_ATTENTE' || !estAdministration(cible.role))
      throw new ErreurMetier('TRANSITION_INVALIDE');
    return this.essayerInviter(cible, acteurId, ip);
  }

  async modifier(
    acteurId: string,
    id: string,
    modification: ModificationCompte,
    ip: string,
  ): Promise<Utilisateur> {
    const acteur = await this.acteur(acteurId);
    const cible = await this.cible(acteur, id);
    this.exigerDroitSur(acteur, cible);

    const avant = this.instantane(cible);
    if (modification.role !== undefined && modification.role !== cible.role) {
      this.exigerSuperAdministrateur(acteur);
      if (!estAdministration(cible.role))
        throw new ErreurMetier('TRANSITION_INVALIDE');
      if (acteur.id === cible.id) throw new ErreurMetier('ACTION_SUR_SOI');
      if (modification.role === 'SUPER_ADMINISTRATEUR')
        throw new ErreurMetier('SUPER_ADMINISTRATEUR_UNIQUE');
      if (cible.role === 'SUPER_ADMINISTRATEUR')
        await this.exigerAutreSuperAdministrateur(cible);
      cible.role = modification.role;
    }
    if (modification.nom !== undefined) cible.nom = modification.nom;
    if (modification.prenom !== undefined) cible.prenom = modification.prenom;
    if (modification.langue !== undefined) cible.langue = modification.langue;

    const enregistre = await this.utilisateurs.enregistrer(cible);
    // Un changement de rôle prend effet à la prochaine connexion : les sessions sont fermées.
    if (avant.role !== enregistre.role)
      await this.tokens.revoquerTous(enregistre.id);
    await this.journal.consigner('COMPTE_MODIFIE', {
      utilisateurId: enregistre.id,
      identifiant: enregistre.email ?? enregistre.telephone,
      ip,
      details: { acteurId, avant, apres: this.instantane(enregistre) },
    });
    return enregistre;
  }

  async suspendre(
    acteurId: string,
    id: string,
    motif: string,
    ip: string,
  ): Promise<Utilisateur> {
    const { acteur, cible } = await this.preparerActionSensible(acteurId, id);
    if (cible.statut !== 'ACTIF' && cible.statut !== 'EN_ATTENTE')
      throw new ErreurMetier('TRANSITION_INVALIDE');
    if (cible.role === 'SUPER_ADMINISTRATEUR')
      await this.exigerAutreSuperAdministrateur(cible);
    return this.changerStatut(
      acteur,
      cible,
      'SUSPENDU',
      'COMPTE_SUSPENDU',
      ip,
      {
        motif,
      },
    );
  }

  async reactiver(
    acteurId: string,
    id: string,
    ip: string,
  ): Promise<Utilisateur> {
    const { acteur, cible } = await this.preparerActionSensible(acteurId, id);
    if (cible.statut !== 'SUSPENDU')
      throw new ErreurMetier('TRANSITION_INVALIDE');
    // Un administrateur qui n'a jamais choisi son mot de passe repasse en attente d'activation.
    const statut: StatutCompte =
      estAdministration(cible.role) && !cible.motDePasseHash
        ? 'EN_ATTENTE'
        : 'ACTIF';
    return this.changerStatut(acteur, cible, statut, 'COMPTE_REACTIVE', ip);
  }

  /** Suppression logique : le compte passe SUPPRIME, ses sessions et invitations sont annulées. */
  async supprimer(acteurId: string, id: string, ip: string): Promise<void> {
    const { acteur, cible } = await this.preparerActionSensible(acteurId, id);
    if (cible.role === 'SUPER_ADMINISTRATEUR' && cible.statut === 'ACTIF')
      await this.exigerAutreSuperAdministrateur(cible);
    await this.invitations.annuler(cible.id);
    await this.changerStatut(acteur, cible, 'SUPPRIME', 'COMPTE_SUPPRIME', ip);
  }

  private async preparerActionSensible(acteurId: string, id: string) {
    const acteur = await this.acteur(acteurId);
    const cible = await this.cible(acteur, id);
    this.exigerDroitSur(acteur, cible);
    if (acteur.id === cible.id) throw new ErreurMetier('ACTION_SUR_SOI');
    return { acteur, cible };
  }

  private async changerStatut(
    acteur: Utilisateur,
    cible: Utilisateur,
    statut: StatutCompte,
    evenement: 'COMPTE_SUSPENDU' | 'COMPTE_REACTIVE' | 'COMPTE_SUPPRIME',
    ip: string,
    details: Record<string, unknown> = {},
  ): Promise<Utilisateur> {
    const avant = cible.statut;
    cible.statut = statut;
    const enregistre = await this.utilisateurs.enregistrer(cible);
    if (statut === 'SUSPENDU' || statut === 'SUPPRIME')
      await this.tokens.revoquerTous(enregistre.id);
    await this.journal.consigner(evenement, {
      utilisateurId: enregistre.id,
      identifiant: enregistre.email ?? enregistre.telephone,
      ip,
      details: { acteurId: acteur.id, avant, apres: statut, ...details },
    });
    return enregistre;
  }

  private async essayerInviter(
    utilisateur: Utilisateur,
    acteurId: string | null,
    ip: string,
  ): Promise<boolean> {
    try {
      await this.invitations.inviter(utilisateur, acteurId, ip);
      return true;
    } catch (error) {
      this.logger.error(
        `Invitation de ${utilisateur.id} non envoyée : ${(error as Error).message}`,
      );
      return false;
    }
  }

  /** L'auteur de la demande, relu en base : administrateur actif. */
  private async acteur(acteurId: string): Promise<Utilisateur> {
    const acteur = await this.utilisateurs.trouverParId(acteurId);
    if (acteur?.statut !== 'ACTIF' || !estAdministration(acteur.role))
      throw new ErreurMetier('ACCES_INTERDIT');
    return acteur;
  }

  /** Le compte visé ; celui du super-administrateur n'existe pas pour un administrateur. */
  private async cible(acteur: Utilisateur, id: string): Promise<Utilisateur> {
    const cible = await this.utilisateurs.trouverParId(id);
    if (
      !cible ||
      cible.statut === 'SUPPRIME' ||
      (cible.role === 'SUPER_ADMINISTRATEUR' &&
        acteur.role !== 'SUPER_ADMINISTRATEUR')
    )
      throw new ErreurMetier('UTILISATEUR_INTROUVABLE');
    return cible;
  }

  private exigerSuperAdministrateur(acteur: Utilisateur): void {
    if (acteur.role !== 'SUPER_ADMINISTRATEUR')
      throw new ErreurMetier('ACCES_INTERDIT');
  }

  /** Un administrateur gère les conducteurs ; les comptes d'administration relèvent du super-administrateur. */
  private exigerDroitSur(acteur: Utilisateur, cible: Utilisateur): void {
    if (estAdministration(cible.role)) this.exigerSuperAdministrateur(acteur);
  }

  private async exigerAutreSuperAdministrateur(
    cible: Utilisateur,
  ): Promise<void> {
    if (cible.statut !== 'ACTIF') return;
    if ((await this.utilisateurs.compterSuperAdministrateursActifs()) <= 1)
      throw new ErreurMetier('DERNIER_SUPER_ADMINISTRATEUR');
  }

  private instantane(u: Utilisateur) {
    return { nom: u.nom, prenom: u.prenom, role: u.role, langue: u.langue };
  }
}
