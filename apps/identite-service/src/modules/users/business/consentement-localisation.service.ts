import { Inject, Injectable, Optional } from '@nestjs/common';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import { HORLOGE } from '../../../shared/horloge';
import {
  UTILISATEUR_REPOSITORY,
  type UtilisateurRepository,
} from './utilisateur.repository';

export interface EtatConsentementLocalisation {
  consentementLocalisation: boolean;
  consentementLocalisationLe: string | null;
}

@Injectable()
export class ConsentementLocalisationService {
  constructor(
    @Inject(UTILISATEUR_REPOSITORY)
    private readonly utilisateurs: UtilisateurRepository,
    @Optional()
    @Inject(HORLOGE)
    private readonly maintenant: () => Date = () => new Date(),
  ) {}

  async lire(utilisateurId: string): Promise<EtatConsentementLocalisation> {
    const utilisateur = await this.utilisateurs.trouverParId(utilisateurId);
    if (!utilisateur) throw new ErreurMetier('UTILISATEUR_INTROUVABLE');
    return this.versEtat(utilisateur);
  }

  async definir(
    utilisateurId: string,
    consentementLocalisation: boolean,
  ): Promise<EtatConsentementLocalisation> {
    const utilisateur = await this.utilisateurs.trouverParId(utilisateurId);
    if (!utilisateur) throw new ErreurMetier('UTILISATEUR_INTROUVABLE');
    if (utilisateur.consentementLocalisation !== consentementLocalisation) {
      utilisateur.consentementLocalisation = consentementLocalisation;
      utilisateur.consentementLocalisationLe = consentementLocalisation
        ? this.maintenant()
        : null;
      await this.utilisateurs.enregistrer(utilisateur);
    }
    return this.versEtat(utilisateur);
  }

  private versEtat(utilisateur: {
    consentementLocalisation: boolean;
    consentementLocalisationLe: Date | null;
  }): EtatConsentementLocalisation {
    return {
      consentementLocalisation: utilisateur.consentementLocalisation,
      consentementLocalisationLe:
        utilisateur.consentementLocalisationLe?.toISOString() ?? null,
    };
  }
}
