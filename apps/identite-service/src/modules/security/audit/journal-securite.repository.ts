import type { EvenementSecurite } from './journal-securite.entity';

export const JOURNAL_SECURITE_REPOSITORY = Symbol(
  'JOURNAL_SECURITE_REPOSITORY',
);

export interface EntreeJournal {
  evenement: EvenementSecurite;
  utilisateurId?: string | null;
  identifiantMasque?: string | null;
  ip?: string | null;
  details?: Record<string, unknown> | null;
}

/** Écriture en ajout seul dans le journal de sécurité. */
export interface JournalSecuriteRepository {
  ajouter(entree: EntreeJournal): Promise<void>;
}
