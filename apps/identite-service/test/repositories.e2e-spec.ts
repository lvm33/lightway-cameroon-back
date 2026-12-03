import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import {
  PostgreSqlContainer,
  StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import {
  CompteLieEntity,
  JournalSecuriteEntity,
  RefreshTokenEntity,
  UtilisateurEntity,
} from '../src/database/entities';
import { InitialIdentitySchema1796169233094 } from '../src/database/migrations/1796169233094-initial-identity-schema';
import {
  Fournisseur,
  ResultatSecurite,
  Role,
  StatutCompte,
  TypeEvenementSecurite,
} from '../src/domain/models/auth-enums';
import { RefreshToken } from '../src/domain/models/refresh-token';
import type { CompteLieRepository } from '../src/domain/repositories/compte-lie.repository';
import type { RefreshTokenRepository } from '../src/domain/repositories/refresh-token.repository';
import type { UtilisateurRepository } from '../src/domain/repositories/utilisateur.repository';
import { PersistenceModule } from '../src/infrastructure/persistence/persistence.module';
import { JournalSecuriteService } from '../src/security/journal-securite.service';
import {
  COMPTE_LIE_REPOSITORY,
  REFRESH_TOKEN_REPOSITORY,
  UTILISATEUR_REPOSITORY,
} from '../src/infrastructure/persistence/repository-tokens';

describe('TypeORM repositories (PostgreSQL integration)', () => {
  let postgres!: StartedPostgreSqlContainer;
  let moduleRef!: TestingModule;
  let utilisateurs!: UtilisateurRepository;
  let comptesLies!: CompteLieRepository;
  let refreshTokens!: RefreshTokenRepository;
  let journal!: JournalSecuriteService;
  let dataSource!: DataSource;

  beforeAll(async () => {
    postgres = await new PostgreSqlContainer('postgres:16-alpine').start();
    moduleRef = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: postgres.getHost(),
          port: postgres.getPort(),
          username: postgres.getUsername(),
          password: postgres.getPassword(),
          database: postgres.getDatabase(),
          entities: [
            UtilisateurEntity,
            CompteLieEntity,
            RefreshTokenEntity,
            JournalSecuriteEntity,
          ],
          migrations: [InitialIdentitySchema1796169233094],
          migrationsRun: true,
          synchronize: false,
        }),
        TypeOrmModule.forFeature([JournalSecuriteEntity]),
        PersistenceModule,
      ],
      providers: [JournalSecuriteService],
    }).compile();
    await moduleRef.init();

    utilisateurs = moduleRef.get<UtilisateurRepository>(UTILISATEUR_REPOSITORY);
    comptesLies = moduleRef.get<CompteLieRepository>(COMPTE_LIE_REPOSITORY);
    refreshTokens = moduleRef.get<RefreshTokenRepository>(
      REFRESH_TOKEN_REPOSITORY,
    );
    journal = moduleRef.get(JournalSecuriteService);
    dataSource = moduleRef.get(DataSource);
  }, 120_000);

  afterAll(async () => {
    await moduleRef?.close();
    await postgres?.stop();
  }, 120_000);

  it('creates, finds by email or phone, and updates a user', async () => {
    const user = await utilisateurs.creer({
      nom: 'Nkom',
      prenom: 'Aline',
      email: 'aline@example.test',
      telephone: null,
      motDePasseHash: null,
      emailVerifie: true,
      telephoneVerifie: false,
      role: Role.CONDUCTEUR,
      statut: StatutCompte.ACTIF,
      langue: 'fr',
      derniereConnexion: null,
    });

    expect(
      await utilisateurs.trouverParIdentifiant('aline@example.test'),
    ).toMatchObject({
      id: user.id,
      email: 'aline@example.test',
    });
    expect(await utilisateurs.trouverParId(user.id)).toMatchObject({
      id: user.id,
    });
    expect(
      await utilisateurs.trouverParIdentifiant('inconnu@example.test'),
    ).toBeNull();

    await utilisateurs.mettreAJour({ ...user, nom: 'Nkom-Mvondo' });

    expect(
      await utilisateurs.trouverParIdentifiant('aline@example.test'),
    ).toMatchObject({
      nom: 'Nkom-Mvondo',
    });

    const phoneOnlyUser = await utilisateurs.creer({
      nom: 'Manga',
      prenom: 'Paul',
      email: null,
      telephone: '+237600000001',
      motDePasseHash: null,
      emailVerifie: false,
      telephoneVerifie: true,
      role: Role.CONDUCTEUR,
      statut: StatutCompte.ACTIF,
      langue: 'fr',
      derniereConnexion: null,
    });

    expect(
      await utilisateurs.trouverParIdentifiant('+237600000001'),
    ).toMatchObject({
      id: phoneOnlyUser.id,
      telephone: '+237600000001',
    });
  });

  it('links and finds a Google account', async () => {
    const user = await createUser('google-user@example.test');
    const linkedAccount = await comptesLies.lier(
      user,
      Fournisseur.GOOGLE,
      'google-subject-123',
      'google-user@example.test',
    );

    expect(
      await comptesLies.trouver(Fournisseur.GOOGLE, 'google-subject-123'),
    ).toEqual(linkedAccount);
    expect(
      await comptesLies.trouver(Fournisseur.GOOGLE, 'unknown-subject'),
    ).toBeNull();
  });

  it('enforces unique email, telephone, and provider subject indexes', async () => {
    const duplicateEmail = 'unique-email@example.test';
    await createUser(duplicateEmail);
    await expect(createUser(duplicateEmail)).rejects.toThrow();

    const phoneUser = await utilisateurs.creer({
      nom: 'Phone',
      prenom: 'User',
      email: null,
      telephone: '+237600000099',
      motDePasseHash: null,
      emailVerifie: false,
      telephoneVerifie: true,
      role: Role.CONDUCTEUR,
      statut: StatutCompte.ACTIF,
      langue: 'fr',
      derniereConnexion: null,
    });
    await expect(
      utilisateurs.creer({
        nom: 'Duplicate',
        prenom: 'Phone',
        email: null,
        telephone: phoneUser.telephone,
        motDePasseHash: null,
        emailVerifie: false,
        telephoneVerifie: true,
        role: Role.CONDUCTEUR,
        statut: StatutCompte.ACTIF,
        langue: 'fr',
        derniereConnexion: null,
      }),
    ).rejects.toThrow();

    const firstAccountUser = await createUser('provider-one@example.test');
    const secondAccountUser = await createUser('provider-two@example.test');
    await comptesLies.lier(
      firstAccountUser,
      Fournisseur.GOOGLE,
      'unique-google-subject',
      'provider-one@example.test',
    );
    await expect(
      comptesLies.lier(
        secondAccountUser,
        Fournisseur.GOOGLE,
        'unique-google-subject',
        'provider-two@example.test',
      ),
    ).rejects.toThrow();
  });

  it('finds refresh tokens by hash and revokes their family', async () => {
    const user = await createUser('token-user@example.test');
    const familleId = randomUUID();
    const refreshToken: RefreshToken = {
      id: randomUUID(),
      utilisateurId: user.id,
      hash: 'a'.repeat(64),
      familleId,
      appareil: 'Android',
      adresseIp: '127.0.0.1',
      creeLe: new Date(),
      expireLe: new Date(Date.now() + 60_000),
      utilise: false,
      revoqueLe: null,
    };

    await refreshTokens.enregistrer(refreshToken);
    expect(await refreshTokens.trouverParHash(refreshToken.hash)).toMatchObject(
      {
        id: refreshToken.id,
        familleId,
        revoqueLe: null,
      },
    );

    await refreshTokens.revoquerFamille(familleId);

    const revokedToken = await refreshTokens.trouverParHash(refreshToken.hash);
    expect(revokedToken?.revoqueLe).toBeInstanceOf(Date);
  });

  it('rotates a refresh-token family atomically and revokes it on replay', async () => {
    const user = await createUser('rotation-user@example.test');
    const familleId = randomUUID();
    const oldToken: RefreshToken = {
      id: randomUUID(),
      utilisateurId: user.id,
      hash: 'b'.repeat(64),
      familleId,
      appareil: 'Web',
      adresseIp: '127.0.0.1',
      creeLe: new Date(),
      expireLe: new Date(Date.now() + 60_000),
      utilise: false,
      revoqueLe: null,
    };
    await refreshTokens.enregistrer(oldToken);

    const generated: RefreshToken[] = [];
    const createNext = (current: RefreshToken): RefreshToken => {
      const next: RefreshToken = {
        ...current,
        id: randomUUID(),
        hash: randomUUID().replace(/-/g, '').padEnd(64, 'c'),
        creeLe: new Date(),
        expireLe: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        utilise: false,
        revoqueLe: null,
      };
      generated.push(next);
      return next;
    };

    const [first, replay] = await Promise.all([
      refreshTokens.rotater(oldToken.hash, new Date(), createNext),
      refreshTokens.rotater(oldToken.hash, new Date(), createNext),
    ]);

    expect([first.status, replay.status].sort()).toEqual(['reused', 'rotated']);
    expect(generated).toHaveLength(1);
    const originalAfterRace = await refreshTokens.trouverParHash(oldToken.hash);
    const successorAfterRace = await refreshTokens.trouverParHash(
      generated[0].hash,
    );
    expect(originalAfterRace).toMatchObject({
      utilise: true,
      revoqueLe: expect.any(Date),
    });
    expect(successorAfterRace?.revoqueLe).toBeInstanceOf(Date);
  });

  it('revokes every refresh token belonging to a user', async () => {
    const user = await createUser('revoke-user@example.test');
    const first = createRefreshToken(user.id, randomUUID(), 'c'.repeat(64));
    const second = createRefreshToken(user.id, randomUUID(), 'd'.repeat(64));
    await refreshTokens.enregistrer(first);
    await refreshTokens.enregistrer(second);

    await refreshTokens.revoquerUtilisateur(user.id);

    expect(
      (await refreshTokens.trouverParHash(first.hash))?.revoqueLe,
    ).toBeInstanceOf(Date);
    expect(
      (await refreshTokens.trouverParHash(second.hash))?.revoqueLe,
    ).toBeInstanceOf(Date);
  });

  it('appends a security journal entry without a mutation API', async () => {
    const identifier = `audit-${randomUUID()}@example.test`;
    await journal.enregistrer({
      type: TypeEvenementSecurite.CONNEXION_ECHEC,
      utilisateurId: null,
      identifiantSaisi: identifier,
      adresseIp: '192.0.2.20',
      agentUtilisateur: 'integration-test',
      resultat: ResultatSecurite.ECHEC,
    });

    const saved = await dataSource
      .getRepository(JournalSecuriteEntity)
      .findOneBy({ identifiantSaisi: identifier });
    expect(saved).toMatchObject({
      identifiantSaisi: identifier,
      type: TypeEvenementSecurite.CONNEXION_ECHEC,
      resultat: ResultatSecurite.ECHEC,
    });
    expect(saved).not.toHaveProperty('motDePasse');
    expect(saved).not.toHaveProperty('code');
    expect(saved).not.toHaveProperty('jeton');
  });

  function createRefreshToken(
    utilisateurId: string,
    familleId: string,
    hash: string,
  ): RefreshToken {
    return {
      id: randomUUID(),
      utilisateurId,
      hash,
      familleId,
      appareil: 'Web',
      adresseIp: '127.0.0.1',
      creeLe: new Date(),
      expireLe: new Date(Date.now() + 60_000),
      utilise: false,
      revoqueLe: null,
    };
  }

  async function createUser(email: string) {
    return utilisateurs.creer({
      nom: 'Test',
      prenom: 'User',
      email,
      telephone: null,
      motDePasseHash: null,
      emailVerifie: true,
      telephoneVerifie: false,
      role: Role.CONDUCTEUR,
      statut: StatutCompte.ACTIF,
      langue: 'fr',
      derniereConnexion: null,
    });
  }
});
