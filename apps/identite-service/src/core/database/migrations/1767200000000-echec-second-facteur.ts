import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Journal de sécurité : codes de second facteur refusés. */
export class EchecSecondFacteur1767200000000 implements MigrationInterface {
  name = 'EchecSecondFacteur1767200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `ALTER TYPE "evenement_securite" ADD VALUE IF NOT EXISTS 'SECOND_FACTEUR_ECHEC'`,
    );
  }

  /** Les valeurs ajoutées à un type énuméré PostgreSQL ne peuvent pas être retirées. */
  async down(): Promise<void> {}
}
