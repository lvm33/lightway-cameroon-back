import { Inject, Injectable, Logger } from '@nestjs/common';
import { masquerIdentifiant } from '../../../shared/identifiant';
import type { EvenementSecurite } from './journal-securite.entity';
import {
  JOURNAL_SECURITE_REPOSITORY,
  type JournalSecuriteRepository,
} from './journal-securite.repository';

export interface ContexteJournal {
  utilisateurId?: string | null;
  /** Identifiant en clair : il est masqué avant écriture. */
  identifiant?: string | null;
  ip?: string | null;
  details?: Record<string, unknown>;
}

/**
 * Trace les événements de sécurité. Une panne du journal ne bloque jamais le parcours de
 * l'utilisateur : l'erreur est seulement consignée.
 */
@Injectable()
export class JournalSecuriteService {
  private readonly logger = new Logger(JournalSecuriteService.name);

  constructor(
    @Inject(JOURNAL_SECURITE_REPOSITORY)
    private readonly repo: JournalSecuriteRepository,
  ) {}

  async consigner(
    evenement: EvenementSecurite,
    contexte: ContexteJournal = {},
  ): Promise<void> {
    try {
      await this.repo.ajouter({
        evenement,
        utilisateurId: contexte.utilisateurId ?? null,
        identifiantMasque: contexte.identifiant
          ? masquerIdentifiant(contexte.identifiant)
          : null,
        ip: contexte.ip ?? null,
        details: contexte.details ?? null,
      });
    } catch (error) {
      this.logger.error(
        `Écriture du journal de sécurité impossible (${evenement}) : ${(error as Error).message}`,
      );
    }
  }
}
