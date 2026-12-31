import type { MigrationInterface, QueryRunner } from 'typeorm';

export class FavorisLieux1765200000000 implements MigrationInterface {
  name = 'FavorisLieux1765200000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "favori_lieu" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "utilisateur_id" uuid NOT NULL,
      "lieu_id" varchar(255) NOT NULL,
      "nom_personnalise" varchar(60) NOT NULL,
      "nom_lieu" varchar(250) NOT NULL,
      "adresse" varchar(500) NOT NULL,
      "latitude" double precision NOT NULL,
      "longitude" double precision NOT NULL,
      "categorie" varchar(100),
      "cree_le" timestamptz NOT NULL DEFAULT now(),
      "modifie_le" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "pk_favori_lieu" PRIMARY KEY ("id"),
      CONSTRAINT "fk_favori_lieu_utilisateur" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur" ("id") ON DELETE CASCADE,
      CONSTRAINT "ck_favori_lieu_latitude" CHECK ("latitude" >= -90 AND "latitude" <= 90),
      CONSTRAINT "ck_favori_lieu_longitude" CHECK ("longitude" >= -180 AND "longitude" <= 180)
    )`);
    await q.query(
      `CREATE UNIQUE INDEX "uq_favori_lieu_utilisateur_lieu" ON "favori_lieu" ("utilisateur_id", "lieu_id")`,
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "favori_lieu"`);
  }
}
