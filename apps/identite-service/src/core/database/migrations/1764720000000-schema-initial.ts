import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Schéma initial du service d'identité (cahier de conception 6.1.5). */
export class SchemaInitial1764720000000 implements MigrationInterface {
  name = 'SchemaInitial1764720000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(
      `CREATE TYPE "role_utilisateur" AS ENUM ('CONDUCTEUR', 'ADMINISTRATEUR', 'SUPER_ADMINISTRATEUR')`,
    );
    await q.query(
      `CREATE TYPE "statut_compte" AS ENUM ('EN_ATTENTE', 'ACTIF', 'SUSPENDU', 'SUPPRIME')`,
    );
    await q.query(`CREATE TYPE "fournisseur_identite" AS ENUM ('GOOGLE')`);
    await q.query(`CREATE TYPE "evenement_securite" AS ENUM (
      'INSCRIPTION', 'COMPTE_VERIFIE', 'CONNEXION_REUSSIE', 'CONNEXION_ECHEC', 'SECOND_FACTEUR_ENVOYE',
      'CONNEXION_GOOGLE', 'COMPTE_GOOGLE_LIE', 'REUTILISATION_JETON', 'DECONNEXION',
      'REINITIALISATION_DEMANDEE', 'MOT_DE_PASSE_REINITIALISE', 'VERROUILLAGE')`);

    await q.query(`CREATE TABLE "utilisateur" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "nom" varchar(60) NOT NULL,
      "prenom" varchar(60) NOT NULL,
      "email" varchar(254),
      "telephone" varchar(16),
      "email_verifie" boolean NOT NULL DEFAULT false,
      "telephone_verifie" boolean NOT NULL DEFAULT false,
      "mot_de_passe_hash" text,
      "role" "role_utilisateur" NOT NULL DEFAULT 'CONDUCTEUR',
      "statut" "statut_compte" NOT NULL DEFAULT 'EN_ATTENTE',
      "langue" varchar(2) NOT NULL DEFAULT 'fr',
      "conditions_acceptees_le" timestamptz,
      "consentement_localisation" boolean NOT NULL DEFAULT false,
      "consentement_localisation_le" timestamptz,
      "derniere_connexion" timestamptz,
      "cree_le" timestamptz NOT NULL DEFAULT now(),
      "modifie_le" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "pk_utilisateur" PRIMARY KEY ("id"),
      CONSTRAINT "ck_utilisateur_identifiant" CHECK ("email" IS NOT NULL OR "telephone" IS NOT NULL)
    )`);
    await q.query(
      `CREATE UNIQUE INDEX "uq_utilisateur_email" ON "utilisateur" ("email") WHERE email IS NOT NULL`,
    );
    await q.query(
      `CREATE UNIQUE INDEX "uq_utilisateur_telephone" ON "utilisateur" ("telephone") WHERE telephone IS NOT NULL`,
    );
    await q.query(
      `CREATE INDEX "ix_utilisateur_statut" ON "utilisateur" ("statut")`,
    );

    await q.query(`CREATE TABLE "compte_lie" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "utilisateur_id" uuid NOT NULL,
      "fournisseur" "fournisseur_identite" NOT NULL,
      "id_fournisseur" varchar(255) NOT NULL,
      "email" varchar(254),
      "cree_le" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "pk_compte_lie" PRIMARY KEY ("id"),
      CONSTRAINT "fk_compte_lie_utilisateur" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur" ("id") ON DELETE CASCADE
    )`);
    await q.query(
      `CREATE UNIQUE INDEX "uq_compte_lie_fournisseur" ON "compte_lie" ("fournisseur", "id_fournisseur")`,
    );
    await q.query(
      `CREATE INDEX "ix_compte_lie_utilisateur" ON "compte_lie" ("utilisateur_id")`,
    );

    await q.query(`CREATE TABLE "refresh_token" (
      "id" uuid NOT NULL DEFAULT gen_random_uuid(),
      "hash" char(64) NOT NULL,
      "utilisateur_id" uuid NOT NULL,
      "famille_id" uuid NOT NULL,
      "appareil" varchar(128) NOT NULL,
      "expire_le" timestamptz NOT NULL,
      "utilise" boolean NOT NULL DEFAULT false,
      "revoque_le" timestamptz,
      "cree_le" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "pk_refresh_token" PRIMARY KEY ("id"),
      CONSTRAINT "fk_refresh_token_utilisateur" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur" ("id") ON DELETE CASCADE
    )`);
    await q.query(
      `CREATE UNIQUE INDEX "uq_refresh_token_hash" ON "refresh_token" ("hash")`,
    );
    await q.query(
      `CREATE INDEX "ix_refresh_token_utilisateur" ON "refresh_token" ("utilisateur_id")`,
    );
    await q.query(
      `CREATE INDEX "ix_refresh_token_famille" ON "refresh_token" ("famille_id")`,
    );

    await q.query(`CREATE TABLE "journal_securite" (
      "id" bigint GENERATED ALWAYS AS IDENTITY,
      "utilisateur_id" uuid,
      "evenement" "evenement_securite" NOT NULL,
      "identifiant_masque" varchar(254),
      "ip" varchar(45),
      "details" jsonb,
      "date_heure" timestamptz NOT NULL DEFAULT now(),
      CONSTRAINT "pk_journal_securite" PRIMARY KEY ("id")
    )`);
    await q.query(
      `CREATE INDEX "ix_journal_securite_utilisateur_date" ON "journal_securite" ("utilisateur_id", "date_heure")`,
    );
    // Ajout seul : le déclencheur s'applique aussi au propriétaire de la table, contrairement à un REVOKE.
    await q.query(`CREATE FUNCTION "journal_securite_ajout_seul"() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'journal_securite est en ajout seul (% refusé)', TG_OP;
      END $$`);
    await q.query(`CREATE TRIGGER "tr_journal_securite_ajout_seul" BEFORE UPDATE OR DELETE OR TRUNCATE ON "journal_securite"
      FOR EACH STATEMENT EXECUTE FUNCTION "journal_securite_ajout_seul"()`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "journal_securite"`);
    await q.query(`DROP FUNCTION "journal_securite_ajout_seul"()`);
    await q.query(`DROP TABLE "refresh_token"`);
    await q.query(`DROP TABLE "compte_lie"`);
    await q.query(`DROP TABLE "utilisateur"`);
    await q.query(`DROP TYPE "evenement_securite"`);
    await q.query(`DROP TYPE "fournisseur_identite"`);
    await q.query(`DROP TYPE "statut_compte"`);
    await q.query(`DROP TYPE "role_utilisateur"`);
  }
}
