import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Gestion des comptes par l'administration : invitations des administrateurs et nouveaux
 * événements du journal de sécurité.
 */
export class GestionComptes1764900000000 implements MigrationInterface {
  name = 'GestionComptes1764900000000';

  async up(q: QueryRunner): Promise<void> {
    for (const evenement of [
      'COMPTE_ADMIN_CREE',
      'INVITATION_ENVOYEE',
      'COMPTE_ACTIVE',
      'COMPTE_MODIFIE',
      'COMPTE_SUSPENDU',
      'COMPTE_REACTIVE',
      'COMPTE_SUPPRIME',
    ])
      await q.query(
        `ALTER TYPE "evenement_securite" ADD VALUE IF NOT EXISTS '${evenement}'`,
      );

    await q.query(`CREATE TABLE "invitation_admin" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "utilisateur_id" uuid NOT NULL,
      "empreinte" char(64) NOT NULL,
      "expire_le" timestamptz NOT NULL,
      "utilisee_le" timestamptz,
      "cree_par" uuid,
      "cree_le" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "pk_invitation_admin" PRIMARY KEY ("id"),
      CONSTRAINT "fk_invitation_admin_utilisateur" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur" ("id") ON DELETE CASCADE
    )`);
    await q.query(
      `CREATE UNIQUE INDEX "uq_invitation_admin_empreinte" ON "invitation_admin" ("empreinte")`,
    );
    await q.query(
      `CREATE INDEX "ix_invitation_admin_utilisateur" ON "invitation_admin" ("utilisateur_id")`,
    );
  }

  /** Les valeurs ajoutées à un type énuméré PostgreSQL ne peuvent pas être retirées. */
  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "invitation_admin"`);
  }
}
