import { getMetadataArgsStorage } from 'typeorm';
import { CompteLieEntity } from './compte-lie.entity';
import { JournalSecuriteEntity } from './journal-securite.entity';
import { RefreshTokenEntity } from './refresh-token.entity';
import { UtilisateurEntity } from './utilisateur.entity';

describe('identity persistence entities', () => {
  const indices = getMetadataArgsStorage().indices;

  function expectIndex(
    entity: Function,
    name: string,
    columns: string[],
    options: { unique?: boolean; where?: string } = {},
  ): void {
    const index = indices.find(
      (metadata) => metadata.target === entity && metadata.name === name,
    );

    expect(index).toBeDefined();
    expect(index?.columns).toEqual(columns);
    if (options.unique !== undefined) {
      expect(index?.unique).toBe(options.unique);
    }
    if (options.where !== undefined) {
      expect(index?.where).toBe(options.where);
    }
  }

  it('defines unique email and telephone indexes only for supplied identifiers', () => {
    expectIndex(UtilisateurEntity, 'UQ_utilisateur_email', ['email'], {
      unique: true,
      where: '"email" IS NOT NULL',
    });
    expectIndex(UtilisateurEntity, 'UQ_utilisateur_telephone', ['telephone'], {
      unique: true,
      where: '"telephone" IS NOT NULL',
    });
  });

  it('defines identity, refresh-token, and security-journal indexes', () => {
    expectIndex(
      CompteLieEntity,
      'UQ_compte_lie_fournisseur_id',
      ['fournisseur', 'idFournisseur'],
      { unique: true },
    );
    expectIndex(RefreshTokenEntity, 'UQ_refresh_token_hash', ['hash'], {
      unique: true,
    });
    expectIndex(
      JournalSecuriteEntity,
      'IDX_journal_securite_utilisateur_date',
      ['utilisateurId', 'dateHeure'],
    );
  });
});
