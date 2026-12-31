import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../core/config/app-config';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import { HORLOGE } from '../../../shared/horloge';
import { estMotDePasseRobuste } from '../../../shared/mot-de-passe';
import { PasswordHasherService } from '../../auth/business/password-hasher.service';
import type { NotificationPort } from '../../notification/domain/notification.port';
import { NOTIFICATION_PORT } from '../../notification/notification.tokens';
import { JournalSecuriteService } from '../../security/audit/journal-securite.service';
import type { Utilisateur } from '../data-access/entities/utilisateur.entity';
import {
  INVITATION_REPOSITORY,
  type InvitationRepository,
} from './invitation.repository';
import {
  UTILISATEUR_REPOSITORY,
  type UtilisateurRepository,
} from './utilisateur.repository';

/** Validité du lien d'activation envoyé à un nouvel administrateur. */
export const VALIDITE_INVITATION_H = 72;

export function empreinteJeton(jeton: string): string {
  return createHash('sha256').update(jeton).digest('hex');
}

/**
 * Invitations des administrateurs (UC-AUTH-10) : le compte est créé sans mot de passe ; un lien
 * d'activation à usage unique, valable 72 heures, permet au titulaire de choisir le sien.
 * Le jeton figure dans le fragment de l'URL (#jeton=…), jamais envoyé aux serveurs ni journalisé.
 */
@Injectable()
export class InvitationService {
  private readonly urlAdministration: string;

  constructor(
    @Inject(INVITATION_REPOSITORY)
    private readonly invitations: InvitationRepository,
    @Inject(UTILISATEUR_REPOSITORY)
    private readonly utilisateurs: UtilisateurRepository,
    @Inject(NOTIFICATION_PORT) private readonly notifications: NotificationPort,
    private readonly hasher: PasswordHasherService,
    private readonly journal: JournalSecuriteService,
    config: ConfigService<AppConfig, true>,
    @Optional()
    @Inject(HORLOGE)
    private readonly maintenant: () => Date = () => new Date(),
  ) {
    this.urlAdministration = config
      .getOrThrow<string>('webAdminUrl')
      .replace(/\/+$/, '');
  }

  /** Crée un nouveau lien (les précédents sont annulés) et l'envoie par e-mail. */
  async inviter(
    utilisateur: Utilisateur,
    creePar: string | null,
    ip?: string,
  ): Promise<void> {
    if (
      !utilisateur.email ||
      (utilisateur.role !== 'ADMINISTRATEUR' &&
        utilisateur.role !== 'SUPER_ADMINISTRATEUR')
    )
      throw new ErreurMetier('TRANSITION_INVALIDE');
    const jeton = randomBytes(32).toString('base64url');
    await this.invitations.remplacer({
      utilisateurId: utilisateur.id,
      empreinte: empreinteJeton(jeton),
      expireLe: new Date(
        this.maintenant().getTime() + VALIDITE_INVITATION_H * 3600_000,
      ),
      creePar,
    });
    await this.notifications.envoyerInvitation({
      destinataire: utilisateur.email,
      prenom: utilisateur.prenom,
      role: utilisateur.role,
      lien: `${this.urlAdministration}/activation#jeton=${jeton}`,
      validiteH: VALIDITE_INVITATION_H,
      langue: utilisateur.langue,
    });
    await this.journal.consigner('INVITATION_ENVOYEE', {
      utilisateurId: utilisateur.id,
      identifiant: utilisateur.email,
      ip,
      details: { acteurId: creePar },
    });
  }

  /** Le titulaire choisit son mot de passe : le compte devient actif, l'adresse est vérifiée. */
  async accepter(jeton: string, motDePasse: string, ip: string): Promise<void> {
    if (!estMotDePasseRobuste(motDePasse))
      throw new ErreurMetier('MOT_DE_PASSE_FAIBLE');
    const utilisateurId = await this.invitations.consommer(
      empreinteJeton(jeton),
      this.maintenant(),
    );
    if (!utilisateurId) throw new ErreurMetier('INVITATION_INVALIDE');
    const utilisateur = await this.utilisateurs.trouverParId(utilisateurId);
    if (utilisateur?.statut !== 'EN_ATTENTE')
      throw new ErreurMetier('INVITATION_INVALIDE');

    utilisateur.motDePasseHash = await this.hasher.hash(motDePasse);
    utilisateur.statut = 'ACTIF';
    utilisateur.emailVerifie = true;
    await this.utilisateurs.enregistrer(utilisateur);
    await this.journal.consigner('COMPTE_ACTIVE', {
      utilisateurId: utilisateur.id,
      identifiant: utilisateur.email,
      ip,
    });
  }

  annuler(utilisateurId: string): Promise<void> {
    return this.invitations.annuler(utilisateurId);
  }
}
