import { HttpException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CodeService } from '../../verification/application/code.service';
import { NotificationService } from '../../notifications/application/notification.service';
import { PasswordHasherService } from '../../password/password-hasher.service';
import { UserEntity } from '../../database/entities/user.entity';
import { UsersRepository } from '../infrastructure/users.repository';
import { SessionService } from './session.service';
import type { SecurityStorePort } from '../domain/security-store.port';

describe('AuthService', () => {
  let service: AuthService;

  const codes = {
    creerCode: jest.fn(),
    verifierCode: jest.fn(),
    reserverCode: jest.fn(),
    finaliserReservation: jest.fn(),
    libererReservation: jest.fn(),
  };
  const notifications = { envoyerCode: jest.fn() };
  const hasher = {
    hash: jest.fn(),
    verify: jest.fn(),
    verifyAgainstFakeHash: jest.fn(),
  };
  const utilisateurs = {
    chercherParIdentifiant: jest.fn(),
    chercherParId: jest.fn(),
    enregistrer: jest.fn(),
  };
  const sessions = {
    creerSession: jest.fn(),
    rafraichir: jest.fn(),
    deconnecter: jest.fn(),
    operationReinitialisationUtilisee: jest.fn(),
    reinitialiserMotDePasse: jest.fn(),
  };
  const securityStore = {
    incrementRateLimit: jest.fn(),
    revoquerJetonAcces: jest.fn(),
    jetonAccesRevoque: jest.fn(),
  };

  const utilisateurTest = Object.assign(new UserEntity(), {
    id: '00000000-0000-4000-8000-000000000001',
    nom: 'Doe',
    prenom: 'Jean',
    identifiant: 'jean@example.com',
    empreinteMotDePasse: 'empreinte-test',
    canal: 'EMAIL',
    role: 'CONDUCTEUR',
    statut: 'ACTIF',
    emailVerifie: true,
    consentementLocalisation: true,
    createdAt: new Date('2026-01-01T00:00:00Z'),
  });

  function creerUtilisateur(changements: Partial<UserEntity>): UserEntity {
    return Object.assign(new UserEntity(), utilisateurTest, changements);
  }

  const dtoConnexion = {
    identifiant: 'jean@example.com',
    motDePasse: 'MotDePasse123',
    appareil: 'telephone-test',
  };

  const jetonsSession = {
    accessToken: 'access-token',
    tokenType: 'Bearer' as const,
    expiresIn: 900,
    utilisateur: {
      id: utilisateurTest.id,
      nom: utilisateurTest.nom,
      prenom: utilisateurTest.prenom,
      role: utilisateurTest.role,
      emailVerifie: utilisateurTest.emailVerifie,
    },
    refreshToken: 'a'.repeat(43),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    utilisateurs.chercherParIdentifiant.mockResolvedValue(null);
    utilisateurs.chercherParId.mockResolvedValue(null);
    utilisateurs.enregistrer.mockImplementation(
      async (utilisateur: UserEntity) => utilisateur,
    );
    codes.creerCode.mockResolvedValue({ code: '123456', expireDans: 600 });
    codes.verifierCode.mockResolvedValue('VERIFIE');
    codes.reserverCode.mockResolvedValue({
      resultat: 'VERIFIE',
      operationId: '00000000-0000-4000-8000-000000000010',
      reservationId: '00000000-0000-4000-8000-000000000011',
    });
    codes.finaliserReservation.mockResolvedValue(true);
    codes.libererReservation.mockResolvedValue(true);
    notifications.envoyerCode.mockResolvedValue(undefined);
    hasher.hash.mockResolvedValue('empreinte-nouvelle');
    hasher.verify.mockResolvedValue(true);
    hasher.verifyAgainstFakeHash.mockResolvedValue(false);
    sessions.creerSession.mockResolvedValue(jetonsSession);
    sessions.operationReinitialisationUtilisee.mockResolvedValue(false);
    sessions.reinitialiserMotDePasse.mockResolvedValue(true);
    securityStore.incrementRateLimit.mockResolvedValue(1);

    service = new AuthService(
      codes as unknown as CodeService,
      notifications as unknown as NotificationService,
      hasher as unknown as PasswordHasherService,
      utilisateurs as unknown as UsersRepository,
      sessions as unknown as SessionService,
      securityStore as SecurityStorePort,
    );
  });

  async function capturerErreur(
    promise: Promise<unknown>,
  ): Promise<{ status: number; response: string | object }> {
    try {
      await promise;
      throw new Error('Une erreur était attendue.');
    } catch (erreur) {
      if (!(erreur instanceof HttpException)) {
        throw erreur;
      }

      return {
        status: erreur.getStatus(),
        response: erreur.getResponse(),
      };
    }
  }

  it('rejette les données de connexion invalides', async () => {
    const erreur = await capturerErreur(service.connecter({}, '192.168.1.1'));

    expect(erreur.status).toBe(400);
  });

  it('utilise le même message pour un identifiant inconnu et un mauvais mot de passe', async () => {
    utilisateurs.chercherParIdentifiant.mockImplementation(
      async (identifiant: string) =>
        identifiant === utilisateurTest.identifiant ? utilisateurTest : null,
    );
    hasher.verify.mockResolvedValue(false);

    const erreurMotDePasse = await capturerErreur(
      service.connecter(dtoConnexion, '192.168.1.1'),
    );
    const erreurIdentifiant = await capturerErreur(
      service.connecter(
        { ...dtoConnexion, identifiant: 'inconnu@example.com' },
        '192.168.1.2',
      ),
    );

    expect(erreurMotDePasse.status).toBe(401);
    expect(erreurIdentifiant.status).toBe(401);
    expect(erreurMotDePasse.response).toEqual(erreurIdentifiant.response);
    expect(erreurMotDePasse.response).toMatchObject({
      code: 'IDENTIFIANTS_INCORRECTS',
      message: 'Identifiant ou mot de passe incorrect.',
    });
    expect(hasher.verify).toHaveBeenCalledTimes(1);
    expect(hasher.verifyAgainstFakeHash).toHaveBeenCalledTimes(1);
  });

  it('refuse les comptes non vérifiés et suspendus après vérification du mot de passe', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(
      creerUtilisateur({ statut: 'EN_ATTENTE' }),
    );

    const nonVerifie = await capturerErreur(
      service.connecter(dtoConnexion, '192.168.1.3'),
    );

    utilisateurs.chercherParIdentifiant.mockResolvedValue(
      creerUtilisateur({ statut: 'SUSPENDU' }),
    );
    const suspendu = await capturerErreur(
      service.connecter(dtoConnexion, '192.168.1.4'),
    );

    expect(nonVerifie.status).toBe(403);
    expect(nonVerifie.response).toMatchObject({ code: 'COMPTE_NON_VERIFIE' });
    expect(suspendu.status).toBe(403);
    expect(suspendu.response).toMatchObject({ code: 'COMPTE_SUSPENDU' });
  });

  it('demande le second facteur par e-mail sans émettre de session admin avant validation', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(
      creerUtilisateur({ role: 'ADMINISTRATEUR' }),
    );

    const resultat = await service.connecter(dtoConnexion, '192.168.1.5');

    expect(resultat).toEqual({
      secondFacteurRequis: true,
      canal: 'EMAIL',
    });
    expect(codes.creerCode).toHaveBeenCalledWith(
      'jean@example.com',
      'SECOND_FACTEUR',
    );
    expect(notifications.envoyerCode).toHaveBeenCalledWith(
      expect.objectContaining({
        destinataire: 'jean@example.com',
        canal: 'EMAIL',
        code: '123456',
        objet: 'SECOND_FACTEUR',
      }),
    );
    expect(sessions.creerSession).not.toHaveBeenCalled();
  });

  it('émet une session admin uniquement après validation du code', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(
      creerUtilisateur({ role: 'ADMINISTRATEUR' }),
    );

    const resultat = await service.validerSecondFacteur({
      identifiant: 'JEAN@example.com',
      code: '123456',
      appareil: 'telephone-test',
    });

    expect(codes.verifierCode).toHaveBeenCalledWith(
      'jean@example.com',
      'SECOND_FACTEUR',
      '123456',
    );
    expect(sessions.creerSession).toHaveBeenCalledWith(
      expect.objectContaining({ role: 'ADMINISTRATEUR' }),
      'telephone-test',
    );
    expect(resultat).toEqual(jetonsSession);
  });

  it('ne crée pas de session admin lorsque le code est invalide', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(
      creerUtilisateur({ role: 'ADMINISTRATEUR' }),
    );
    codes.verifierCode.mockResolvedValue('INVALIDE');

    const erreur = await capturerErreur(
      service.validerSecondFacteur({
        identifiant: 'jean@example.com',
        code: '123456',
        appareil: 'telephone-test',
      }),
    );

    expect(erreur.status).toBe(400);
    expect(sessions.creerSession).not.toHaveBeenCalled();
  });

  it('refuse un code de second facteur expiré sans créer de session', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(
      creerUtilisateur({ role: 'ADMINISTRATEUR' }),
    );
    codes.verifierCode.mockResolvedValue('EXPIRE');

    const erreur = await capturerErreur(
      service.validerSecondFacteur({
        identifiant: 'jean@example.com',
        code: '123456',
        appareil: 'telephone-test',
      }),
    );

    expect(erreur.status).toBe(410);
    expect(erreur.response).toMatchObject({ code: 'CODE_EXPIRE' });
    expect(sessions.creerSession).not.toHaveBeenCalled();
  });

  it('retourne une session durable pour un conducteur actif', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(utilisateurTest);

    await expect(
      service.connecter(dtoConnexion, '192.168.1.7'),
    ).resolves.toEqual(jetonsSession);
    expect(sessions.creerSession).toHaveBeenCalledWith(
      utilisateurTest,
      'telephone-test',
    );
  });

  it('répond de façon générique quand le compte de réinitialisation est absent ou limité', async () => {
    await expect(
      service.demanderReinitialisation({ identifiant: 'inconnu@example.com' }),
    ).resolves.toBeUndefined();
    expect(codes.creerCode).not.toHaveBeenCalled();

    securityStore.incrementRateLimit.mockResolvedValue(4);
    utilisateurs.chercherParIdentifiant.mockResolvedValue(utilisateurTest);

    await expect(
      service.demanderReinitialisation({ identifiant: 'jean@example.com' }),
    ).resolves.toBeUndefined();
    expect(codes.creerCode).not.toHaveBeenCalled();
    expect(notifications.envoyerCode).not.toHaveBeenCalled();
  });

  it('envoie un code de réinitialisation sans exposer l’identifiant dans le résultat', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(utilisateurTest);

    await expect(
      service.demanderReinitialisation({
        identifiant: 'JEAN@example.com',
      }),
    ).resolves.toBeUndefined();
    expect(codes.creerCode).toHaveBeenCalledWith(
      'jean@example.com',
      'REINITIALISATION',
    );
    expect(notifications.envoyerCode).toHaveBeenCalledWith(
      expect.objectContaining({
        destinataire: 'jean@example.com',
        objet: 'REINITIALISATION',
      }),
    );
  });

  it('réserve le code et met à jour le mot de passe avant de consommer le code', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(utilisateurTest);

    await expect(
      service.reinitialiserMotDePasse({
        identifiant: 'jean@example.com',
        code: '123456',
        nouveauMotDePasse: 'NouveauMotDePasse123',
      }),
    ).resolves.toBeUndefined();

    expect(codes.reserverCode).toHaveBeenCalledWith(
      'jean@example.com',
      'REINITIALISATION',
      '123456',
    );
    expect(sessions.reinitialiserMotDePasse).toHaveBeenCalledWith(
      utilisateurTest.id,
      '00000000-0000-4000-8000-000000000010',
      'empreinte-nouvelle',
    );
    expect(codes.finaliserReservation).toHaveBeenCalledWith(
      'jean@example.com',
      'REINITIALISATION',
      '00000000-0000-4000-8000-000000000010',
      '00000000-0000-4000-8000-000000000011',
    );
    expect(
      sessions.reinitialiserMotDePasse.mock.invocationCallOrder[0],
    ).toBeLessThan(codes.finaliserReservation.mock.invocationCallOrder[0]);
  });

  it('libère la réservation du code si la transaction du mot de passe échoue', async () => {
    utilisateurs.chercherParIdentifiant.mockResolvedValue(utilisateurTest);
    sessions.reinitialiserMotDePasse.mockRejectedValue(
      new Error('PostgreSQL indisponible'),
    );

    await expect(
      service.reinitialiserMotDePasse({
        identifiant: 'jean@example.com',
        code: '123456',
        nouveauMotDePasse: 'NouveauMotDePasse123',
      }),
    ).rejects.toThrow('PostgreSQL indisponible');

    expect(codes.libererReservation).toHaveBeenCalledWith(
      'jean@example.com',
      'REINITIALISATION',
      '00000000-0000-4000-8000-000000000011',
    );
    expect(codes.finaliserReservation).not.toHaveBeenCalled();
  });

  it('refuse un nouveau mot de passe faible avant de réserver le code', async () => {
    const erreur = await capturerErreur(
      service.reinitialiserMotDePasse({
        identifiant: 'jean@example.com',
        code: '123456',
        nouveauMotDePasse: 'faible',
      }),
    );

    expect(erreur.status).toBe(400);
    expect(erreur.response).toMatchObject({
      code: 'MOT_DE_PASSE_FAIBLE',
    });
    expect(codes.reserverCode).not.toHaveBeenCalled();
  });
});
