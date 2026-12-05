import { randomUUID } from 'node:crypto';
import { ErreurMetier } from '../../src/shared/erreurs/erreur-metier';
import type {
  EntreeJournal,
  JournalSecuriteRepository,
} from '../../src/modules/security/audit/journal-securite.repository';
import type { NotificationPort } from '../../src/modules/notification/domain/notification.port';
import type {
  NotificationCode,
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
import type { Fournisseur } from '../../src/modules/users/business/utilisateur';
import type {
  NouvelUtilisateur,
  UtilisateurRepository,
} from '../../src/modules/users/business/utilisateur.repository';
import { CompteLie } from '../../src/modules/users/data-access/entities/compte-lie.entity';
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
      consentementLocalisationLe: null,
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
      Object.assign(new Utilisateur(), utilisateur),
    );
    return utilisateur;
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

  async envoyerCode(notification: NotificationCode): Promise<void> {
    this.envois.push(notification);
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
