import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { errors, jwtVerify, SignJWT, type JWTHeaderParameters } from 'jose';
import type { AppConfig, JwtConfig } from '../../../core/config/app-config';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type { RefreshToken } from '../data-access/refresh-token.entity';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from './refresh-token.repository';
import { SigningKeysService } from './signing-keys.service';

export const DUREE_JETON_ACCES_S = 15 * 60;
export const DUREE_JETON_RAFRAICHISSEMENT_MS = 30 * 24 * 60 * 60 * 1000;
const OCTETS_JETON_RAFRAICHISSEMENT = 32;

export interface Sujet {
  id: string;
  role: string;
}

export interface JetonsEmis {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** Résultat d'un renouvellement : jeton consommé, ou réutilisation détectée (vol probable). */
export type Consommation =
  | { statut: 'consomme'; jeton: RefreshToken }
  | { statut: 'reutilise'; utilisateurId: string }
  | { statut: 'invalide' };

export function empreinte(brut: string): string {
  return createHash('sha256').update(brut).digest('hex');
}

/** Émission, rotation et révocation des jetons (algorithmes A5 et A6), vérification des jetons d'accès (A8). */
@Injectable()
export class TokenService {
  private readonly jwt: JwtConfig;

  constructor(
    private readonly cles: SigningKeysService,
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshTokens: RefreshTokenRepository,
    config: ConfigService<AppConfig, true>,
    private readonly maintenant: () => Date = () => new Date(),
  ) {
    this.jwt = config.getOrThrow<JwtConfig>('jwt');
  }

  /** Émet un jeton d'accès RS256 et un jeton de rafraîchissement (nouvelle famille par défaut). */
  async emettre(
    sujet: Sujet,
    appareil: string,
    familleId: string = randomUUID(),
  ): Promise<JetonsEmis> {
    const { kid, privee } = this.cles.active();
    const accessToken = await new SignJWT({ role: sujet.role })
      .setProtectedHeader({ alg: 'RS256', kid, typ: 'JWT' })
      .setSubject(sujet.id)
      .setIssuer(this.jwt.issuer)
      .setAudience(this.jwt.audience)
      .setJti(randomUUID())
      .setIssuedAt()
      .setExpirationTime(`${DUREE_JETON_ACCES_S}s`)
      .sign(privee);

    const refreshToken = randomBytes(OCTETS_JETON_RAFRAICHISSEMENT).toString(
      'base64url',
    );
    await this.refreshTokens.creer({
      hash: empreinte(refreshToken),
      utilisateurId: sujet.id,
      familleId,
      appareil,
      expireLe: new Date(
        this.maintenant().getTime() + DUREE_JETON_RAFRAICHISSEMENT_MS,
      ),
    });
    return { accessToken, refreshToken, expiresIn: DUREE_JETON_ACCES_S };
  }

  /**
   * Consomme un jeton de rafraîchissement. S'il a déjà été utilisé, toute sa famille est
   * révoquée : le jeton a probablement été volé (A5).
   */
  async consommer(brut: string): Promise<Consommation> {
    const hash = empreinte(brut);
    const maintenant = this.maintenant();
    const jeton = await this.refreshTokens.consommer(hash, maintenant);
    if (jeton) return { statut: 'consomme', jeton };

    const existant = await this.refreshTokens.trouverParHash(hash);
    if (existant?.utilise && !existant.revoqueLe) {
      await this.refreshTokens.revoquerFamille(existant.familleId, maintenant);
      return { statut: 'reutilise', utilisateurId: existant.utilisateurId };
    }
    return { statut: 'invalide' };
  }

  /** Ferme la session (famille) ou toutes les sessions ; retourne l'utilisateur concerné, ou null (A6). */
  async deconnecter(brut: string, partout: boolean): Promise<string | null> {
    const jeton = await this.refreshTokens.trouverParHash(empreinte(brut));
    if (!jeton) return null;
    if (partout)
      await this.refreshTokens.revoquerTous(
        jeton.utilisateurId,
        this.maintenant(),
      );
    else
      await this.refreshTokens.revoquerFamille(
        jeton.familleId,
        this.maintenant(),
      );
    return jeton.utilisateurId;
  }

  revoquerTous(utilisateurId: string): Promise<void> {
    return this.refreshTokens.revoquerTous(utilisateurId, this.maintenant());
  }

  /** Vérifie signature (clé désignée par kid), émetteur, audience et expiration (A8). */
  async verifierAcces(jeton: string): Promise<Sujet> {
    try {
      const { payload } = await jwtVerify(
        jeton,
        (entete: JWTHeaderParameters) => {
          const cle = entete.kid
            ? this.cles.clePublique(entete.kid)
            : undefined;
          if (!cle) throw new errors.JWKSNoMatchingKey();
          return cle;
        },
        {
          issuer: this.jwt.issuer,
          audience: this.jwt.audience,
          algorithms: ['RS256'],
          currentDate: this.maintenant(),
        },
      );
      if (typeof payload.sub !== 'string' || typeof payload.role !== 'string')
        throw new Error('charge utile incomplète');
      return { id: payload.sub, role: payload.role };
    } catch {
      throw new ErreurMetier('NON_AUTHENTIFIE');
    }
  }
}
