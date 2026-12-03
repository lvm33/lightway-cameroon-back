import { DataSource } from 'typeorm';
import { optionsBaseDeDonnees } from '../../src/core/database/database.options';

/**
 * Connexion à la base de test décrite par DATABASE_* (PostgreSQL réel : service de la CI ou
 * conteneur local). Le schéma est recréé par les migrations, jamais par synchronize.
 */
export async function ouvrirBaseDeTest(): Promise<DataSource> {
  const source = new DataSource(
    optionsBaseDeDonnees(
      {
        host: process.env.DATABASE_HOST ?? 'localhost',
        port: Number(process.env.DATABASE_PORT ?? 5432),
        username: process.env.DATABASE_USER ?? 'postgres',
        password: process.env.DATABASE_PASSWORD ?? 'postgres',
        name: process.env.DATABASE_NAME ?? 'lightway_identity_test',
        migrationsRun: false,
      },
      false,
    ),
  );
  await source.initialize();
  await source.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await source.runMigrations({ transaction: 'all' });
  return source;
}
