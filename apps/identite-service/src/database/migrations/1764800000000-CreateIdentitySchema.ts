import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateIdentitySchema1764800000000 implements MigrationInterface {
  name = 'CreateIdentitySchema1764800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid PRIMARY KEY,
        "nom" varchar(60) NOT NULL,
        "prenom" varchar(60) NOT NULL,
        "identifiant" varchar(254) NOT NULL,
        "empreinte_mot_de_passe" text NOT NULL,
        "canal" varchar(5) NOT NULL CHECK ("canal" IN ('EMAIL', 'SMS')),
        "role" varchar(32) NOT NULL CHECK ("role" IN ('CONDUCTEUR', 'ADMINISTRATEUR', 'SUPER_ADMINISTRATEUR')),
        "statut" varchar(16) NOT NULL CHECK ("statut" IN ('EN_ATTENTE', 'ACTIF', 'SUSPENDU')),
        "email_verifie" boolean NOT NULL DEFAULT false,
        "consentement_localisation" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "users_identifiant_unique" UNIQUE ("identifiant")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE "session_families" (
        "id" uuid PRIMARY KEY,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "appareil" varchar(128) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz,
        "revocation_reason" varchar(32)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "session_families_user_id_idx" ON "session_families" ("user_id")',
    );
    await queryRunner.query(`
      CREATE TABLE "refresh_tokens" (
        "id" uuid PRIMARY KEY,
        "family_id" uuid NOT NULL REFERENCES "session_families"("id") ON DELETE CASCADE,
        "token_hash" char(64) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "replaced_by_hash" char(64),
        CONSTRAINT "refresh_tokens_token_hash_unique" UNIQUE ("token_hash")
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens" ("family_id")',
    );
    await queryRunner.query(`
      CREATE TABLE "access_tokens" (
        "jti" uuid PRIMARY KEY,
        "family_id" uuid NOT NULL REFERENCES "session_families"("id") ON DELETE CASCADE,
        "expires_at" timestamptz NOT NULL,
        "revoked_at" timestamptz
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "access_tokens_family_id_idx" ON "access_tokens" ("family_id")',
    );
    await queryRunner.query(`
      CREATE TABLE "password_reset_operations" (
        "operation_id" uuid PRIMARY KEY,
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "password_reset_operations"');
    await queryRunner.query('DROP TABLE "access_tokens"');
    await queryRunner.query('DROP TABLE "refresh_tokens"');
    await queryRunner.query('DROP TABLE "session_families"');
    await queryRunner.query('DROP TABLE "users"');
  }
}
