import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialIdentitySchema1796169233094 implements MigrationInterface {
  name = 'InitialIdentitySchema1796169233094';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "role_utilisateur_enum" AS ENUM (
        'CONDUCTEUR',
        'ADMINISTRATEUR',
        'SUPER_ADMINISTRATEUR'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "statut_compte_enum" AS ENUM (
        'EN_ATTENTE',
        'ACTIF',
        'SUSPENDU',
        'SUPPRIME'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "fournisseur_identite_enum" AS ENUM ('GOOGLE')
    `);
    await queryRunner.query(`
      CREATE TYPE "type_evenement_securite_enum" AS ENUM (
        'INSCRIPTION',
        'CONNEXION_REUSSIE',
        'CONNEXION_ECHEC',
        'REUTILISATION_JETON',
        'DECONNEXION',
        'MOT_DE_PASSE_REINITIALISE'
      )
    `);
    await queryRunner.query(`
      CREATE TYPE "resultat_securite_enum" AS ENUM ('SUCCES', 'ECHEC')
    `);

    await queryRunner.query(`
      CREATE TABLE "utilisateur" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "nom" varchar(60) NOT NULL,
        "prenom" varchar(60) NOT NULL,
        "email" varchar(254),
        "telephone" varchar(16),
        "mot_de_passe_hash" varchar(255),
        "email_verifie" boolean NOT NULL DEFAULT false,
        "telephone_verifie" boolean NOT NULL DEFAULT false,
        "role" "role_utilisateur_enum" NOT NULL DEFAULT 'CONDUCTEUR',
        "statut" "statut_compte_enum" NOT NULL DEFAULT 'EN_ATTENTE',
        "langue" varchar(10) NOT NULL DEFAULT 'fr',
        "date_creation" timestamptz NOT NULL DEFAULT now(),
        "derniere_connexion" timestamptz,
        CONSTRAINT "PK_utilisateur" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_utilisateur_email"
      ON "utilisateur" ("email")
      WHERE "email" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_utilisateur_telephone"
      ON "utilisateur" ("telephone")
      WHERE "telephone" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_utilisateur_statut"
      ON "utilisateur" ("statut")
    `);

    await queryRunner.query(`
      CREATE TABLE "compte_lie" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "utilisateur_id" uuid NOT NULL,
        "fournisseur" "fournisseur_identite_enum" NOT NULL,
        "id_fournisseur" varchar(255) NOT NULL,
        "email_fournisseur" varchar(254) NOT NULL,
        "date_liaison" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_compte_lie" PRIMARY KEY ("id"),
        CONSTRAINT "FK_compte_lie_utilisateur"
          FOREIGN KEY ("utilisateur_id")
          REFERENCES "utilisateur" ("id")
          ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_compte_lie_fournisseur_id"
      ON "compte_lie" ("fournisseur", "id_fournisseur")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_compte_lie_utilisateur_id"
      ON "compte_lie" ("utilisateur_id")
    `);

    await queryRunner.query(`
      CREATE TABLE "refresh_token" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "utilisateur_id" uuid NOT NULL,
        "hash" varchar(64) NOT NULL,
        "famille_id" uuid NOT NULL,
        "appareil" varchar(128) NOT NULL,
        "adresse_ip" varchar(45) NOT NULL,
        "cree_le" timestamptz NOT NULL DEFAULT now(),
        "expire_le" timestamptz NOT NULL,
        "utilise" boolean NOT NULL DEFAULT false,
        "revoque_le" timestamptz,
        CONSTRAINT "PK_refresh_token" PRIMARY KEY ("id"),
        CONSTRAINT "FK_refresh_token_utilisateur"
          FOREIGN KEY ("utilisateur_id")
          REFERENCES "utilisateur" ("id")
          ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_refresh_token_hash"
      ON "refresh_token" ("hash")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_refresh_token_famille_id"
      ON "refresh_token" ("famille_id")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_refresh_token_utilisateur_id"
      ON "refresh_token" ("utilisateur_id")
    `);

    await queryRunner.query(`
      CREATE TABLE "journal_securite" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "type" "type_evenement_securite_enum" NOT NULL,
        "utilisateur_id" uuid,
        "identifiant_saisi" varchar(254),
        "adresse_ip" varchar(45) NOT NULL,
        "agent_utilisateur" varchar(512) NOT NULL,
        "resultat" "resultat_securite_enum" NOT NULL,
        "date_heure" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_journal_securite" PRIMARY KEY ("id"),
        CONSTRAINT "FK_journal_securite_utilisateur"
          FOREIGN KEY ("utilisateur_id")
          REFERENCES "utilisateur" ("id")
          ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_journal_securite_utilisateur_date"
      ON "journal_securite" ("utilisateur_id", "date_heure")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "journal_securite"`);
    await queryRunner.query(`DROP TABLE "refresh_token"`);
    await queryRunner.query(`DROP TABLE "compte_lie"`);
    await queryRunner.query(`DROP TABLE "utilisateur"`);
    await queryRunner.query(`DROP TYPE "resultat_securite_enum"`);
    await queryRunner.query(`DROP TYPE "type_evenement_securite_enum"`);
    await queryRunner.query(`DROP TYPE "fournisseur_identite_enum"`);
    await queryRunner.query(`DROP TYPE "statut_compte_enum"`);
    await queryRunner.query(`DROP TYPE "role_utilisateur_enum"`);
  }
}
