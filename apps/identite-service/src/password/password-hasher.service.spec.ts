
import { PasswordHasherService } from './password-hasher.service';

describe('PasswordHasherService', () => {
  let passwordHasher: PasswordHasherService;

  beforeEach(() => {
    passwordHasher = new PasswordHasherService();
  });

  describe('hash()', () => {
    it('doit générer une empreinte différente du mot de passe', async () => {
      const motDePasse = 'MotDePasseTest2026!';

      const empreinte = await passwordHasher.hash(motDePasse);

      expect(empreinte).not.toBe(motDePasse);
      expect(empreinte).toContain('$argon2id$');
    });
  });

  describe('verify()', () => {
    it('doit accepter le bon mot de passe', async () => {
      const motDePasse = 'MotDePasseTest2026!';
      const empreinte = await passwordHasher.hash(motDePasse);

      const resultat = await passwordHasher.verify(
        motDePasse,
        empreinte,
      );

      expect(resultat).toBe(true);
    });

    it('doit refuser un mauvais mot de passe', async () => {
      const empreinte = await passwordHasher.hash(
        'MotDePasseTest2026!',
      );

      const resultat = await passwordHasher.verify(
        'MauvaisMotDePasse2026!',
        empreinte,
      );

      expect(resultat).toBe(false);
    });
  });

  describe('verifyAgainstFakeHash()', () => {
    it('doit effectuer la vérification avec le faux hash', async () => {
      const resultat = await passwordHasher.verifyAgainstFakeHash(
        'MotDePasseTest2026!',
      );

      expect(resultat).toBe(false);
    });
  });
});
