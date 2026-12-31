import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { JournalSecurite } from '../../src/modules/security/audit/journal-securite.entity';
import { TypeOrmJournalSecuriteRepository } from '../../src/modules/security/audit/typeorm-journal-securite.repository';
import { RefreshToken } from '../../src/modules/tokens/data-access/refresh-token.entity';
import { TypeOrmRefreshTokenRepository } from '../../src/modules/tokens/data-access/typeorm-refresh-token.repository';
import { CompteLie } from '../../src/modules/users/data-access/entities/compte-lie.entity';
import { FavoriLieu } from '../../src/modules/users/data-access/entities/favori-lieu.entity';
import { Utilisateur } from '../../src/modules/users/data-access/entities/utilisateur.entity';
import { TypeOrmCompteLieRepository } from '../../src/modules/users/data-access/repositories/typeorm-compte-lie.repository';
import { TypeOrmFavoriLieuRepository } from '../../src/modules/users/data-access/repositories/typeorm-favori-lieu.repository';
import { TypeOrmUtilisateurRepository } from '../../src/modules/users/data-access/repositories/typeorm-utilisateur.repository';
import { FavorisService } from '../../src/modules/users/business/favoris.service';
import { ouvrirBaseDeTest } from './base-de-donnees';

describe('Dépôts TypeORM sur PostgreSQL (intégration)', () => {
  let source: DataSource;
  let utilisateurs: TypeOrmUtilisateurRepository;
  let comptes: TypeOrmCompteLieRepository;
  let favoris: TypeOrmFavoriLieuRepository;
  let gestionFavoris: FavorisService;
  let jetons: TypeOrmRefreshTokenRepository;
  let journal: TypeOrmJournalSecuriteRepository;

  beforeAll(async () => {
    source = await ouvrirBaseDeTest();
    utilisateurs = new TypeOrmUtilisateurRepository(
      source.getRepository(Utilisateur),
    );
    comptes = new TypeOrmCompteLieRepository(source.getRepository(CompteLie));
    favoris = new TypeOrmFavoriLieuRepository(
      source.getRepository(FavoriLieu),
    );
    gestionFavoris = new FavorisService(favoris);
    jetons = new TypeOrmRefreshTokenRepository(
      source.getRepository(RefreshToken),
    );
    journal = new TypeOrmJournalSecuriteRepository(
      source.getRepository(JournalSecurite),
    );
  });

  afterAll(async () => {
    await source?.destroy();
  });

  beforeEach(async () => {
    await source.query('TRUNCATE utilisateur CASCADE');
  });

  const nouveau = (email: string | null, telephone: string | null = null) =>
    utilisateurs.creer({
      nom: 'Ndong',
      prenom: 'Aïcha',
      email,
      telephone,
      motDePasseHash: 'h',
      statut: 'EN_ATTENTE',
    });

  it('le schéma correspond aux entités (aucune migration manquante)', async () => {
    const sql = await source.driver.createSchemaBuilder().log();
    expect(sql.upQueries.map((q) => q.query)).toEqual([]);
  });

  it('crée un utilisateur avec les valeurs par défaut et le retrouve par e-mail ou téléphone', async () => {
    const u = await nouveau('a@exemple.cm');
    expect(u).toMatchObject({
      role: 'CONDUCTEUR',
      statut: 'EN_ATTENTE',
      langue: 'fr',
      emailVerifie: false,
    });
    expect((await utilisateurs.trouverParIdentifiant('a@exemple.cm'))?.id).toBe(
      u.id,
    );
    const t = await nouveau(null, '+237690000000');
    expect(
      (await utilisateurs.trouverParIdentifiant('+237690000000'))?.id,
    ).toBe(t.id);
  });

  it('traduit la violation d’unicité en IDENTIFIANT_EXISTANT', async () => {
    await nouveau('a@exemple.cm');
    await expect(nouveau('a@exemple.cm')).rejects.toMatchObject({
      code: 'IDENTIFIANT_EXISTANT',
    });
  });

  it('refuse un compte sans e-mail ni téléphone', async () => {
    await expect(nouveau(null, null)).rejects.toThrow();
  });

  it('charge l’utilisateur d’un compte Google lié', async () => {
    const u = await nouveau('a@exemple.cm');
    await comptes.lier({
      utilisateurId: u.id,
      fournisseur: 'GOOGLE',
      idFournisseur: 'sub-1',
      email: 'a@exemple.cm',
    });

    it('persiste les favoris, les recharge et limite les modifications au propriétaire', async () => {
      const proprietaire = await nouveau('proprietaire@exemple.cm');
      const autreUtilisateur = await nouveau('autre@exemple.cm');
      const favori = await gestionFavoris.ajouter(proprietaire.id, {
        placeId: 'here:place:bonapriso',
        customName: 'Maison',
        name: 'Bonapriso',
        address: 'Douala, Cameroun',
        coordinates: { latitude: 4.03, longitude: 9.7 },
        category: 'quartier',
      });

      const depotRecharge = new TypeOrmFavoriLieuRepository(
        source.getRepository(FavoriLieu),
      );
      const favorisRecharges = await depotRecharge.listerParUtilisateur(
        proprietaire.id,
      );
      expect(favorisRecharges).toHaveLength(1);
      expect(favorisRecharges[0]).toMatchObject({
        id: favori.id,
        placeId: 'here:place:bonapriso',
        customName: 'Maison',
        utilisateurId: proprietaire.id,
        latitude: 4.03,
        longitude: 9.7,
      });
      await expect(
        gestionFavoris.renommer(autreUtilisateur.id, favori.id, 'Volé'),
      ).rejects.toMatchObject({ code: 'FAVORI_INTROUVABLE' });
      await expect(
        gestionFavoris.renommer(proprietaire.id, favori.id, 'Bureau'),
      ).resolves.toMatchObject({ customName: 'Bureau' });
      await expect(
        gestionFavoris.ajouter(proprietaire.id, {
          placeId: 'here:place:bonapriso',
          customName: 'Autre nom',
          name: 'Bonapriso',
          address: 'Douala, Cameroun',
          coordinates: { latitude: 4.03, longitude: 9.7 },
        }),
      ).rejects.toMatchObject({ code: 'FAVORI_DEJA_ENREGISTRE' });
    });
    expect((await comptes.trouver('GOOGLE', 'sub-1'))?.utilisateur?.id).toBe(
      u.id,
    );
    await expect(
      comptes.lier({
        utilisateurId: u.id,
        fournisseur: 'GOOGLE',
        idFournisseur: 'sub-1',
        email: null,
      }),
    ).rejects.toThrow();
  });

  it('ne consomme un jeton qu’une fois, même en concurrence', async () => {
    const u = await nouveau('a@exemple.cm');
    const maintenant = new Date();
    await jetons.creer({
      hash: 'a'.repeat(64),
      utilisateurId: u.id,
      familleId: randomUUID(),
      appareil: 'x',
      expireLe: new Date(maintenant.getTime() + 60_000),
    });
    const resultats = await Promise.all(
      Array.from({ length: 5 }, () =>
        jetons.consommer('a'.repeat(64), maintenant),
      ),
    );
    const gagnants = resultats.filter(Boolean);
    expect(gagnants).toHaveLength(1);
    expect(gagnants[0]).toMatchObject({
      utilisateurId: u.id,
      utilise: true,
      appareil: 'x',
    });
  });

  it('révoque une famille puis supprime les jetons expirés', async () => {
    const u = await nouveau('a@exemple.cm');
    const famille = randomUUID();
    const passe = new Date(Date.now() - 1000);
    await jetons.creer({
      hash: 'b'.repeat(64),
      utilisateurId: u.id,
      familleId: famille,
      appareil: 'x',
      expireLe: new Date(Date.now() + 60_000),
    });
    await jetons.creer({
      hash: 'c'.repeat(64),
      utilisateurId: u.id,
      familleId: randomUUID(),
      appareil: 'y',
      expireLe: passe,
    });
    await jetons.revoquerFamille(famille, new Date());
    expect(await jetons.consommer('b'.repeat(64), new Date())).toBeNull();
    expect(await jetons.supprimerExpires(new Date())).toBe(1);
  });

  it('journal de sécurité : ajout seul (UPDATE et DELETE refusés)', async () => {
    await journal.ajouter({
      evenement: 'CONNEXION_ECHEC',
      identifiantMasque: 'ai•••@exemple.cm',
      ip: '203.0.113.7',
      details: { a: 1 },
    });
    const [ligne] = await source.query('SELECT * FROM journal_securite');
    expect(ligne).toMatchObject({
      evenement: 'CONNEXION_ECHEC',
      details: { a: 1 },
    });
    await expect(
      source.query("UPDATE journal_securite SET ip = '0.0.0.0'"),
    ).rejects.toThrow();
    await expect(
      source.query('DELETE FROM journal_securite'),
    ).rejects.toThrow();
  });

  it('la migration se défait et se rejoue', async () => {
    await source.undoLastMigration({ transaction: 'all' });
    const tables = await source.query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> 'migrations'",
    );
    expect(tables).toEqual([]);
    await source.runMigrations({ transaction: 'all' });
  });
});
