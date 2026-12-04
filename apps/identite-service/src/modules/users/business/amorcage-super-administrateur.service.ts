import { Inject, Injectable } from '@nestjs/common';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import {
  canalDe,
  estIdentifiantValide,
  normaliserIdentifiant,
} from '../../../shared/identifiant';
import { JournalSecuriteService } from '../../security/audit/journal-securite.service';
import type { Utilisateur } from '../data-access/entities/utilisateur.entity';
import { InvitationService } from './invitation.service';
import type { Langue } from './utilisateur';
import {
  UTILISATEUR_REPOSITORY,
  type UtilisateurRepository,
} from './utilisateur.repository';

export interface PremierSuperAdministrateur {
  email: string;
  prenom: string;
  nom: string;
  langue?: Langue;
}

export type ResultatAmorcage =
  | {
      statut: 'cree' | 'invitation-renvoyee';
      utilisateurId: string;
      invitationEnvoyee: boolean;
    }
  | { statut: 'deja-present' };

/**
 * Création du premier super-administrateur, en ligne de commande, sur une plateforme qui n'en
 * a encore aucun. Il reçoit, comme tout administrateur, un lien d'activation pour choisir son
 * mot de passe. Les comptes suivants se créent depuis l'administration web.
 */
@Injectable()
export class AmorcageSuperAdministrateurService {
  constructor(
    @Inject(UTILISATEUR_REPOSITORY)
    private readonly utilisateurs: UtilisateurRepository,
    private readonly invitations: InvitationService,
    private readonly journal: JournalSecuriteService,
  ) {}

  async creer(donnees: PremierSuperAdministrateur): Promise<ResultatAmorcage> {
    const email = normaliserIdentifiant(donnees.email);
    if (!estIdentifiantValide(email) || canalDe(email) !== 'EMAIL')
      throw new ErreurMetier('VALIDATION', {
        detail: 'Adresse e-mail invalide.',
      });
    for (const [champ, valeur] of [
      ['prenom', donnees.prenom],
      ['nom', donnees.nom],
    ] as const)
      if (valeur.trim().length < 2 || valeur.trim().length > 60)
        throw new ErreurMetier('VALIDATION', {
          detail: `Le champ ${champ} doit comporter de 2 à 60 caractères.`,
        });

    const existant = await this.utilisateurs.trouverParIdentifiant(email);
    // Relancer la commande pour le même compte, pas encore activé, renvoie le lien.
    if (
      existant?.role === 'SUPER_ADMINISTRATEUR' &&
      existant.statut === 'EN_ATTENTE'
    )
      return {
        statut: 'invitation-renvoyee',
        utilisateurId: existant.id,
        invitationEnvoyee: await this.inviter(existant),
      };
    if (await this.utilisateurs.existeSuperAdministrateur())
      return { statut: 'deja-present' };
    if (existant) throw new ErreurMetier('IDENTIFIANT_EXISTANT');

    const utilisateur = await this.utilisateurs.creer({
      nom: donnees.nom.trim(),
      prenom: donnees.prenom.trim(),
      email,
      telephone: null,
      motDePasseHash: null,
      statut: 'EN_ATTENTE',
      role: 'SUPER_ADMINISTRATEUR',
      langue: donnees.langue ?? 'fr',
    });
    await this.journal.consigner('COMPTE_ADMIN_CREE', {
      utilisateurId: utilisateur.id,
      identifiant: email,
      details: { acteurId: null, role: 'SUPER_ADMINISTRATEUR', amorcage: true },
    });
    return {
      statut: 'cree',
      utilisateurId: utilisateur.id,
      invitationEnvoyee: await this.inviter(utilisateur),
    };
  }

  private async inviter(utilisateur: Utilisateur): Promise<boolean> {
    try {
      await this.invitations.inviter(utilisateur, null);
      return true;
    } catch {
      return false;
    }
  }
}
