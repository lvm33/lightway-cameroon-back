import { creerContexte } from '../../../../test/doubles/contexte';
import { SEUIL_ECHECS } from '../../security/rate-limit/limiteur-tentatives.service';
import { QUOTA_SECOND_FACTEUR } from './auth.service';
import { FLUX_UTILISATEURS } from '../../../core/events/event-publisher';

const IP = '203.0.113.7';
const MDP = 'MotDePasse2026';
const INSCRIPTION = {
  nom: 'Ndong',
  prenom: 'Aïcha',
  identifiant: ' Aicha.Ndong@Exemple.cm ',
  motDePasse: MDP,
  consentementLocalisation: true,
};
const EMAIL = 'aicha.ndong@exemple.cm';

type Ctx = Awaited<ReturnType<typeof creerContexte>>;

async function compteActif(ctx: Ctx) {
  await ctx.auth.inscrire(INSCRIPTION, IP);
  const code = ctx.notifications.dernierCode(EMAIL, 'VERIFICATION');
  return ctx.auth.verifierCompte(
    { identifiant: EMAIL, code, appareil: 'Pixel 7' },
    IP,
  );
}

async function administrateur(
  ctx: Ctx,
  statut: 'ACTIF' | 'EN_ATTENTE' = 'ACTIF',
) {
  const { utilisateur } = await compteActif(ctx);
  return ctx.utilisateurs.enregistrer(
    Object.assign(utilisateur, { role: 'ADMINISTRATEUR', statut }),
  );
}

describe('AuthService', () => {
  let ctx: Ctx;
  beforeEach(async () => {
    ctx = await creerContexte();
  });

  describe('A1 — inscription', () => {
    it('crée un compte EN_ATTENTE avec mot de passe haché et envoie le code par e-mail', async () => {
      expect(await ctx.auth.inscrire(INSCRIPTION, IP)).toEqual({
        canal: 'EMAIL',
      });
      const u = await ctx.utilisateurs.trouverParIdentifiant(EMAIL);
      expect(u).toMatchObject({
        statut: 'EN_ATTENTE',
        role: 'CONDUCTEUR',
        consentementLocalisation: true,
      });
      expect(u?.motDePasseHash).toMatch(/^\$argon2id\$/);
      expect(u?.conditionsAccepteesLe).toBeInstanceOf(Date);
      expect(ctx.journalRepo.entrees[0]).toMatchObject({
        evenement: 'INSCRIPTION',
        identifiantMasque: 'ai•••@exemple.cm',
      });
    });

    it('envoie le code par SMS pour un numéro de téléphone', async () => {
      expect(
        await ctx.auth.inscrire(
          { ...INSCRIPTION, identifiant: '+237 690 00 00 00' },
          IP,
        ),
      ).toEqual({ canal: 'SMS' });
      expect(ctx.notifications.envois[0]).toMatchObject({
        destinataire: '+237690000000',
        canal: 'SMS',
      });
    });

    it('envoie le code dans la langue choisie, en français par défaut', async () => {
      await ctx.auth.inscrire(INSCRIPTION, IP);
      await ctx.auth.inscrire(
        { ...INSCRIPTION, identifiant: '+237 690 00 00 01', langue: 'en' },
        IP,
      );
      expect(ctx.notifications.envois.map((e) => e.langue)).toEqual([
        'fr',
        'en',
      ]);
      const anglophone =
        await ctx.utilisateurs.trouverParIdentifiant('+237690000001');
      expect(anglophone?.langue).toBe('en');
    });

    it('refuse un identifiant déjà utilisé (409)', async () => {
      await ctx.auth.inscrire(INSCRIPTION, IP);
      await expect(ctx.auth.inscrire(INSCRIPTION, IP)).rejects.toMatchObject({
        code: 'IDENTIFIANT_EXISTANT',
        status: 409,
      });
    });

    it('limite à 10 inscriptions par heure et par adresse IP', async () => {
      for (let i = 0; i < 10; i++)
        await ctx.auth.inscrire(
          { ...INSCRIPTION, identifiant: `u${i}@exemple.cm` },
          IP,
        );
      await expect(
        ctx.auth.inscrire(
          { ...INSCRIPTION, identifiant: 'u10@exemple.cm' },
          IP,
        ),
      ).rejects.toMatchObject({
        code: 'TROP_DE_TENTATIVES',
      });
    });
  });

  describe('A2 — vérification', () => {
    it('active le compte, publie utilisateur.cree et connecte', async () => {
      const { jetons, utilisateur } = await compteActif(ctx);
      expect(utilisateur).toMatchObject({
        statut: 'ACTIF',
        emailVerifie: true,
      });
      expect(jetons.accessToken).toBeTruthy();
      const flux = await ctx.redisClient.xrange(FLUX_UTILISATEURS, '-', '+');
      expect(flux[0][1]).toEqual(
        expect.arrayContaining([
          'type',
          'utilisateur.cree',
          'utilisateurId',
          utilisateur.id,
        ]),
      );
    });

    it('refuse un code incorrect', async () => {
      await ctx.auth.inscrire(INSCRIPTION, IP);
      const code = ctx.notifications.dernierCode(EMAIL, 'VERIFICATION');
      const faux = code === '123456' ? '654321' : '123456';
      await expect(
        ctx.auth.verifierCompte(
          { identifiant: EMAIL, code: faux, appareil: 'x' },
          IP,
        ),
      ).rejects.toMatchObject({
        code: 'CODE_INVALIDE',
      });
    });

    it('renvoie un code sans révéler si le compte existe', async () => {
      await expect(
        ctx.auth.renvoyerCode('inconnu@exemple.cm'),
      ).resolves.toBeUndefined();
      await ctx.auth.inscrire(INSCRIPTION, IP);
      await ctx.auth.renvoyerCode(EMAIL);
      expect(
        ctx.notifications.envois.filter((n) => n.objet === 'VERIFICATION'),
      ).toHaveLength(2);
    });
  });

  describe('A3 — connexion', () => {
    it('connecte un conducteur et journalise la connexion', async () => {
      await compteActif(ctx);
      const r = await ctx.auth.connecter(
        { identifiant: EMAIL, motDePasse: MDP, appareil: 'x' },
        IP,
      );
      expect(r.type).toBe('connecte');
      expect(ctx.journalRepo.evenements()).toContain('CONNEXION_REUSSIE');
    });

    it('répond IDENTIFIANTS_INCORRECTS que le compte existe ou non', async () => {
      await compteActif(ctx);
      for (const identifiant of [EMAIL, 'personne@exemple.cm'])
        await expect(
          ctx.auth.connecter(
            { identifiant, motDePasse: 'mauvais', appareil: 'x' },
            IP,
          ),
        ).rejects.toMatchObject({
          code: 'IDENTIFIANTS_INCORRECTS',
          status: 401,
        });
    });

    it('refuse un compte non vérifié (403) après contrôle du mot de passe', async () => {
      await ctx.auth.inscrire(INSCRIPTION, IP);
      await expect(
        ctx.auth.connecter(
          { identifiant: EMAIL, motDePasse: MDP, appareil: 'x' },
          IP,
        ),
      ).rejects.toMatchObject({
        code: 'COMPTE_NON_VERIFIE',
      });
    });

    it('refuse un compte suspendu (403)', async () => {
      const { utilisateur } = await compteActif(ctx);
      await ctx.utilisateurs.enregistrer(
        Object.assign(utilisateur, { statut: 'SUSPENDU' }),
      );
      await expect(
        ctx.auth.connecter(
          { identifiant: EMAIL, motDePasse: MDP, appareil: 'x' },
          IP,
        ),
      ).rejects.toMatchObject({
        code: 'COMPTE_SUSPENDU',
      });
    });

    it(`verrouille après ${SEUIL_ECHECS} échecs en 15 minutes, même avec le bon mot de passe`, async () => {
      await compteActif(ctx);
      for (let i = 0; i < SEUIL_ECHECS; i++)
        await expect(
          ctx.auth.connecter(
            { identifiant: EMAIL, motDePasse: 'mauvais', appareil: 'x' },
            `10.0.0.${i}`,
          ),
        ).rejects.toMatchObject({
          code: 'IDENTIFIANTS_INCORRECTS',
        });
      await expect(
        ctx.auth.connecter(
          { identifiant: EMAIL, motDePasse: MDP, appareil: 'x' },
          '10.0.1.1',
        ),
      ).rejects.toMatchObject({
        code: 'TROP_DE_TENTATIVES',
        status: 429,
      });
      expect(ctx.journalRepo.evenements()).toContain('VERROUILLAGE');
    });

    it('exige un second facteur par e-mail pour un administrateur', async () => {
      const { utilisateur } = await compteActif(ctx);
      await ctx.utilisateurs.enregistrer(
        Object.assign(utilisateur, { role: 'ADMINISTRATEUR' }),
      );
      const r = await ctx.auth.connecter(
        { identifiant: EMAIL, motDePasse: MDP, appareil: 'x' },
        IP,
      );
      expect(r).toEqual({ type: 'second-facteur', canal: 'EMAIL' });

      const code = ctx.notifications.dernierCode(EMAIL, 'SECOND_FACTEUR');
      const { jetons } = await ctx.auth.validerSecondFacteur(
        { identifiant: EMAIL, code, appareil: 'x' },
        IP,
      );
      await expect(
        ctx.tokens.verifierAcces(jetons.accessToken),
      ).resolves.toMatchObject({ role: 'ADMINISTRATEUR' });
    });

    it('refuse le second facteur pour un conducteur', async () => {
      await compteActif(ctx);
      await expect(
        ctx.auth.validerSecondFacteur(
          { identifiant: EMAIL, code: '123456', appareil: 'x' },
          IP,
        ),
      ).rejects.toMatchObject({
        code: 'CODE_INVALIDE',
      });
    });
  });

  describe('A3 — second facteur, protections', () => {
    const connecter = (ctx: Ctx) =>
      ctx.auth.connecter(
        { identifiant: EMAIL, motDePasse: MDP, appareil: 'x' },
        IP,
      );
    const valider = (ctx: Ctx, code: string) =>
      ctx.auth.validerSecondFacteur(
        { identifiant: EMAIL, code, appareil: 'x' },
        IP,
      );

    it('limite à 5 codes par heure et par administrateur', async () => {
      await administrateur(ctx);
      for (let i = 0; i < QUOTA_SECOND_FACTEUR.limite; i++)
        await connecter(ctx);
      await expect(connecter(ctx)).rejects.toMatchObject({
        code: 'TROP_DE_TENTATIVES',
        status: 429,
      });
      // Le dernier code envoyé reste utilisable, et la connexion rend le quota.
      await valider(
        ctx,
        ctx.notifications.dernierCode(EMAIL, 'SECOND_FACTEUR'),
      );
      await expect(connecter(ctx)).resolves.toMatchObject({
        type: 'second-facteur',
      });
    });

    it('journalise un code refusé, sans écrire le code', async () => {
      await administrateur(ctx);
      await connecter(ctx);
      const bon = ctx.notifications.dernierCode(EMAIL, 'SECOND_FACTEUR');
      const faux = bon === '000000' ? '111111' : '000000';
      await expect(valider(ctx, faux)).rejects.toMatchObject({
        code: 'CODE_INVALIDE',
      });
      const entree = ctx.journalRepo.entrees.at(-1);
      expect(entree).toMatchObject({ evenement: 'SECOND_FACTEUR_ECHEC' });
      expect(JSON.stringify(entree)).not.toContain(faux);
    });

    it('un administrateur invité ne peut pas s’activer avec un code de vérification', async () => {
      await administrateur(ctx, 'EN_ATTENTE');
      const envois = ctx.notifications.envois.length;
      await ctx.auth.renvoyerCode(EMAIL);
      expect(ctx.notifications.envois).toHaveLength(envois);
      await expect(
        ctx.auth.verifierCompte(
          { identifiant: EMAIL, code: '123456', appareil: 'x' },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'CODE_INVALIDE' });
    });
  });

  describe('A4 — Google', () => {
    const profil = {
      id: 'google-sub-1',
      email: EMAIL,
      emailVerifie: true,
      prenom: 'Aïcha',
      nom: 'Ndong',
    };

    /** Connexion Google d'un conducteur : la session est ouverte. */
    async function session(donnees: {
      idToken: string;
      appareil: string;
      langue?: 'fr' | 'en';
    }) {
      const r = await ctx.auth.connecterAvecGoogle(donnees, IP);
      if (r.type !== 'connecte') throw new Error('second facteur inattendu');
      return r;
    }

    it('crée un compte ACTIF sans mot de passe, puis reconnecte le compte lié', async () => {
      ctx.google.jetons.set('jeton-1', profil);
      const premier = await session({ idToken: 'jeton-1', appareil: 'x' });
      expect(premier.cree).toBe(true);
      expect(premier.utilisateur).toMatchObject({
        statut: 'ACTIF',
        emailVerifie: true,
        motDePasseHash: null,
      });
      const second = await session({ idToken: 'jeton-1', appareil: 'x' });
      expect(second.cree).toBe(false);
      expect(second.utilisateur.id).toBe(premier.utilisateur.id);
    });

    it('crée le compte dans la langue demandée sans changer celle d’un compte existant', async () => {
      ctx.google.jetons.set('jeton-en', profil);
      const cree = await session({
        idToken: 'jeton-en',
        appareil: 'x',
        langue: 'en',
      });
      expect(cree.utilisateur.langue).toBe('en');
      const reconnecte = await session({
        idToken: 'jeton-en',
        appareil: 'x',
        langue: 'fr',
      });
      expect(reconnecte.utilisateur.langue).toBe('en');
    });

    it('refuse une adresse non vérifiée par Google', async () => {
      ctx.google.jetons.set('jeton-2', { ...profil, emailVerifie: false });
      await expect(
        ctx.auth.connecterAvecGoogle({ idToken: 'jeton-2', appareil: 'x' }, IP),
      ).rejects.toMatchObject({
        code: 'JETON_GOOGLE_INVALIDE',
      });
      await expect(
        ctx.auth.connecterAvecGoogle({ idToken: 'inconnu', appareil: 'x' }, IP),
      ).rejects.toMatchObject({
        code: 'JETON_GOOGLE_INVALIDE',
      });
    });

    it('lie un compte existant non vérifié et supprime son mot de passe (pré-piratage)', async () => {
      await ctx.auth.inscrire(INSCRIPTION, IP);
      ctx.google.jetons.set('jeton-3', profil);
      const r = await session({ idToken: 'jeton-3', appareil: 'x' });
      expect(r.cree).toBe(false);
      expect(r.utilisateur).toMatchObject({
        statut: 'ACTIF',
        emailVerifie: true,
        motDePasseHash: null,
      });
      expect(ctx.comptesLies.lignes).toHaveLength(1);
      expect(ctx.journalRepo.evenements()).toContain('COMPTE_GOOGLE_LIE');
    });

    it('lie un compte vérifié en gardant son mot de passe', async () => {
      await compteActif(ctx);
      ctx.google.jetons.set('jeton-4', profil);
      await ctx.auth.connecterAvecGoogle(
        { idToken: 'jeton-4', appareil: 'x' },
        IP,
      );
      const r = await ctx.auth.connecter(
        { identifiant: EMAIL, motDePasse: MDP, appareil: 'x' },
        IP,
      );
      expect(r.type).toBe('connecte');
    });

    it('refuse un compte suspendu', async () => {
      const { utilisateur } = await compteActif(ctx);
      await ctx.utilisateurs.enregistrer(
        Object.assign(utilisateur, { statut: 'SUSPENDU' }),
      );
      ctx.google.jetons.set('jeton-5', profil);
      await expect(
        ctx.auth.connecterAvecGoogle({ idToken: 'jeton-5', appareil: 'x' }, IP),
      ).rejects.toMatchObject({
        code: 'COMPTE_SUSPENDU',
      });
    });

    it('exige le second facteur d’un administrateur, compte Google déjà lié ou non', async () => {
      await administrateur(ctx);
      ctx.google.jetons.set('jeton-admin', profil);
      for (const _ of ['liaison', 'compte lié']) {
        const r = await ctx.auth.connecterAvecGoogle(
          { idToken: 'jeton-admin', appareil: 'x' },
          IP,
        );
        expect(r).toEqual({ type: 'second-facteur', canal: 'EMAIL' });
        const code = ctx.notifications.dernierCode(EMAIL, 'SECOND_FACTEUR');
        await expect(
          ctx.auth.validerSecondFacteur(
            { identifiant: EMAIL, code, appareil: 'x' },
            IP,
          ),
        ).resolves.toHaveProperty('jetons');
      }
      expect(ctx.comptesLies.lignes).toHaveLength(1);
    });

    it('n’active pas un administrateur invité, qui doit suivre son lien', async () => {
      const { id } = await administrateur(ctx, 'EN_ATTENTE');
      ctx.google.jetons.set('jeton-invite', profil);
      await expect(
        ctx.auth.connecterAvecGoogle(
          { idToken: 'jeton-invite', appareil: 'x' },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'COMPTE_NON_VERIFIE', status: 403 });
      expect(ctx.comptesLies.lignes).toHaveLength(0);
      expect((await ctx.utilisateurs.trouverParId(id))?.statut).toBe(
        'EN_ATTENTE',
      );
    });
  });

  describe('A5/A6 — session', () => {
    it('renouvelle la session puis détecte la réutilisation', async () => {
      const { jetons } = await compteActif(ctx);
      const r = await ctx.auth.rafraichir(jetons.refreshToken, IP);
      expect(r.jetons.refreshToken).not.toBe(jetons.refreshToken);
      await expect(
        ctx.auth.rafraichir(jetons.refreshToken, IP),
      ).rejects.toMatchObject({ code: 'SESSION_EXPIREE' });
      await expect(
        ctx.auth.rafraichir(r.jetons.refreshToken, IP),
      ).rejects.toMatchObject({ code: 'SESSION_EXPIREE' });
      expect(ctx.journalRepo.evenements()).toContain('REUTILISATION_JETON');
    });

    it("refuse le renouvellement d'un compte suspendu", async () => {
      const { jetons, utilisateur } = await compteActif(ctx);
      await ctx.utilisateurs.enregistrer(
        Object.assign(utilisateur, { statut: 'SUSPENDU' }),
      );
      await expect(
        ctx.auth.rafraichir(jetons.refreshToken, IP),
      ).rejects.toMatchObject({ code: 'SESSION_EXPIREE' });
    });

    it('déconnecte de façon idempotente', async () => {
      const { jetons } = await compteActif(ctx);
      await ctx.auth.deconnecter(jetons.refreshToken, false, IP);
      await ctx.auth.deconnecter(jetons.refreshToken, false, IP);
      await ctx.auth.deconnecter(undefined, true, IP);
      await expect(
        ctx.auth.rafraichir(jetons.refreshToken, IP),
      ).rejects.toMatchObject({ code: 'SESSION_EXPIREE' });
    });
  });

  describe('A7 — mot de passe oublié', () => {
    it('réinitialise le mot de passe et ferme toutes les sessions', async () => {
      const { jetons } = await compteActif(ctx);
      await ctx.auth.demanderReinitialisation(EMAIL, IP);
      const code = ctx.notifications.dernierCode(EMAIL, 'REINITIALISATION');
      await ctx.auth.reinitialiserMotDePasse(
        { identifiant: EMAIL, code, nouveauMotDePasse: 'NouveauSecret42' },
        IP,
      );

      await expect(
        ctx.auth.rafraichir(jetons.refreshToken, IP),
      ).rejects.toMatchObject({ code: 'SESSION_EXPIREE' });
      await expect(
        ctx.auth.connecter(
          { identifiant: EMAIL, motDePasse: MDP, appareil: 'x' },
          IP,
        ),
      ).rejects.toMatchObject({
        code: 'IDENTIFIANTS_INCORRECTS',
      });
      expect(
        (
          await ctx.auth.connecter(
            {
              identifiant: EMAIL,
              motDePasse: 'NouveauSecret42',
              appareil: 'x',
            },
            IP,
          )
        ).type,
      ).toBe('connecte');
    });

    it('ne révèle pas si le compte existe, et limite à 3 demandes par heure', async () => {
      for (let i = 0; i < 3; i++)
        await expect(
          ctx.auth.demanderReinitialisation('personne@exemple.cm', IP),
        ).resolves.toBeUndefined();
      expect(ctx.notifications.envois).toHaveLength(0);
      await expect(
        ctx.auth.demanderReinitialisation('personne@exemple.cm', IP),
      ).rejects.toMatchObject({ code: 'TROP_DE_TENTATIVES' });
    });

    it('refuse un mot de passe faible avant de consommer le code', async () => {
      await compteActif(ctx);
      await ctx.auth.demanderReinitialisation(EMAIL, IP);
      const code = ctx.notifications.dernierCode(EMAIL, 'REINITIALISATION');
      await expect(
        ctx.auth.reinitialiserMotDePasse(
          { identifiant: EMAIL, code, nouveauMotDePasse: 'faible' },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'MOT_DE_PASSE_FAIBLE' });
      await expect(
        ctx.auth.reinitialiserMotDePasse(
          { identifiant: EMAIL, code, nouveauMotDePasse: 'NouveauSecret42' },
          IP,
        ),
      ).resolves.toBeUndefined();
    });
  });
});
