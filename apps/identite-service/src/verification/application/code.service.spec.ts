import { CodeService } from './code.service';
import type { CodeStorePort } from '../domain/code.types';

describe('CodeService', () => {
  let stockage: jest.Mocked<CodeStorePort>;
  let service: CodeService;

  const secret = 'secret-de-test-assez-long-pour-les-tests-123';

  beforeEach(() => {
    stockage = {
      enregistrer: jest.fn().mockResolvedValue(undefined),
      verifier: jest.fn().mockResolvedValue('VERIFIE'),
      reserver: jest.fn().mockResolvedValue({
        resultat: 'VERIFIE',
        operationId: '00000000-0000-4000-8000-000000000001',
      }),
      finaliserReservation: jest.fn().mockResolvedValue(true),
      libererReservation: jest.fn().mockResolvedValue(true),
    };

    service = new CodeService(stockage, secret);
  });

  describe('creerCode', () => {
    it('doit générer un code de exactement six chiffres', async () => {
      const resultat = await service.creerCode(
        'utilisateur@example.com',
        'VERIFICATION',
      );

      expect(resultat.code).toMatch(/^\d{6}$/);
    });

    it('doit définir une durée de validité de 600 secondes', async () => {
      const resultat = await service.creerCode(
        'utilisateur@example.com',
        'VERIFICATION',
      );

      expect(resultat.expireDans).toBe(600);
    });

    it('doit enregistrer une empreinte et non le code en clair', async () => {
      const resultat = await service.creerCode(
        'utilisateur@example.com',
        'VERIFICATION',
      );

      expect(stockage.enregistrer).toHaveBeenCalledTimes(1);

      const [cle, empreinte] = stockage.enregistrer.mock.calls[0];

      expect(cle).toContain('verification:code:VERIFICATION:');
      expect(empreinte).not.toBe(resultat.code);
      expect(empreinte).toMatch(/^[a-f0-9]{64}$/);
    });
  });

  describe('verifierCode', () => {
    it('doit transmettre la bonne empreinte au stockage', async () => {
      const resultat = await service.creerCode(
        'utilisateur@example.com',
        'VERIFICATION',
      );

      const [cle, empreinte] = stockage.enregistrer.mock.calls[0];

      await expect(
        service.verifierCode(
          'utilisateur@example.com',
          'VERIFICATION',
          resultat.code,
        ),
      ).resolves.toBe('VERIFIE');

      expect(stockage.verifier).toHaveBeenCalledWith(cle, empreinte);
    });

    it('doit refuser un code qui ne contient pas six chiffres', async () => {
      await expect(
        service.verifierCode('utilisateur@example.com', 'VERIFICATION', '12AB'),
      ).resolves.toBe('INVALIDE');

      expect(stockage.verifier).not.toHaveBeenCalled();
    });

    it('doit isoler les codes selon leur objet', async () => {
      await service.creerCode('utilisateur@example.com', 'VERIFICATION');

      await service.creerCode('utilisateur@example.com', 'SECOND_FACTEUR');

      const premiereCle = stockage.enregistrer.mock.calls[0][0];
      const deuxiemeCle = stockage.enregistrer.mock.calls[1][0];

      expect(premiereCle).not.toBe(deuxiemeCle);
    });

    it('réserve un code de réinitialisation sans le consommer immédiatement', async () => {
      const resultat = await service.reserverCode(
        'utilisateur@example.com',
        'REINITIALISATION',
        '123456',
      );

      expect(resultat).toMatchObject({
        resultat: 'VERIFIE',
        operationId: '00000000-0000-4000-8000-000000000001',
        reservationId: expect.any(String),
      });
      expect(stockage.reserver.mock.calls).toHaveLength(1);
      expect(stockage.reserver.mock.calls[0][0]).toContain(
        'verification:code:REINITIALISATION:',
      );
      expect(stockage.reserver.mock.calls[0][1]).toMatch(/^[a-f0-9]{64}$/);
      expect(stockage.reserver.mock.calls[0][2]).toMatch(
        /^[0-9a-f-]{36}$/,
      );
      expect(stockage.verifier.mock.calls).toHaveLength(0);
    });
  });

  describe('sécurité', () => {
    it('doit refuser un secret de moins de 32 caractères', () => {
      expect(() => new CodeService(stockage, 'secret-trop-court')).toThrow(
        'CODE_HASH_SECRET doit contenir au moins 32 caractères.',
      );
    });
  });
});
