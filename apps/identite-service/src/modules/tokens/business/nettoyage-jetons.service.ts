import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from './refresh-token.repository';

const UN_JOUR_MS = 24 * 60 * 60 * 1000;
const CONSERVATION_APRES_EXPIRATION_MS = 7 * UN_JOUR_MS;

/** Nettoyage quotidien des jetons expirés depuis plus de 7 jours (6.1.5). */
@Injectable()
export class NettoyageJetonsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NettoyageJetonsService.name);
  private minuterie?: NodeJS.Timeout;

  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY)
    private readonly refreshTokens: RefreshTokenRepository,
  ) {}

  onModuleInit(): void {
    this.minuterie = setInterval(() => void this.nettoyer(), UN_JOUR_MS);
    this.minuterie.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.minuterie);
  }

  async nettoyer(maintenant = new Date()): Promise<number> {
    try {
      const n = await this.refreshTokens.supprimerExpires(
        new Date(maintenant.getTime() - CONSERVATION_APRES_EXPIRATION_MS),
      );
      if (n > 0)
        this.logger.log(
          `${n} jeton(s) de rafraîchissement expiré(s) supprimé(s).`,
        );
      return n;
    } catch (error) {
      this.logger.error(
        `Nettoyage des jetons impossible : ${(error as Error).message}`,
      );
      return 0;
    }
  }
}
