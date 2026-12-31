import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { EventPublisher } from '../../../core/events/event-publisher';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import {
  type Canal,
  canalDe,
  normaliserIdentifiant,
} from '../../../shared/identifiant';
import { HORLOGE } from '../../../shared/horloge';
import { estMotDePasseRobuste } from '../../../shared/mot-de-passe';
import { JournalSecuriteService } from '../../security/audit/journal-securite.service';
import { LimiteurTentatives } from '../../security/rate-limit/limiteur-tentatives.service';
import {
  type JetonsEmis,
  TokenService,
} from '../../tokens/business/token.service';
import {
  COMPTE_LIE_REPOSITORY,
  type CompteLieRepository,
} from '../../users/business/compte-lie.repository';
import {
  UTILISATEUR_REPOSITORY,
  type UtilisateurRepository,
} from '../../users/business/utilisateur.repository';
import type { Langue } from '../../users/business/utilisateur';
import type { Utilisateur } from '../../users/data-access/entities/utilisateur.entity';
import { CodeService } from '../../verification/business/code.service';
import { GOOGLE_VERIFIER, type GoogleVerifier } from './google-verifier';
import { PasswordHasherService } from './password-hasher.service';

/** Inscriptions par heure et par adresse IP (A1). */
export const QUOTA_INSCRIPTION = { limite: 10, fenetreS: 3600 };
/** Demandes de réinitialisation par heure et par identifiant (A7). */
export const QUOTA_OUBLI = { limite: 3, fenetreS: 3600 };
/** Renvois de code par heure et par identifiant. */
export const QUOTA_RENVOI = { limite: 5, fenetreS: 3600 };
/**
 * Codes de second facteur par heure et par administrateur (A3). Avec 5 essais par code, borne
 * les tentatives de qui connaît le mot de passe ; une connexion réussie rend le quota entier.
 */
export const QUOTA_SECOND_FACTEUR = { limite: 5, fenetreS: 3600 };

export interface Connecte {
  jetons: JetonsEmis;
  utilisateur: Utilisateur;
}

export interface SecondFacteurRequis {
  type: 'second-facteur';
  canal: 'EMAIL';
}

export type ResultatConnexion =
  ({ type: 'connecte' } & Connecte) | SecondFacteurRequis;

export type ResultatGoogle =
  ({ type: 'connecte'; cree: boolean } & Connecte) | SecondFacteurRequis;

/** Cas d'utilisation de l'authentification (algorithmes A1 à A7 du cahier de conception). */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(UTILISATEUR_REPOSITORY)
    private readonly utilisateurs: UtilisateurRepository,
    @Inject(COMPTE_LIE_REPOSITORY)
    private readonly comptesLies: CompteLieRepository,
    private readonly hasher: PasswordHasherService,
    private readonly codes: CodeService,
    private readonly tokens: TokenService,
    private readonly limiteur: LimiteurTentatives,
    private readonly journal: JournalSecuriteService,
    private readonly evenements: EventPublisher,
    @Inject(GOOGLE_VERIFIER) private readonly google: GoogleVerifier,
    @Optional()
    @Inject(HORLOGE)
    private readonly maintenant: () => Date = () => new Date(),
  ) {}

  /** A1 — Inscription : compte EN_ATTENTE et code de vérification. */
  async inscrire(
    donnees: {
      nom: string;
      prenom: string;
      identifiant: string;
      motDePasse: string;
      consentementLocalisation: boolean;
      langue?: Langue;
    },
    ip: string,
  ): Promise<{ canal: Canal }> {
    await this.limiteur.consommerQuota(
      `inscription:${ip}`,
      QUOTA_INSCRIPTION.limite,
      QUOTA_INSCRIPTION.fenetreS,
    );
    const identifiant = normaliserIdentifiant(donnees.identifiant);
    const canal = canalDe(identifiant);
    if (await this.utilisateurs.trouverParIdentifiant(identifiant))
      throw new ErreurMetier('IDENTIFIANT_EXISTANT');

    const maintenant = this.maintenant();
    const utilisateur = await this.utilisateurs.creer({
      nom: donnees.nom,
      prenom: donnees.prenom,
      email: canal === 'EMAIL' ? identifiant : null,
      telephone: canal === 'SMS' ? identifiant : null,
      motDePasseHash: await this.hasher.hash(donnees.motDePasse),
      statut: 'EN_ATTENTE',
      conditionsAccepteesLe: maintenant,
      consentementLocalisation: donnees.consentementLocalisation,
      langue: donnees.langue ?? 'fr',
    });
    await this.codes.creerCode(
      this.destinataire(utilisateur, identifiant),
      'VERIFICATION',
    );
    await this.journal.consigner('INSCRIPTION', {
      utilisateurId: utilisateur.id,
      identifiant,
      ip,
    });
    return { canal };
  }

  /** A2 — Vérification du compte : ACTIF, événement utilisateur.cree, connexion. */
  async verifierCompte(
    donnees: { identifiant: string; code: string; appareil: string },
    ip: string,
  ): Promise<Connecte> {
    const identifiant = normaliserIdentifiant(donnees.identifiant);
    const utilisateur =
      await this.utilisateurs.trouverParIdentifiant(identifiant);
    // Un administrateur invité s'active avec son lien, jamais avec un code.
    if (
      utilisateur?.statut !== 'EN_ATTENTE' ||
      utilisateur.role !== 'CONDUCTEUR'
    )
      throw new ErreurMetier('CODE_INVALIDE');
    await this.codes.verifierCode(utilisateur.id, 'VERIFICATION', donnees.code);

    utilisateur.statut = 'ACTIF';
    if (canalDe(identifiant) === 'EMAIL') utilisateur.emailVerifie = true;
    else utilisateur.telephoneVerifie = true;
    utilisateur.derniereConnexion = this.maintenant();
    const enregistre = await this.utilisateurs.enregistrer(utilisateur);

    await this.evenements.publier('utilisateur.cree', enregistre.id);
    await this.journal.consigner('COMPTE_VERIFIE', {
      utilisateurId: enregistre.id,
      identifiant,
      ip,
    });
    return this.ouvrirSession(enregistre, donnees.appareil);
  }

  /** Renvoi du code de vérification ; même réponse que le compte existe ou non. */
  async renvoyerCode(brut: string): Promise<void> {
    const identifiant = normaliserIdentifiant(brut);
    await this.limiteur.consommerQuota(
      `renvoi:${identifiant}`,
      QUOTA_RENVOI.limite,
      QUOTA_RENVOI.fenetreS,
    );
    const utilisateur =
      await this.utilisateurs.trouverParIdentifiant(identifiant);
    if (
      utilisateur?.statut !== 'EN_ATTENTE' ||
      utilisateur.role !== 'CONDUCTEUR'
    )
      return;
    await this.codes.creerCode(
      this.destinataire(utilisateur, identifiant),
      'VERIFICATION',
    );
  }

  /** A3 — Connexion par identifiants, avec verrouillage et second facteur des administrateurs. */
  async connecter(
    donnees: { identifiant: string; motDePasse: string; appareil: string },
    ip: string,
  ): Promise<ResultatConnexion> {
    const identifiant = normaliserIdentifiant(donnees.identifiant);
    const cleIdentifiant = `id:${identifiant}`;
    const cles = [cleIdentifiant, `ip:${ip}`];
    await this.limiteur.verifier(cles);

    const utilisateur =
      await this.utilisateurs.trouverParIdentifiant(identifiant);
    // Temps de réponse constant : un hachage est vérifié même si le compte n'existe pas.
    let valide = false;
    if (utilisateur?.motDePasseHash)
      valide = await this.hasher.verify(
        donnees.motDePasse,
        utilisateur.motDePasseHash,
      );
    else await this.hasher.verifyAgainstFakeHash(donnees.motDePasse);

    if (!utilisateur || !valide) {
      const verrouille = await this.limiteur.compterEchec(cles);
      await this.journal.consigner('CONNEXION_ECHEC', {
        utilisateurId: utilisateur?.id,
        identifiant,
        ip,
      });
      if (verrouille)
        await this.journal.consigner('VERROUILLAGE', {
          utilisateurId: utilisateur?.id,
          identifiant,
          ip,
        });
      throw new ErreurMetier('IDENTIFIANTS_INCORRECTS');
    }
    // Seul le compteur de l'identifiant est remis à zéro : celui de l'adresse IP continue de
    // compter les échecs sur d'autres comptes.
    await this.limiteur.effacer([cleIdentifiant]);
    this.verifierStatut(utilisateur);

    if (utilisateur.role !== 'CONDUCTEUR')
      return this.demanderSecondFacteur(utilisateur, ip);

    const connecte = await this.connecterUtilisateur(
      utilisateur,
      donnees.appareil,
    );
    await this.journal.consigner('CONNEXION_REUSSIE', {
      utilisateurId: utilisateur.id,
      identifiant,
      ip,
    });
    return { type: 'connecte', ...connecte };
  }

  /** A3 — Fin de connexion d'un administrateur avec le code de second facteur. */
  async validerSecondFacteur(
    donnees: { identifiant: string; code: string; appareil: string },
    ip: string,
  ): Promise<Connecte> {
    const identifiant = normaliserIdentifiant(donnees.identifiant);
    const utilisateur =
      await this.utilisateurs.trouverParIdentifiant(identifiant);
    if (!utilisateur || utilisateur.role === 'CONDUCTEUR')
      throw new ErreurMetier('CODE_INVALIDE');
    try {
      await this.codes.verifierCode(
        utilisateur.id,
        'SECOND_FACTEUR',
        donnees.code,
      );
    } catch (erreur) {
      if (erreur instanceof ErreurMetier)
        await this.journal.consigner('SECOND_FACTEUR_ECHEC', {
          utilisateurId: utilisateur.id,
          identifiant,
          ip,
          details: { motif: erreur.code },
        });
      throw erreur;
    }
    this.verifierStatut(utilisateur);
    await this.limiteur.retablirQuota(`second-facteur:${utilisateur.id}`);

    const connecte = await this.connecterUtilisateur(
      utilisateur,
      donnees.appareil,
    );
    await this.journal.consigner('CONNEXION_REUSSIE', {
      utilisateurId: utilisateur.id,
      identifiant,
      ip,
      details: { secondFacteur: true },
    });
    return connecte;
  }

  /** A4 — Connexion ou inscription avec Google ; un administrateur doit encore le second facteur. */
  async connecterAvecGoogle(
    donnees: { idToken: string; appareil: string; langue?: Langue },
    ip: string,
  ): Promise<ResultatGoogle> {
    const profil = await this.google.verifier(donnees.idToken);

    const lie = await this.comptesLies.trouver('GOOGLE', profil.id);
    if (lie?.utilisateur) {
      this.verifierStatut(lie.utilisateur);
      if (lie.utilisateur.role !== 'CONDUCTEUR')
        return this.demanderSecondFacteur(lie.utilisateur, ip);
      const connecte = await this.connecterUtilisateur(
        lie.utilisateur,
        donnees.appareil,
      );
      await this.journal.consigner('CONNEXION_GOOGLE', {
        utilisateurId: lie.utilisateur.id,
        ip,
      });
      return { type: 'connecte', ...connecte, cree: false };
    }

    // Aucun compte n'est créé ni lié sans adresse vérifiée par Google.
    if (!profil.email || !profil.emailVerifie)
      throw new ErreurMetier('JETON_GOOGLE_INVALIDE');

    const existant = await this.utilisateurs.trouverParIdentifiant(
      profil.email,
    );
    if (existant) {
      if (existant.statut === 'SUSPENDU' || existant.statut === 'SUPPRIME')
        throw new ErreurMetier('COMPTE_SUSPENDU');
      // Un administrateur invité s'active avec son lien ; Google ne le remplace pas.
      if (existant.role !== 'CONDUCTEUR') this.verifierStatut(existant);
      const etaitEnAttente = existant.statut === 'EN_ATTENTE';
      if (!existant.emailVerifie) {
        // Protection contre le pré-piratage : un tiers a pu créer ce compte avec l'adresse de
        // la victime sans pouvoir la vérifier. Son mot de passe est donc supprimé.
        existant.motDePasseHash = null;
        existant.emailVerifie = true;
      }
      existant.statut = 'ACTIF';
      await this.comptesLies.lier({
        utilisateurId: existant.id,
        fournisseur: 'GOOGLE',
        idFournisseur: profil.id,
        email: profil.email,
      });
      const enregistre = await this.utilisateurs.enregistrer(existant);
      if (etaitEnAttente)
        await this.evenements.publier('utilisateur.cree', enregistre.id);
      await this.journal.consigner('COMPTE_GOOGLE_LIE', {
        utilisateurId: enregistre.id,
        identifiant: profil.email,
        ip,
      });
      if (enregistre.role !== 'CONDUCTEUR')
        return this.demanderSecondFacteur(enregistre, ip);
      const connecte = await this.connecterUtilisateur(
        enregistre,
        donnees.appareil,
      );
      return { type: 'connecte', ...connecte, cree: false };
    }

    const local = profil.email.split('@')[0];
    const cree = await this.utilisateurs.creer({
      nom: (profil.nom ?? '').slice(0, 60),
      prenom: (profil.prenom ?? local).slice(0, 60),
      email: profil.email,
      telephone: null,
      motDePasseHash: null,
      statut: 'ACTIF',
      emailVerifie: true,
      langue: donnees.langue ?? 'fr',
    });
    await this.comptesLies.lier({
      utilisateurId: cree.id,
      fournisseur: 'GOOGLE',
      idFournisseur: profil.id,
      email: profil.email,
    });
    await this.evenements.publier('utilisateur.cree', cree.id);
    await this.journal.consigner('INSCRIPTION', {
      utilisateurId: cree.id,
      identifiant: profil.email,
      ip,
      details: { fournisseur: 'GOOGLE' },
    });
    const connecte = await this.connecterUtilisateur(cree, donnees.appareil);
    return { type: 'connecte', ...connecte, cree: true };
  }

  /** A5 — Rotation du jeton de rafraîchissement ; une réutilisation révoque la famille. */
  async rafraichir(brut: string | undefined, ip: string): Promise<Connecte> {
    if (!brut) throw new ErreurMetier('SESSION_EXPIREE');
    const resultat = await this.tokens.consommer(brut);
    if (resultat.statut === 'reutilise') {
      await this.journal.consigner('REUTILISATION_JETON', {
        utilisateurId: resultat.utilisateurId,
        ip,
      });
      throw new ErreurMetier('SESSION_EXPIREE');
    }
    if (resultat.statut === 'invalide')
      throw new ErreurMetier('SESSION_EXPIREE');

    const { jeton } = resultat;
    const utilisateur = await this.utilisateurs.trouverParId(
      jeton.utilisateurId,
    );
    if (utilisateur?.statut !== 'ACTIF') {
      await this.tokens.revoquerTous(jeton.utilisateurId);
      throw new ErreurMetier('SESSION_EXPIREE');
    }
    const jetons = await this.tokens.emettre(
      { id: utilisateur.id, role: utilisateur.role },
      jeton.appareil,
      jeton.familleId,
    );
    return { jetons, utilisateur };
  }

  /** A6 — Déconnexion, idempotente. */
  async deconnecter(
    brut: string | undefined,
    partout: boolean,
    ip: string,
  ): Promise<void> {
    if (!brut) return;
    const utilisateurId = await this.tokens.deconnecter(brut, partout);
    if (utilisateurId)
      await this.journal.consigner('DECONNEXION', {
        utilisateurId,
        ip,
        details: { partout },
      });
  }

  /** A7 — Mot de passe oublié : toujours la même réponse. */
  async demanderReinitialisation(brut: string, ip: string): Promise<void> {
    const identifiant = normaliserIdentifiant(brut);
    await this.limiteur.consommerQuota(
      `oubli:${identifiant}`,
      QUOTA_OUBLI.limite,
      QUOTA_OUBLI.fenetreS,
    );
    const utilisateur =
      await this.utilisateurs.trouverParIdentifiant(identifiant);
    if (
      !utilisateur ||
      utilisateur.statut === 'SUSPENDU' ||
      utilisateur.statut === 'SUPPRIME'
    )
      return;
    await this.codes.creerCode(
      this.destinataire(utilisateur, identifiant),
      'REINITIALISATION',
    );
    await this.journal.consigner('REINITIALISATION_DEMANDEE', {
      utilisateurId: utilisateur.id,
      identifiant,
      ip,
    });
  }

  /** A7 — Nouveau mot de passe ; toutes les sessions sont fermées. */
  async reinitialiserMotDePasse(
    donnees: { identifiant: string; code: string; nouveauMotDePasse: string },
    ip: string,
  ): Promise<void> {
    if (!estMotDePasseRobuste(donnees.nouveauMotDePasse))
      throw new ErreurMetier('MOT_DE_PASSE_FAIBLE');
    const identifiant = normaliserIdentifiant(donnees.identifiant);
    const utilisateur =
      await this.utilisateurs.trouverParIdentifiant(identifiant);
    if (!utilisateur) throw new ErreurMetier('CODE_INVALIDE');
    await this.codes.verifierCode(
      utilisateur.id,
      'REINITIALISATION',
      donnees.code,
    );

    utilisateur.motDePasseHash = await this.hasher.hash(
      donnees.nouveauMotDePasse,
    );
    await this.utilisateurs.enregistrer(utilisateur);
    await this.tokens.revoquerTous(utilisateur.id);
    await this.journal.consigner('MOT_DE_PASSE_REINITIALISE', {
      utilisateurId: utilisateur.id,
      identifiant,
      ip,
    });
  }

  /** Envoie le code de second facteur ; aucune session n'est ouverte à ce stade. */
  private async demanderSecondFacteur(
    utilisateur: Utilisateur,
    ip: string,
  ): Promise<SecondFacteurRequis> {
    const { email } = utilisateur;
    if (!email) {
      this.logger.error(
        `Administrateur ${utilisateur.id} sans adresse e-mail.`,
      );
      throw new ErreurMetier('ERREUR_INTERNE');
    }
    await this.limiteur.consommerQuota(
      `second-facteur:${utilisateur.id}`,
      QUOTA_SECOND_FACTEUR.limite,
      QUOTA_SECOND_FACTEUR.fenetreS,
    );
    await this.codes.creerCode(
      this.destinataire(utilisateur, email),
      'SECOND_FACTEUR',
    );
    await this.journal.consigner('SECOND_FACTEUR_ENVOYE', {
      utilisateurId: utilisateur.id,
      identifiant: email,
      ip,
    });
    return { type: 'second-facteur', canal: 'EMAIL' };
  }

  private verifierStatut(utilisateur: Utilisateur): void {
    if (utilisateur.statut === 'SUSPENDU' || utilisateur.statut === 'SUPPRIME')
      throw new ErreurMetier('COMPTE_SUSPENDU');
    if (utilisateur.statut === 'EN_ATTENTE')
      throw new ErreurMetier('COMPTE_NON_VERIFIE');
  }

  private async connecterUtilisateur(
    utilisateur: Utilisateur,
    appareil: string,
  ): Promise<Connecte> {
    utilisateur.derniereConnexion = this.maintenant();
    const enregistre = await this.utilisateurs.enregistrer(utilisateur);
    return this.ouvrirSession(enregistre, appareil);
  }

  private async ouvrirSession(
    utilisateur: Utilisateur,
    appareil: string,
  ): Promise<Connecte> {
    const jetons = await this.tokens.emettre(
      { id: utilisateur.id, role: utilisateur.role },
      appareil,
    );
    return { jetons, utilisateur };
  }

  private destinataire(utilisateur: Utilisateur, identifiant: string) {
    return {
      utilisateurId: utilisateur.id,
      adresse: identifiant,
      canal: canalDe(identifiant),
      langue: utilisateur.langue,
    };
  }
}
