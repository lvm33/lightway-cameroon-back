import { HttpException } from '@nestjs/common';
import type { DataSource, EntityManager } from 'typeorm';
import { AccessTokenEntity } from '../../database/entities/access-token.entity';
import { PasswordResetOperationEntity } from '../../database/entities/password-reset-operation.entity';
import { RefreshTokenEntity } from '../../database/entities/refresh-token.entity';
import { SessionFamilyEntity } from '../../database/entities/session-family.entity';
import { UserEntity } from '../../database/entities/user.entity';
import type { SecurityStorePort } from '../domain/security-store.port';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

describe('SessionService', () => {
  let service: SessionService;
  let manager: {
    save: jest.Mock;
    findOne: jest.Mock;
    findOneBy: jest.Mock;
    find: jest.Mock;
    update: jest.Mock;
    insert: jest.Mock;
  };
  let dataSource: {
    transaction: jest.Mock;
    getRepository: jest.Mock;
  };
  const tokens = { creerJetonAcces: jest.fn() };
  const securityStore = {
    incrementRateLimit: jest.fn(),
    revoquerJetonAcces: jest.fn(),
    jetonAccesRevoque: jest.fn(),
  };

  const utilisateur: UserEntity = {
    id: '00000000-0000-4000-8000-000000000001',
    nom: 'Doe',
    prenom: 'Jean',
    identifiant: 'jean@example.com',
    empreinteMotDePasse: 'empreinte',
    canal: 'EMAIL',
    role: 'CONDUCTEUR',
    statut: 'ACTIF',
    emailVerifie: true,
    consentementLocalisation: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    manager = {
      save: jest.fn(async (entite: unknown) => entite),
      findOne: jest.fn(),
      findOneBy: jest.fn(),
      find: jest.fn(),
      update: jest.fn().mockResolvedValue({ affected: 1 }),
      insert: jest.fn().mockResolvedValue(undefined),
    };
    dataSource = {
      transaction: jest.fn(
        async <T>(operation: (contexte: EntityManager) => Promise<T>) =>
          operation(manager as unknown as EntityManager),
      ),
      getRepository: jest.fn(),
    };
    tokens.creerJetonAcces.mockReturnValue({
      accessToken: 'access-token',
      jti: '00000000-0000-4000-8000-000000000003',
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });
    securityStore.revoquerJetonAcces.mockResolvedValue(undefined);
    securityStore.jetonAccesRevoque.mockResolvedValue(false);

    service = new SessionService(
      dataSource as unknown as DataSource,
      tokens as unknown as TokenService,
      securityStore as SecurityStorePort,
    );
  });

  it('crée une famille durable et ne stocke que le hash du refresh token', async () => {
    const resultat = await service.creerSession(utilisateur, 'navigateur');
    const sauvegardes = manager.save.mock.calls.map(([entite]) => entite);
    const refresh = sauvegardes.find(
      (entite): entite is RefreshTokenEntity =>
        entite instanceof RefreshTokenEntity,
    );

    expect(resultat.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(resultat.accessToken).toBe('access-token');
    expect(
      sauvegardes.some((entite) => entite instanceof SessionFamilyEntity),
    ).toBe(true);
    expect(refresh?.tokenHash).not.toBe(resultat.refreshToken);
    expect(refresh?.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(
      sauvegardes.some((entite) => entite instanceof AccessTokenEntity),
    ).toBe(true);
  });

  it('fait tourner un refresh token valide sans changer sa famille', async () => {
    const famille = new SessionFamilyEntity();
    famille.id = '00000000-0000-4000-8000-000000000002';
    famille.userId = utilisateur.id;
    famille.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    famille.revokedAt = null;
    const ancienJeton = new RefreshTokenEntity();
    ancienJeton.id = '00000000-0000-4000-8000-000000000005';
    ancienJeton.familyId = famille.id;
    ancienJeton.usedAt = null;
    ancienJeton.expiresAt = famille.expiresAt;
    manager.findOne
      .mockResolvedValueOnce(ancienJeton)
      .mockResolvedValueOnce(famille);
    manager.findOneBy.mockResolvedValue(utilisateur);

    const resultat = await service.rafraichir('a'.repeat(43));

    const nouveauxJetons = manager.save.mock.calls
      .map(([entite]) => entite)
      .filter(
        (entite): entite is RefreshTokenEntity =>
          entite instanceof RefreshTokenEntity && entite.id !== ancienJeton.id,
      );

    expect(ancienJeton.usedAt).toBeInstanceOf(Date);
    expect(ancienJeton.replacedByHash).toMatch(/^[a-f0-9]{64}$/);
    expect(nouveauxJetons).toHaveLength(1);
    expect(nouveauxJetons[0].familyId).toBe(famille.id);
    expect(resultat.refreshToken).not.toBe('a'.repeat(43));
    expect(resultat.accessToken).toBe('access-token');
    expect(securityStore.revoquerJetonAcces).not.toHaveBeenCalled();
  });

  it('révoque toute la famille si un refresh token déjà utilisé est rejoué', async () => {
    const famille = new SessionFamilyEntity();
    famille.id = '00000000-0000-4000-8000-000000000002';
    const ancienJeton = new RefreshTokenEntity();
    ancienJeton.familyId = famille.id;
    ancienJeton.usedAt = new Date();
    manager.findOne
      .mockResolvedValueOnce(ancienJeton)
      .mockResolvedValueOnce(famille);
    manager.find.mockResolvedValue([
      {
        jti: '00000000-0000-4000-8000-000000000003',
        expiresAt: new Date(Date.now() + 60_000),
      },
    ]);

    await expect(service.rafraichir('a'.repeat(43))).rejects.toBeInstanceOf(
      HttpException,
    );

    expect(manager.update).toHaveBeenCalledWith(
      SessionFamilyEntity,
      expect.objectContaining({ id: famille.id }),
      expect.objectContaining({ revocationReason: 'REUTILISATION' }),
    );
    expect(securityStore.revoquerJetonAcces).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000003',
      900,
    );
  });

  it('répond sans erreur quand un jeton inconnu est utilisé pour logout', async () => {
    manager.findOne.mockResolvedValue(null);

    await expect(
      service.deconnecter('b'.repeat(43), false),
    ).resolves.toBeUndefined();
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('révoque toutes les familles et leurs jetons d’accès pour un logout global', async () => {
    const famille = new SessionFamilyEntity();
    famille.id = '00000000-0000-4000-8000-000000000002';
    famille.userId = utilisateur.id;
    const refresh = new RefreshTokenEntity();
    refresh.familyId = famille.id;
    manager.findOne.mockResolvedValue(refresh);
    manager.findOneBy.mockResolvedValue(famille);
    manager.find.mockImplementation(async (entity: unknown) => {
      if (entity === SessionFamilyEntity) {
        return [famille];
      }

      return [
        {
          jti: '00000000-0000-4000-8000-000000000003',
          expiresAt: new Date(Date.now() + 60_000),
        },
      ];
    });

    await expect(
      service.deconnecter('a'.repeat(43), true),
    ).resolves.toBeUndefined();

    expect(
      manager.find.mock.calls.some(
        ([entity, options]) =>
          entity === SessionFamilyEntity &&
          (options as { where?: { userId?: string } }).where?.userId ===
            utilisateur.id,
      ),
    ).toBe(true);
    expect(manager.update.mock.calls[0][0]).toBe(SessionFamilyEntity);
    expect(manager.update.mock.calls[0][2]).toMatchObject({
      revocationReason: 'DECONNEXION_GLOBALE',
    });
    expect(securityStore.revoquerJetonAcces).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000003',
      900,
    );
  });

  it('modifie le mot de passe, enregistre le code consommé et révoque les sessions en transaction', async () => {
    manager.findOneBy
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(utilisateur);
    manager.find.mockImplementation(async (entity: unknown) => {
      if (entity === SessionFamilyEntity) {
        return [
          {
            id: '00000000-0000-4000-8000-000000000002',
            userId: utilisateur.id,
          },
        ];
      }

      return [
        {
          jti: '00000000-0000-4000-8000-000000000003',
          expiresAt: new Date(Date.now() + 60_000),
        },
      ];
    });

    await expect(
      service.reinitialiserMotDePasse(
        utilisateur.id,
        '00000000-0000-4000-8000-000000000004',
        'nouvelle-empreinte',
      ),
    ).resolves.toBe(true);

    expect(utilisateur.empreinteMotDePasse).toBe('nouvelle-empreinte');
    expect(manager.insert).toHaveBeenCalledWith(
      PasswordResetOperationEntity,
      expect.objectContaining({
        operationId: '00000000-0000-4000-8000-000000000004',
        userId: utilisateur.id,
      }),
    );
    expect(securityStore.revoquerJetonAcces).toHaveBeenCalledWith(
      '00000000-0000-4000-8000-000000000003',
      900,
    );
  });
});
