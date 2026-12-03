import { Injectable } from '@nestjs/common';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { RefreshToken } from '../domain/models/refresh-token';
import { Utilisateur } from '../domain/models/utilisateur';
import { RefreshTokenRepository } from '../domain/repositories/refresh-token.repository';
import { UtilisateurRepository } from '../domain/repositories/utilisateur.repository';
import {
  REFRESH_TOKEN_REPOSITORY,
  UTILISATEUR_REPOSITORY,
} from '../infrastructure/persistence/repository-tokens';
import { Inject } from '@nestjs/common';
import { SessionExpiredException } from '../common/errors/problem-exception';
import { TokenService } from '../security/token.service';
import { Optional } from '@nestjs/common';
import { JournalSecuriteService } from '../security/journal-securite.service';
import {
  ResultatSecurite,
  TypeEvenementSecurite,
} from '../domain/models/auth-enums';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
  utilisateur: {
    id: string;
    nom: string;
    prenom: string;
    role: Utilisateur['role'];
    emailVerifie: boolean;
  };
}

const REFRESH_TOKEN_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable()
export class SessionService {
  constructor(
    @Inject(UTILISATEUR_REPOSITORY)
    private readonly utilisateurs: UtilisateurRepository,
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly tokenService: TokenService,
    @Optional()
    private readonly journal?: JournalSecuriteService,
  ) {}

  async creerSession(
    utilisateur: Utilisateur,
    appareil: string,
    adresseIp: string,
  ): Promise<SessionTokens> {
    const refreshToken = this.creerRefreshToken(
      utilisateur.id,
      randomUUID(),
      appareil,
      adresseIp,
    );
    const rawRefreshToken = this.creerValeurRefreshToken();
    refreshToken.hash = this.hash(rawRefreshToken);
    await this.refreshTokens.enregistrer(refreshToken);

    return this.creerReponse(utilisateur, rawRefreshToken);
  }

  async rafraichir(
    rawRefreshToken: string,
    adresseIp: string,
  ): Promise<SessionTokens> {
    let rawSuivant: string | undefined;
    const rotation = await this.refreshTokens.rotater(
      this.hash(rawRefreshToken),
      new Date(),
      (courant) => {
        rawSuivant = this.creerValeurRefreshToken();
        return {
          ...this.creerRefreshToken(
            courant.utilisateurId,
            courant.familleId,
            courant.appareil,
            adresseIp,
          ),
          hash: this.hash(rawSuivant),
        };
      },
    );

    if (rotation.status !== 'rotated' || !rawSuivant) {
      if (rotation.status === 'reused' && this.journal) {
        await this.journal.enregistrer({
          type: TypeEvenementSecurite.REUTILISATION_JETON,
          utilisateurId: null,
          identifiantSaisi: null,
          adresseIp,
          agentUtilisateur: 'unknown',
          resultat: ResultatSecurite.ECHEC,
        });
      }
      throw new SessionExpiredException();
    }

    const utilisateur = await this.utilisateurs.trouverParId(
      rotation.refreshToken.utilisateurId,
    );
    if (!utilisateur) {
      await this.refreshTokens.revoquerFamille(rotation.refreshToken.familleId);
      throw new SessionExpiredException();
    }

    return this.creerReponse(utilisateur, rawSuivant);
  }

  async deconnecter(
    rawRefreshToken: string | undefined,
    partout: boolean,
    agentUtilisateur = 'unknown',
    adresseIp = '',
  ): Promise<void> {
    let utilisateurId: string | null = null;
    if (!rawRefreshToken) {
      await this.journal?.enregistrer({
        type: TypeEvenementSecurite.DECONNEXION,
        utilisateurId,
        identifiantSaisi: null,
        adresseIp,
        agentUtilisateur,
        resultat: ResultatSecurite.SUCCES,
      });
      return;
    }

    const refreshToken = await this.refreshTokens.trouverParHash(
      this.hash(rawRefreshToken),
    );
    if (!refreshToken) {
      await this.journal?.enregistrer({
        type: TypeEvenementSecurite.DECONNEXION,
        utilisateurId,
        identifiantSaisi: null,
        adresseIp,
        agentUtilisateur,
        resultat: ResultatSecurite.SUCCES,
      });
      return;
    }

    utilisateurId = refreshToken.utilisateurId;
    if (partout) {
      await this.refreshTokens.revoquerUtilisateur(refreshToken.utilisateurId);
    } else {
      await this.refreshTokens.revoquerFamille(refreshToken.familleId);
    }
    await this.journal?.enregistrer({
      type: TypeEvenementSecurite.DECONNEXION,
      utilisateurId,
      identifiantSaisi: null,
      adresseIp,
      agentUtilisateur,
      resultat: ResultatSecurite.SUCCES,
    });
  }

  private creerReponse(
    utilisateur: Utilisateur,
    refreshToken: string,
  ): SessionTokens {
    return {
      accessToken: this.tokenService.signAccessToken(utilisateur),
      refreshToken,
      tokenType: 'Bearer',
      expiresIn: this.tokenService.accessTokenLifetimeSeconds,
      utilisateur: {
        id: utilisateur.id,
        nom: utilisateur.nom,
        prenom: utilisateur.prenom,
        role: utilisateur.role,
        emailVerifie: utilisateur.emailVerifie,
      },
    };
  }

  private creerRefreshToken(
    utilisateurId: string,
    familleId: string,
    appareil: string,
    adresseIp: string,
  ): RefreshToken {
    const creeLe = new Date();
    return {
      id: randomUUID(),
      utilisateurId,
      hash: '',
      familleId,
      appareil,
      adresseIp,
      creeLe,
      expireLe: new Date(creeLe.getTime() + REFRESH_TOKEN_LIFETIME_MS),
      utilise: false,
      revoqueLe: null,
    };
  }

  private creerValeurRefreshToken(): string {
    return randomBytes(32).toString('base64url');
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
