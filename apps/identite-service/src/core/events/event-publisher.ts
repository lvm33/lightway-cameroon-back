import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';

/** Flux Redis des événements de compte, lu par les autres microservices. */
export const FLUX_UTILISATEURS = 'lightway:utilisateurs';

export type EvenementUtilisateur =
  'utilisateur.cree' | 'utilisateur.suspendu' | 'utilisateur.supprime';

/** Publication des événements de compte (Redis Streams). */
@Injectable()
export class EventPublisher {
  private readonly logger = new Logger(EventPublisher.name);

  constructor(private readonly redis: RedisService) {}

  /** N'interrompt jamais le cas d'utilisation : un échec de publication est journalisé. */
  async publier(
    type: EvenementUtilisateur,
    utilisateurId: string,
  ): Promise<void> {
    try {
      await this.redis.client.xadd(
        FLUX_UTILISATEURS,
        'MAXLEN',
        '~',
        '100000',
        '*',
        'type',
        type,
        'utilisateurId',
        utilisateurId,
        'date',
        new Date().toISOString(),
      );
    } catch (error) {
      this.logger.error(
        `Publication de ${type} impossible pour ${utilisateurId} : ${(error as Error).message}`,
      );
    }
  }
}
