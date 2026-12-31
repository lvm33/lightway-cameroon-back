import { randomUUID } from 'node:crypto';
import { ErreurMetier } from '../../src/shared/erreurs/erreur-metier';
import type {
  EntreeJournal,
  JournalSecuriteRepository,
} from '../../src/modules/security/audit/journal-securite.repository';
import type { NotificationPort } from '../../src/modules/notification/domain/notification.port';
import type {
  NotificationCode,
  NotificationInvitation,
  ObjetCode,
} from '../../src/modules/notification/domain/notification.types';
import type {
  GoogleVerifier,
  ProfilGoogle,
} from '../../src/modules/auth/business/google-verifier';
import type {
  NouveauRefreshToken,
  RefreshTokenRepository,
} from '../../src/modules/tokens/business/refresh-token.repository';
import { RefreshToken } from '../../src/modules/tokens/data-access/refresh-token.entity';
import type { CompteLieRepository } from '../../src/modules/users/business/compte-lie.repository';
import type {
  FavoriLieuRepository,
  NouveauFavoriLieu,
} from '../../src/modules/users/business/favori-lieu.repository';
import type { Fournisseur } from '../../src/modules/users/business/utilisateur';
import type {
  InvitationRepository,
  NouvelleInvitation,
} from '../../src/modules/users/business/invitation.repository';
import type {
  FiltreUtilisateurs,
  NouvelUtilisateur,
  PageUtilisateurs,
  UtilisateurRepository,
} from '../../src/modules/users/business/utilisateur.repository';
import { CompteLie } from '../../src/modules/users/data-access/entities/compte-lie.entity';
import { FavoriLieu } from '../../src/modules/users/data-access/entities/favori-lieu.entity';
import { Utilisateur } from '../../src/modules/users/data-access/entities/utilisateur.entity';

/** Doublures en mémoire des dépôts : même contrat que les implémentations TypeORM. */
export class UtilisateursEnMemoire implements UtilisateurRepository {
  readonly lignes = new Map<string, Utilisateur>();

  async trouverParId(id: string): Promise<Utilisateur | null> {
    const u = this.lignes.get(id);
    return u ? Object.assign(new Utilisateur(), u) : null;
  }

  async trouverParIdentifiant(
    identifiant: string,
  ): Promise<Utilisateur | null> {
    for (const u of this.lignes.values())
      if (u.email === identifiant || u.telephone === identifiant)
        return Object.assign(new Utilisateur(), u);
    return null;
  }

  async creer(d: NouvelUtilisateur): Promise<Utilisateur> {
    for (const u of this.lignes.values())
      if (
        (d.email && u.email === d.email) ||
        (d.telephone && u.telephone === d.telephone)
      )
        throw new ErreurMetier('IDENTIFIANT_EXISTANT');
    const maintenant = new Date();
    const u = Object.assign(new Utilisateur(), {
      id: randomUUID(),
      nom: d.nom,
      prenom: d.prenom,
      email: d.email,
      telephone: d.telephone,
      motDePasseHash: d.motDePasseHash,
      statut: d.statut,
      role: d.role ?? 'CONDUCTEUR',
      emailVerifie: d.emailVerifie ?? false,
      telephoneVerifie: false,
      langue: d.langue ?? 'fr',
      conditionsAccepteesLe: d.conditionsAccepteesLe ?? null,
      consentementLocalisation: d.consentementLocalisation ?? false,
      consentementLocalisationLe:
        d.consentementLocalisationLe ??
        (d.consentementLocalisation ? maintenant : null),
      derniereConnexion: null,
      creeLe: maintenant,
      modifieLe: maintenant,
    });
    this.lignes.set(u.id, u);
    return Object.assign(new Utilisateur(), u);
  }

  async enregistrer(utilisateur: Utilisateur): Promise<Utilisateur> {
    this.lignes.set(
      utilisateur.id,
      Object.assign(new Utilisateur(), utilisateur, { modifieLe: new Date() }),
    );
    return utilisateur;
  }

  async rechercher(filtre: FiltreUtilisateurs): Promise<PageUtilisateurs> {
    const texte = filtre.recherche?.trim().toLowerCase();
    const tous = [...this.lignes.values()]
      .filter((u) =>
        filtre.statut ? u.statut === filtre.statut : u.statut !== 'SUPPRIME',
      )
      .filter((u) => !filtre.roles?.length || filtre.roles.includes(u.role))
      .filter((u) => !filtre.rolesExclus?.includes(u.role))
      .filter(
        (u) =>
          !texte ||
          [u.nom, u.prenom, u.email, u.telephone].some((v) =>
            v?.toLowerCase().includes(texte),
          ),
      )
      .sort((a, b) => b.creeLe.getTime() - a.creeLe.getTime());
    const debut = (filtre.page - 1) * filtre.taille;
    return {
      elements: tous
        .slice(debut, debut + filtre.taille)
        .map((u) => Object.assign(new Utilisateur(), u)),
      total: tous.length,
    };
  }

  async compterSuperAdministrateursActifs(): Promise<number> {
    return [...this.lignes.values()].filter(
      (u) => u.role === 'SUPER_ADMINISTRATEUR' && u.statut === 'ACTIF',
    ).length;
  }

  async existeSuperAdministrateur(): Promise<boolean> {
    return [...this.lignes.values()].some(
      (u) => u.role === 'SUPER_ADMINISTRATEUR' && u.statut !== 'SUPPRIME',
    );
  }
}

export class InvitationsEnMemoire implements InvitationRepository {
  readonly lignes: (NouvelleInvitation & { utiliseeLe: Date | null })[] = [];

  async remplacer(invitation: NouvelleInvitation): Promise<void> {
    await this.annuler(invitation.utilisateurId);
    this.lignes.push({ ...invitation, utiliseeLe: null });
  }

  async consommer(empreinte: string, maintenant: Date): Promise<string | null> {
    const ligne = this.lignes.find(
      (i) =>
        i.empreinte === empreinte &&
        !i.utiliseeLe &&
        i.expireLe.getTime() > maintenant.getTime(),
    );
    if (!ligne) return null;
    ligne.utiliseeLe = maintenant;
    return ligne.utilisateurId;
  }

  async annuler(utilisateurId: string): Promise<void> {
    for (let i = this.lignes.length - 1; i >= 0; i--)
      if (this.lignes[i].utilisateurId === utilisateurId)
        this.lignes.splice(i, 1);
  }
}

export class ComptesLiesEnMemoire implements CompteLieRepository {
  readonly lignes: CompteLie[] = [];

  constructor(private readonly utilisateurs: UtilisateursEnMemoire) {}

  async trouver(
    fournisseur: Fournisseur,
    idFournisseur: string,
  ): Promise<CompteLie | null> {
    const c = this.lignes.find(
      (l) => l.fournisseur === fournisseur && l.idFournisseur === idFournisseur,
    );
    if (!c) return null;
    return Object.assign(new CompteLie(), c, {
      utilisateur:
        (await this.utilisateurs.trouverParId(c.utilisateurId)) ?? undefined,
    });
  }

  async lier(d: {
    utilisateurId: string;
    fournisseur: Fournisseur;
    idFournisseur: string;
    email: string | null;
  }) {
    const c = Object.assign(new CompteLie(), {
      id: randomUUID(),
      creeLe: new Date(),
      ...d,
    });
    this.lignes.push(c);
    return c;
  }
}

export class FavorisEnMemoire implements FavoriLieuRepository {
  readonly lignes: FavoriLieu[] = [];

  async listerParUtilisateur(utilisateurId: string): Promise<FavoriLieu[]> {
    return this.lignes
      .filter((favori) => favori.utilisateurId === utilisateurId)
      .map((favori) => Object.assign(new FavoriLieu(), favori));
  }

  async trouverParUtilisateurEtLieu(
    utilisateurId: string,
    placeId: string,
  ): Promise<FavoriLieu | null> {
    const favori = this.lignes.find(
      (ligne) =>
        ligne.utilisateurId === utilisateurId && ligne.placeId === placeId,
    );
    return favori ? Object.assign(new FavoriLieu(), favori) : null;
  }

  async trouverParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<FavoriLieu | null> {
    const favori = this.lignes.find(
      (ligne) => ligne.id === id && ligne.utilisateurId === utilisateurId,
    );
    return favori ? Object.assign(new FavoriLieu(), favori) : null;
  }

  async supprimerParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<boolean> {
    const index = this.lignes.findIndex(
      (favori) => favori.id === id && favori.utilisateurId === utilisateurId,
    );
    if (index < 0) return false;
    this.lignes.splice(index, 1);
    return true;
  }

  async creer(donnees: NouveauFavoriLieu): Promise<FavoriLieu> {
    const now = new Date();
    const favori = Object.assign(new FavoriLieu(), {
      id: randomUUID(),
      ...donnees,
      creeLe: now,
      modifieLe: now,
    });
    this.lignes.push(favori);
    return Object.assign(new FavoriLieu(), favori);
  }

  async enregistrer(favori: FavoriLieu): Promise<FavoriLieu> {
    const updated = Object.assign(new FavoriLieu(), favori, {
      modifieLe: new Date(),
    });
    const index = this.lignes.findIndex((ligne) => ligne.id === favori.id);
    this.lignes[index] = updated;
    return Object.assign(new FavoriLieu(), updated);
  }
}

export class RefreshTokensEnMemoire implements RefreshTokenRepository {
  readonly lignes: RefreshToken[] = [];

  async creer(d: NouveauRefreshToken): Promise<RefreshToken> {
    const j = Object.assign(new RefreshToken(), {
      id: randomUUID(),
      utilise: false,
      revoqueLe: null,
      creeLe: new Date(),
      ...d,
    });
    this.lignes.push(j);
    return j;
  }

  async trouverParHash(hash: string): Promise<RefreshToken | null> {
    return this.lignes.find((j) => j.hash === hash) ?? null;
  }

  async consommer(
    hash: string,
    maintenant: Date,
  ): Promise<RefreshToken | null> {
    const j = this.lignes.find(
      (l) =>
        l.hash === hash &&
        !l.utilise &&
        !l.revoqueLe &&
        l.expireLe > maintenant,
    );
    if (!j) return null;
    j.utilise = true;
    return j;
  }

  async revoquerFamille(familleId: string, maintenant: Date): Promise<void> {
    for (const j of this.lignes)
      if (j.familleId === familleId && !j.revoqueLe) j.revoqueLe = maintenant;
  }

  async revoquerTous(utilisateurId: string, maintenant: Date): Promise<void> {
    for (const j of this.lignes)
      if (j.utilisateurId === utilisateurId && !j.revoqueLe)
        j.revoqueLe = maintenant;
  }

  async supprimerExpires(avant: Date): Promise<number> {
    const avantSuppression = this.lignes.length;
    this.lignes.splice(
      0,
      this.lignes.length,
      ...this.lignes.filter((j) => j.expireLe >= avant),
    );
    return avantSuppression - this.lignes.length;
  }
}

export class JournalEnMemoire implements JournalSecuriteRepository {
  readonly entrees: EntreeJournal[] = [];

  async ajouter(entree: EntreeJournal): Promise<void> {
    this.entrees.push(entree);
  }

  evenements(): string[] {
    return this.entrees.map((e) => e.evenement);
  }
}

/** Capture les codes envoyés au lieu de les expédier. */
export class NotificationsCapturees implements NotificationPort {
  readonly envois: NotificationCode[] = [];

  readonly invitations: NotificationInvitation[] = [];
  /** Simule une panne du service d'e-mail pour les invitations. */
  echecInvitations = false;

  async envoyerCode(notification: NotificationCode): Promise<void> {
    this.envois.push(notification);
  }

  async envoyerInvitation(invitation: NotificationInvitation): Promise<void> {
    if (this.echecInvitations) throw new Error('SMTP indisponible');
    this.invitations.push(invitation);
  }

  /** Jeton du dernier lien d'activation envoyé à cette adresse. */
  dernierJetonInvitation(destinataire: string): string {
    const invitation = [...this.invitations]
      .reverse()
      .find((n) => n.destinataire === destinataire);
    if (!invitation)
      throw new Error(`Aucune invitation envoyée à ${destinataire}`);
    return new URL(invitation.lien).hash.replace('#jeton=', '');
  }

  dernierCode(destinataire: string, objet: ObjetCode): string {
    const envoi = [...this.envois]
      .reverse()
      .find((n) => n.destinataire === destinataire && n.objet === objet);
    if (!envoi) throw new Error(`Aucun code ${objet} envoyé à ${destinataire}`);
    return envoi.code;
  }
}

/** idToken → profil ; tout autre jeton est refusé. */
export class FauxGoogle implements GoogleVerifier {
  readonly jetons = new Map<string, ProfilGoogle>();

  async verifier(idToken: string): Promise<ProfilGoogle> {
    const profil = this.jetons.get(idToken);
    if (!profil) throw new ErreurMetier('JETON_GOOGLE_INVALIDE');
    return profil;
  }
}
