import type { DataSourceOptions } from 'typeorm';
import { CompteLie } from '../../modules/users/data-access/entities/compte-lie.entity';
import { Utilisateur } from '../../modules/users/data-access/entities/utilisateur.entity';
import { RefreshToken } from '../../modules/tokens/data-access/refresh-token.entity';
import { JournalSecurite } from '../../modules/security/audit/journal-securite.entity';
import type { DatabaseConfig } from '../config/app-config';
import { SchemaInitial1764720000000 } from './migrations/1764720000000-schema-initial';

/** Listes explicites (pas de motif de fichiers) : le service est empaqueté en un seul fichier. */
export const ENTITES = [Utilisateur, CompteLie, RefreshToken, JournalSecurite];
export const MIGRATIONS = [SchemaInitial1764720000000];

/** Options TypeORM : schéma piloté par les migrations, jamais par synchronize. */
export function optionsBaseDeDonnees(
  db: DatabaseConfig,
  migrationsRun: boolean,
): DataSourceOptions {
  return {
    type: 'postgres',
    host: db.host,
    port: db.port,
    username: db.username,
    password: db.password,
    database: db.name,
    entities: ENTITES,
    migrations: MIGRATIONS,
    migrationsRun,
    migrationsTransactionMode: 'all',
    synchronize: false,
  };
}
