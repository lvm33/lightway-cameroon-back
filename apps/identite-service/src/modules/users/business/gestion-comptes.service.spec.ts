import { creerContexte } from '../../../../test/doubles/contexte';
import type { Role, StatutCompte } from './utilisateur';

const IP = '203.0.113.9';
type Ctx = Awaited<ReturnType<typeof creerContexte>>;

async function compte(
  ctx: Ctx,
  email: string,
  role: Role,
  statut: StatutCompte = 'ACTIF',
) {
  return ctx.utilisateurs.creer({
    nom: 'Mbarga',
    prenom: email.split('@')[0],
    email,
    telephone: null,
    motDePasseHash: role === 'CONDUCTEUR' ? 'hash' : '$argon2id$x',
    statut,
    role,
  });
}

describe('GestionComptesService', () => {
  let ctx: Ctx;
  let superAdmin: Awaited<ReturnType<typeof compte>>;
  let admin: Awaited<ReturnType<typeof compte>>;
  let conducteur: Awaited<ReturnType<typeof compte>>;

  beforeEach(async () => {
    ctx = await creerContexte();
    superAdmin = await compte(ctx, 'super@lightway.cm', 'SUPER_ADMINISTRATEUR');
    admin = await compte(ctx, 'admin@lightway.cm', 'ADMINISTRATEUR');
    conducteur = await compte(ctx, 'paul@exemple.cm', 'CONDUCTEUR');
  });

  describe('création d’un administrateur', () => {
    it('crée un compte en attente, sans mot de passe, et envoie le lien d’activation', async () => {
      const { utilisateur, invitationEnvoyee } =
        await ctx.comptes.creerAdministrateur(
          superAdmin.id,
          {
            nom: 'Ewondo',
            prenom: 'Clarisse',
            email: ' Clarisse@Lightway.CM ',
            role: 'ADMINISTRATEUR',
          },
          IP,
        );
      expect(invitationEnvoyee).toBe(true);
      expect(utilisateur).toMatchObject({
        email: 'clarisse@lightway.cm',
        role: 'ADMINISTRATEUR',
        statut: 'EN_ATTENTE',
        motDePasseHash: null,
      });
      const [invitation] = ctx.notifications.invitations;
      expect(invitation).toMatchObject({
        destinataire: 'clarisse@lightway.cm',
        prenom: 'Clarisse',
        validiteH: 72,
      });
      expect(invitation.lien).toMatch(
        /^https:\/\/admin\.lightway\.test\/activation#jeton=[A-Za-z0-9_-]{43}$/,
      );
      // Seule l'empreinte du jeton est conservée.
      const jeton = ctx.notifications.dernierJetonInvitation(
        'clarisse@lightway.cm',
      );
      expect(JSON.stringify(ctx.invitationsRepo.lignes)).not.toContain(jeton);
      expect(ctx.journalRepo.entrees.map((e) => e.evenement)).toEqual([
        'COMPTE_ADMIN_CREE',
        'INVITATION_ENVOYEE',
      ]);
    });

    it('est réservée au super-administrateur', async () => {
      await expect(
        ctx.comptes.creerAdministrateur(
          admin.id,
          {
            nom: 'Abena',
            prenom: 'Joël',
            email: 'joel@lightway.cm',
            role: 'ADMINISTRATEUR',
          },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'ACCES_INTERDIT' });
    });

    it('ne crée jamais un second super-administrateur', async () => {
      await expect(
        ctx.comptes.creerAdministrateur(
          superAdmin.id,
          {
            nom: 'Abena',
            prenom: 'Joël',
            email: 'joel@lightway.cm',
            role: 'SUPER_ADMINISTRATEUR',
          },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'SUPER_ADMINISTRATEUR_UNIQUE' });
      expect(
        await ctx.utilisateurs.trouverParIdentifiant('joel@lightway.cm'),
      ).toBeNull();
    });

    it('refuse une adresse déjà utilisée', async () => {
      await expect(
        ctx.comptes.creerAdministrateur(
          superAdmin.id,
          {
            nom: 'Abena',
            prenom: 'Paul',
            email: 'PAUL@exemple.cm',
            role: 'ADMINISTRATEUR',
          },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'IDENTIFIANT_EXISTANT' });
    });

    it('garde le compte si l’e-mail ne part pas, et permet de renvoyer le lien', async () => {
      ctx.notifications.echecInvitations = true;
      const { utilisateur, invitationEnvoyee } =
        await ctx.comptes.creerAdministrateur(
          superAdmin.id,
          {
            nom: 'Abena',
            prenom: 'Joël',
            email: 'joel@lightway.cm',
            role: 'ADMINISTRATEUR',
          },
          IP,
        );
      expect(invitationEnvoyee).toBe(false);
      ctx.notifications.echecInvitations = false;
      await expect(
        ctx.comptes.renvoyerInvitation(superAdmin.id, utilisateur.id, IP),
      ).resolves.toBe(true);
      expect(ctx.notifications.invitations).toHaveLength(1);
    });

    it('ne renvoie pas d’invitation à un compte déjà actif', async () => {
      await expect(
        ctx.comptes.renvoyerInvitation(superAdmin.id, admin.id, IP),
      ).rejects.toMatchObject({ code: 'TRANSITION_INVALIDE' });
    });
  });

  describe('activation par le lien', () => {
    async function inviter() {
      const { utilisateur } = await ctx.comptes.creerAdministrateur(
        superAdmin.id,
        {
          nom: 'Ewondo',
          prenom: 'Clarisse',
          email: 'clarisse@lightway.cm',
          role: 'ADMINISTRATEUR',
        },
        IP,
      );
      return utilisateur;
    }

    it('active le compte une seule fois avec un mot de passe robuste', async () => {
      const utilisateur = await inviter();
      const jeton = ctx.notifications.dernierJetonInvitation(
        'clarisse@lightway.cm',
      );
      await expect(
        ctx.invitations.accepter(jeton, 'faible', IP),
      ).rejects.toMatchObject({ code: 'MOT_DE_PASSE_FAIBLE' });

      await ctx.invitations.accepter(jeton, 'Lightway2026', IP);
      const active = await ctx.utilisateurs.trouverParId(utilisateur.id);
      expect(active).toMatchObject({ statut: 'ACTIF', emailVerifie: true });
      expect(active?.motDePasseHash).toMatch(/^\$argon2id\$/);

      await expect(
        ctx.invitations.accepter(jeton, 'Lightway2026', IP),
      ).rejects.toMatchObject({ code: 'INVITATION_INVALIDE' });
    });

    it('invalide l’ancien lien quand un nouveau est envoyé', async () => {
      const utilisateur = await inviter();
      const ancien = ctx.notifications.dernierJetonInvitation(
        'clarisse@lightway.cm',
      );
      await ctx.comptes.renvoyerInvitation(superAdmin.id, utilisateur.id, IP);
      await expect(
        ctx.invitations.accepter(ancien, 'Lightway2026', IP),
      ).rejects.toMatchObject({ code: 'INVITATION_INVALIDE' });
    });

    it('refuse un lien expiré', async () => {
      await inviter();
      const jeton = ctx.notifications.dernierJetonInvitation(
        'clarisse@lightway.cm',
      );
      ctx.invitationsRepo.lignes[0].expireLe = new Date(Date.now() - 1000);
      await expect(
        ctx.invitations.accepter(jeton, 'Lightway2026', IP),
      ).rejects.toMatchObject({ code: 'INVITATION_INVALIDE' });
    });
  });

  describe('consultation', () => {
    it('liste, filtre et recherche sans montrer les comptes supprimés', async () => {
      const page = await ctx.comptes.lister(admin.id, { page: 1, taille: 20 });
      expect(page.total).toBe(2);
      const admins = await ctx.comptes.lister(admin.id, {
        roles: ['ADMINISTRATEUR'],
        page: 1,
        taille: 20,
      });
      expect(admins.elements.map((u) => u.id)).toEqual([admin.id]);
      const recherche = await ctx.comptes.lister(admin.id, {
        recherche: 'PAUL',
        page: 1,
        taille: 20,
      });
      expect(recherche.elements.map((u) => u.id)).toEqual([conducteur.id]);

      await ctx.comptes.supprimer(admin.id, conducteur.id, IP);
      expect(
        (await ctx.comptes.lister(admin.id, { page: 1, taille: 20 })).total,
      ).toBe(1);
      await expect(
        ctx.comptes.lire(admin.id, conducteur.id),
      ).rejects.toMatchObject({
        code: 'UTILISATEUR_INTROUVABLE',
      });
    });

    it('cache le super-administrateur aux administrateurs', async () => {
      const ids = async (acteurId: string, roles?: Role[]) =>
        (
          await ctx.comptes.lister(acteurId, { roles, page: 1, taille: 20 })
        ).elements.map((u) => u.id);
      expect(await ids(admin.id)).not.toContain(superAdmin.id);
      expect(await ids(admin.id, ['SUPER_ADMINISTRATEUR'])).toEqual([]);
      expect(
        await ctx.comptes.lister(admin.id, {
          recherche: 'super',
          page: 1,
          taille: 20,
        }),
      ).toMatchObject({ elements: [], total: 0 });
      for (const action of [
        () => ctx.comptes.lire(admin.id, superAdmin.id),
        () => ctx.comptes.modifier(admin.id, superAdmin.id, { nom: 'X' }, IP),
        () => ctx.comptes.suspendre(admin.id, superAdmin.id, 'x', IP),
        () => ctx.comptes.reactiver(admin.id, superAdmin.id, IP),
        () => ctx.comptes.supprimer(admin.id, superAdmin.id, IP),
      ])
        await expect(action()).rejects.toMatchObject({
          code: 'UTILISATEUR_INTROUVABLE',
        });

      // Le super-administrateur voit tous les comptes, y compris le sien.
      expect(await ids(superAdmin.id)).toContain(superAdmin.id);
      expect((await ctx.comptes.lire(superAdmin.id, superAdmin.id)).id).toBe(
        superAdmin.id,
      );
    });

    it('refuse un conducteur ou un administrateur suspendu', async () => {
      await expect(
        ctx.comptes.lister(conducteur.id, { page: 1, taille: 20 }),
      ).rejects.toMatchObject({ code: 'ACCES_INTERDIT' });
      await ctx.comptes.suspendre(superAdmin.id, admin.id, 'Départ', IP);
      await expect(
        ctx.comptes.lister(admin.id, { page: 1, taille: 20 }),
      ).rejects.toMatchObject({ code: 'ACCES_INTERDIT' });
    });
  });

  describe('suspension, réactivation, suppression', () => {
    it('un administrateur suspend un conducteur, ferme ses sessions et journalise le motif', async () => {
      await ctx.tokens.emettre(
        { id: conducteur.id, role: 'CONDUCTEUR' },
        'Pixel',
      );
      const suspendu = await ctx.comptes.suspendre(
        admin.id,
        conducteur.id,
        'Signalements abusifs',
        IP,
      );
      expect(suspendu.statut).toBe('SUSPENDU');
      expect(
        [...ctx.refreshTokens.lignes.values()].every((t) => t.revoqueLe),
      ).toBe(true);
      expect(ctx.journalRepo.entrees.at(-1)).toMatchObject({
        evenement: 'COMPTE_SUSPENDU',
        utilisateurId: conducteur.id,
        details: {
          acteurId: admin.id,
          avant: 'ACTIF',
          apres: 'SUSPENDU',
          motif: 'Signalements abusifs',
        },
      });

      const reactive = await ctx.comptes.reactiver(admin.id, conducteur.id, IP);
      expect(reactive.statut).toBe('ACTIF');
      await expect(
        ctx.comptes.reactiver(admin.id, conducteur.id, IP),
      ).rejects.toMatchObject({ code: 'TRANSITION_INVALIDE' });
    });

    it('un administrateur ne touche pas aux comptes d’administration', async () => {
      const collegue = await compte(
        ctx,
        'collegue@lightway.cm',
        'ADMINISTRATEUR',
      );
      await expect(
        ctx.comptes.suspendre(admin.id, collegue.id, 'x', IP),
      ).rejects.toMatchObject({ code: 'ACCES_INTERDIT' });
      await expect(
        ctx.comptes.modifier(admin.id, admin.id, { nom: 'Autre' }, IP),
      ).rejects.toMatchObject({ code: 'ACCES_INTERDIT' });
    });

    it('personne ne suspend ni ne supprime son propre compte', async () => {
      await expect(
        ctx.comptes.suspendre(superAdmin.id, superAdmin.id, 'test', IP),
      ).rejects.toMatchObject({ code: 'ACTION_SUR_SOI' });
      await expect(
        ctx.comptes.supprimer(superAdmin.id, superAdmin.id, IP),
      ).rejects.toMatchObject({
        code: 'ACTION_SUR_SOI',
      });
    });

    it('ne promeut personne super-administrateur', async () => {
      await expect(
        ctx.comptes.modifier(
          superAdmin.id,
          admin.id,
          { role: 'SUPER_ADMINISTRATEUR' },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'SUPER_ADMINISTRATEUR_UNIQUE' });
      expect((await ctx.utilisateurs.trouverParId(admin.id))?.role).toBe(
        'ADMINISTRATEUR',
      );
    });

    it('protège le dernier super-administrateur actif, même face à deux demandes simultanées', async () => {
      // Données antérieures à l'unicité : deux super-administrateurs actifs.
      const second = await compte(
        ctx,
        'second@lightway.cm',
        'SUPER_ADMINISTRATEUR',
      );
      // Simule une demande concurrente qui a déjà retiré l'autre super-administrateur.
      const compteur = jest
        .spyOn(ctx.utilisateurs, 'compterSuperAdministrateursActifs')
        .mockResolvedValue(1);
      for (const action of [
        () =>
          ctx.comptes.modifier(
            second.id,
            superAdmin.id,
            { role: 'ADMINISTRATEUR' },
            IP,
          ),
        () => ctx.comptes.suspendre(second.id, superAdmin.id, 'Départ', IP),
        () => ctx.comptes.supprimer(second.id, superAdmin.id, IP),
      ])
        await expect(action()).rejects.toMatchObject({
          code: 'DERNIER_SUPER_ADMINISTRATEUR',
        });
      expect((await ctx.utilisateurs.trouverParId(superAdmin.id))?.statut).toBe(
        'ACTIF',
      );

      // Sans concurrence, l'un rétrograde l'autre : il n'en reste qu'un.
      compteur.mockRestore();
      const retrograde = await ctx.comptes.modifier(
        second.id,
        superAdmin.id,
        { role: 'ADMINISTRATEUR' },
        IP,
      );
      expect(retrograde.role).toBe('ADMINISTRATEUR');
    });

    it('personne ne change son propre rôle', async () => {
      await expect(
        ctx.comptes.modifier(
          superAdmin.id,
          superAdmin.id,
          { role: 'ADMINISTRATEUR' },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'ACTION_SUR_SOI' });
      // Changer seulement son nom reste possible.
      const renomme = await ctx.comptes.modifier(
        superAdmin.id,
        superAdmin.id,
        { nom: 'Fouda' },
        IP,
      );
      expect(renomme.nom).toBe('Fouda');
    });

    it('ne change pas le rôle d’un conducteur', async () => {
      await expect(
        ctx.comptes.modifier(
          superAdmin.id,
          conducteur.id,
          { role: 'ADMINISTRATEUR' },
          IP,
        ),
      ).rejects.toMatchObject({ code: 'TRANSITION_INVALIDE' });
    });

    it('journalise les valeurs avant et après une modification et ferme les sessions au changement de rôle', async () => {
      // Données antérieures à l'unicité : un second super-administrateur, que l'on rétrograde.
      const second = await compte(
        ctx,
        'second@lightway.cm',
        'SUPER_ADMINISTRATEUR',
      );
      await ctx.tokens.emettre(
        { id: second.id, role: 'SUPER_ADMINISTRATEUR' },
        'Chrome',
      );
      await ctx.comptes.modifier(
        superAdmin.id,
        second.id,
        { prenom: 'Awa', role: 'ADMINISTRATEUR' },
        IP,
      );
      expect(ctx.journalRepo.entrees.at(-1)).toMatchObject({
        evenement: 'COMPTE_MODIFIE',
        details: {
          avant: { prenom: 'second', role: 'SUPER_ADMINISTRATEUR' },
          apres: { prenom: 'Awa', role: 'ADMINISTRATEUR' },
        },
      });
      expect(
        [...ctx.refreshTokens.lignes.values()].every((t) => t.revoqueLe),
      ).toBe(true);
    });

    it('un administrateur invité puis suspendu repasse en attente à la réactivation', async () => {
      const { utilisateur } = await ctx.comptes.creerAdministrateur(
        superAdmin.id,
        {
          nom: 'Abena',
          prenom: 'Joël',
          email: 'joel@lightway.cm',
          role: 'ADMINISTRATEUR',
        },
        IP,
      );
      await ctx.comptes.suspendre(superAdmin.id, utilisateur.id, 'Erreur', IP);
      const reactive = await ctx.comptes.reactiver(
        superAdmin.id,
        utilisateur.id,
        IP,
      );
      expect(reactive.statut).toBe('EN_ATTENTE');
    });
  });
});

describe('AmorcageSuperAdministrateurService', () => {
  let ctx: Ctx;
  beforeEach(async () => {
    ctx = await creerContexte();
  });

  it('crée le premier super-administrateur une seule fois', async () => {
    const premier = await ctx.amorcage.creer({
      email: 'Fondateur@Lightway.cm',
      prenom: 'Awa',
      nom: 'Ngono',
    });
    expect(premier).toMatchObject({ statut: 'cree', invitationEnvoyee: true });
    const cree = await ctx.utilisateurs.trouverParIdentifiant(
      'fondateur@lightway.cm',
    );
    expect(cree).toMatchObject({
      role: 'SUPER_ADMINISTRATEUR',
      statut: 'EN_ATTENTE',
    });

    // Relancée pour le même compte pas encore activé : nouveau lien.
    expect(
      await ctx.amorcage.creer({
        email: 'fondateur@lightway.cm',
        prenom: 'Awa',
        nom: 'Ngono',
      }),
    ).toMatchObject({ statut: 'invitation-renvoyee', utilisateurId: cree?.id });
    expect(ctx.notifications.invitations).toHaveLength(2);

    // Une autre adresse ne crée pas de second super-administrateur.
    expect(
      await ctx.amorcage.creer({
        email: 'autre@lightway.cm',
        prenom: 'Jean',
        nom: 'Fouda',
      }),
    ).toEqual({ statut: 'deja-present' });
  });

  it('valide l’adresse et les noms', async () => {
    await expect(
      ctx.amorcage.creer({
        email: '+237690000000',
        prenom: 'Awa',
        nom: 'Ngono',
      }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
    await expect(
      ctx.amorcage.creer({ email: 'a@lightway.cm', prenom: 'A', nom: 'Ngono' }),
    ).rejects.toMatchObject({ code: 'VALIDATION' });
  });
});
