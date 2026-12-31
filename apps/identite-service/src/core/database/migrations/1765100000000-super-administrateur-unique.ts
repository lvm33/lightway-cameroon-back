import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Un seul super-administrateur : index unique partiel sur les comptes non supprimés de ce rôle.
 * Échoue si la base en compte déjà plusieurs ; il faut alors rétrograder les autres d'abord.
 */
export class SuperAdministrateurUnique1765100000000 implements MigrationInterface {
  name = 'SuperAdministrateurUnique1765100000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE UNIQUE INDEX "uq_utilisateur_super_administrateur" ON "utilisateur" ("role") WHERE "role" = 'SUPER_ADMINISTRATEUR' AND "statut" <> 'SUPPRIME'`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "uq_utilisateur_super_administrateur"`);
  }
}
