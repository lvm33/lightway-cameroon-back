import { Test } from '@nestjs/testing';
import { createHash } from 'node:crypto';
import { Role, StatutCompte } from '../domain/models/auth-enums';
import { RefreshToken } from '../domain/models/refresh-token';
import { Utilisateur } from '../domain/models/utilisateur';
import {
  REFRESH_TOKEN_REPOSITORY,
  UTILISATEUR_REPOSITORY,
} from '../infrastructure/persistence/repository-tokens';
import { TokenService } from '../security/token.service';
import { SessionService } from './session.service';
import { JournalSecuriteService } from '../security/journal-securite.service';
import {
  ResultatSecurite,
  TypeEvenementSecurite,
} from '../domain/models/auth-enums';

const user: Utilisateur = {
  id: '39b4ef10-ec7c-4c33-9dc0-b06afba37c08',
  nom: 'Nkom',
  prenom: 'Aline',
  email: 'aline@example.test',
  telephone: null,
  motDePasseHash: 'stored-hash',
  emailVerifie: true,
  telephoneVerifie: false,
  role: Role.CONDUCTEUR,
  statut: StatutCompte.ACTIF,
  langue: 'fr',
  dateCreation: new Date(),
  derniereConnexion: null,
};

const oldToken: RefreshToken = {
  id: 'f46a62ac-0d8c-4451-b655-a2c05b3f779e',
  utilisateurId: user.id,
  hash: 'old-hash',
  familleId: '4c2b9bcf-8611-4492-a90d-1c96e5582603',
  appareil: 'Android',
  adresseIp: '127.0.0.1',
  creeLe: new Date(),
  expireLe: new Date(Date.now() + 60_000),
  utilise: false,
  revoqueLe: null,
};

describe('SessionService', () => {
  const utilisateurs = {
    trouverParId: jest.fn().mockResolvedValue(user),
  };
  const refreshTokens = {
    trouverParHash: jest.fn(),
    enregistrer: jest.fn().mockResolvedValue(undefined),
    rotater: jest.fn(),
    revoquerFamille: jest.fn().mockResolvedValue(undefined),
    revoquerUtilisateur: jest.fn().mockResolvedValue(undefined),
  };
  const tokenService = {
    signAccessToken: jest.fn().mockReturnValue('signed-access-token'),
    accessTokenLifetimeSeconds: 900,
  };
  const journal = {
    enregistrer: jest.fn().mockResolvedValue(undefined),
  };
  let service: SessionService;

  beforeEach(async () => {
    jest.clearAllMocks();
    utilisateurs.trouverParId.mockResolvedValue(user);
    const moduleRef = await Test.createTestingModule({
      providers: [
        SessionService,
        { provide: UTILISATEUR_REPOSITORY, useValue: utilisateurs },
        { provide: REFRESH_TOKEN_REPOSITORY, useValue: refreshTokens },
        { provide: TokenService, useValue: tokenService },
        { provide: JournalSecuriteService, useValue: journal },
      ],
    }).compile();
    service = moduleRef.get(SessionService);
  });

  it('stores only a SHA-256 hash of a random 32-byte refresh token', async () => {
    const result = await service.creerSession(user, 'Pixel 7', '127.0.0.1');
    const saved = refreshTokens.enregistrer.mock.calls[0][0];

    expect(result.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(saved.hash).toBe(
      createHash('sha256').update(result.refreshToken).digest('hex'),
    );
    expect(saved.hash).not.toBe(result.refreshToken);
    expect(saved.familleId).toBeTruthy();
    expect(saved.expireLe.getTime() - saved.creeLe.getTime()).toBe(
      30 * 24 * 60 * 60 * 1000,
    );
    expect(result).toMatchObject({
      accessToken: 'signed-access-token',
      tokenType: 'Bearer',
      expiresIn: 900,
      utilisateur: { id: user.id, role: Role.CONDUCTEUR },
    });
  });

  it('rotates a family token and never stores the presented token itself', async () => {
    refreshTokens.rotater.mockImplementation(
      async (
        _hash: string,
        _now: Date,
        createNext: (current: RefreshToken) => RefreshToken,
      ) => ({
        status: 'rotated',
        refreshToken: createNext(oldToken),
      }),
    );

    const result = await service.rafraichir('presented-opaque-token', '::1');
    const next = refreshTokens.rotater.mock.results[0].value;
    const rotated = await next;

    expect(refreshTokens.rotater).toHaveBeenCalledWith(
      createHash('sha256').update('presented-opaque-token').digest('hex'),
      expect.any(Date),
      expect.any(Function),
    );
    expect(rotated.refreshToken.hash).toBe(
      createHash('sha256').update(result.refreshToken).digest('hex'),
    );
    expect(rotated.refreshToken.familleId).toBe(oldToken.familleId);
    expect(rotated.refreshToken.utilisateurId).toBe(user.id);
    expect(result.refreshToken).not.toBe('presented-opaque-token');
  });

  it('rejects reused refresh tokens and supports idempotent logout', async () => {
    refreshTokens.rotater.mockResolvedValue({ status: 'reused' });
    await expect(
      service.rafraichir('replayed-token', '127.0.0.1'),
    ).rejects.toMatchObject({ problem: { code: 'SESSION_EXPIREE' } });
    expect(journal.enregistrer).toHaveBeenCalledWith(
      expect.objectContaining({
        type: TypeEvenementSecurite.REUTILISATION_JETON,
        adresseIp: '127.0.0.1',
        resultat: ResultatSecurite.ECHEC,
      }),
    );

    refreshTokens.trouverParHash.mockResolvedValue(null);
    await expect(
      service.deconnecter('unknown-token', false),
    ).resolves.toBeUndefined();
    expect(refreshTokens.revoquerFamille).not.toHaveBeenCalled();

    refreshTokens.trouverParHash.mockResolvedValue(oldToken);
    await service.deconnecter('known-token', true);
    expect(refreshTokens.revoquerUtilisateur).toHaveBeenCalledWith(user.id);
  });
});
