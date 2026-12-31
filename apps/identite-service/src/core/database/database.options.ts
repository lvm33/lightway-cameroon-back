import type { DataSourceOptions } from 'typeorm';
import { CompteLie } from '../../modules/users/data-access/entities/compte-lie.entity';
import { FavoriLieu } from '../../modules/users/data-access/entities/favori-lieu.entity';
import { InvitationAdmin } from '../../modules/users/data-access/entities/invitation-admin.entity';
import { Utilisateur } from '../../modules/users/data-access/entities/utilisateur.entity';
import { RefreshToken } from '../../modules/tokens/data-access/refresh-token.entity';
import { JournalSecurite } from '../../modules/security/audit/journal-securite.entity';
import type { DatabaseConfig } from '../config/app-config';
import { SchemaInitial1764720000000 } from './migrations/1764720000000-schema-initial';
import { GestionComptes1764900000000 } from './migrations/1764900000000-gestion-comptes';
import { FavorisLieux1765200000000 } from './migrations/1765200000000-favoris-lieux';
import { SuperAdministrateurUnique1765100000000 } from './migrations/1765100000000-super-administrateur-unique';

/** Listes explicites (pas de motif de fichiers) : le service est empaqueté en un seul fichier. */
export const ENTITES = [
  Utilisateur,
  FavoriLieu,
  CompteLie,
  InvitationAdmin,
  RefreshToken,
  JournalSecurite,
];
export const MIGRATIONS = [
  SchemaInitial1764720000000,
  GestionComptes1764900000000,
  SuperAdministrateurUnique1765100000000,
  FavorisLieux1765200000000,
];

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
