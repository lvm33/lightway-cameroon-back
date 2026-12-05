import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import type { AppConfig } from '../../../core/config/app-config';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import type { GoogleVerifier, ProfilGoogle } from '../business/google-verifier';

/**
 * Vérification des idToken avec google-auth-library : clés publiques de Google (mises en
 * cache), émetteur accounts.google.com, audience parmi GOOGLE_CLIENT_IDS, expiration.
 */
@Injectable()
export class GoogleAuthLibraryVerifier implements GoogleVerifier {
  private readonly logger = new Logger(GoogleAuthLibraryVerifier.name);
  private readonly client = new OAuth2Client();
  private readonly audiences: string[];

  constructor(config: ConfigService<AppConfig, true>) {
    this.audiences = config.getOrThrow<string[]>('googleClientIds');
    if (this.audiences.length === 0)
      this.logger.warn(
        'GOOGLE_CLIENT_IDS est vide : la connexion avec Google est refusée.',
      );
  }

  async verifier(idToken: string): Promise<ProfilGoogle> {
    if (this.audiences.length === 0)
      throw new ErreurMetier('JETON_GOOGLE_INVALIDE');
    try {
      const ticket = await this.client.verifyIdToken({
        idToken,
        audience: this.audiences,
      });
      const p = ticket.getPayload();
      if (!p?.sub) throw new Error('charge utile sans sub');
      return {
        id: p.sub,
        email: p.email?.toLowerCase() ?? null,
        emailVerifie: p.email_verified === true,
        prenom: p.given_name ?? null,
        nom: p.family_name ?? null,
      };
    } catch (error) {
      this.logger.debug(`idToken Google refusé : ${(error as Error).message}`);
      throw new ErreurMetier('JETON_GOOGLE_INVALIDE');
    }
  }
}
