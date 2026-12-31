import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import request from 'supertest';
import type { App } from 'supertest/types';
import { CoreModule } from '../src/core/core.module';
import { REDIS_CLIENT } from '../src/core/redis/redis.service';
import { IdentiteServiceModule } from '../src/identite-service.module';
import { PasswordHasherService } from '../src/modules/auth/business/password-hasher.service';
import { GOOGLE_VERIFIER } from '../src/modules/auth/business/google-verifier';
import { NOTIFICATION_PORT } from '../src/modules/notification/notification.tokens';
import { JOURNAL_SECURITE_REPOSITORY } from '../src/modules/security/audit/journal-securite.repository';
import { REFRESH_TOKEN_REPOSITORY } from '../src/modules/tokens/business/refresh-token.repository';
import { TokenService } from '../src/modules/tokens/business/token.service';
import { COMPTE_LIE_REPOSITORY } from '../src/modules/users/business/compte-lie.repository';
import { FAVORI_LIEU_REPOSITORY } from '../src/modules/users/business/favori-lieu.repository';
import { INVITATION_REPOSITORY } from '../src/modules/users/business/invitation.repository';
import type { Role } from '../src/modules/users/business/utilisateur';
import { UTILISATEUR_REPOSITORY } from '../src/modules/users/business/utilisateur.repository';
import { CoreTestModule } from './doubles/core-test.module';
import {
  ComptesLiesEnMemoire,
  FavorisEnMemoire,
  FauxGoogle,
  InvitationsEnMemoire,
  JournalEnMemoire,
  NotificationsCapturees,
  RefreshTokensEnMemoire,
  UtilisateursEnMemoire,
} from './doubles/memoire';

describe('Identité — gestion des comptes /api/v1/users (e2e)', () => {
  let app: INestApplication<App>;
  let notifications: NotificationsCapturees;
  let utilisateurs: UtilisateursEnMemoire;
  let favoris: FavorisEnMemoire;
  let jetons: Record<'super' | 'admin' | 'conducteur', string>;
  let ids: Record<'super' | 'admin' | 'conducteur', string>;

  async function compte(email: string, role: Role) {
    const u = await utilisateurs.creer({
      nom: 'Mbarga',
      prenom: email.split('@')[0],
      email,
      telephone: null,
      motDePasseHash: await new PasswordHasherService().hash('Lightway2026'),
      statut: 'ACTIF',
      role,
      emailVerifie: true,
    });
    const { accessToken } = await app
      .get(TokenService)
      .emettre({ id: u.id, role }, 'test');
    return { id: u.id, jeton: accessToken };
  }

  beforeEach(async () => {
    utilisateurs = new UtilisateursEnMemoire();
    favoris = new FavorisEnMemoire();
    notifications = new NotificationsCapturees();
    const moduleRef = await Test.createTestingModule({
      imports: [IdentiteServiceModule],
    })
      .overrideModule(CoreModule)
      .useModule(CoreTestModule)
      .overrideProvider(UTILISATEUR_REPOSITORY)
      .useValue(utilisateurs)
      .overrideProvider(COMPTE_LIE_REPOSITORY)
      .useValue(new ComptesLiesEnMemoire(utilisateurs))
      .overrideProvider(FAVORI_LIEU_REPOSITORY)
      .useValue(favoris)
      .overrideProvider(REFRESH_TOKEN_REPOSITORY)
      .useValue(new RefreshTokensEnMemoire())
      .overrideProvider(JOURNAL_SECURITE_REPOSITORY)
      .useValue(new JournalEnMemoire())
      .overrideProvider(INVITATION_REPOSITORY)
      .useValue(new InvitationsEnMemoire())
      .overrideProvider(NOTIFICATION_PORT)
      .useValue(notifications)
      .overrideProvider(GOOGLE_VERIFIER)
      .useValue(new FauxGoogle())
      .compile();
    moduleRef.useLogger(false);
    app = moduleRef.createNestApplication();
    await app.init();
    await app.get<Redis>(REDIS_CLIENT).flushall();

    const s = await compte('super@lightway.cm', 'SUPER_ADMINISTRATEUR');
    const a = await compte('admin@lightway.cm', 'ADMINISTRATEUR');
    const c = await compte('paul@exemple.cm', 'CONDUCTEUR');
    jetons = { super: s.jeton, admin: a.jeton, conducteur: c.jeton };
    ids = { super: s.id, admin: a.id, conducteur: c.id };
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());
  const avec = (jeton: string) => ({ Authorization: `Bearer ${jeton}` });

  it('protège les favoris par rôle et isole les données du conducteur authentifié', async () => {
    const entree = {
      placeId: 'here:place:bonapriso',
      customName: 'Maison',
      name: 'Bonapriso',
      address: 'Douala, Cameroun',
      coordinates: { latitude: 4.03, longitude: 9.7 },
    };

    await http().get('/api/v1/users/me/favorites').expect(401);
    await http()
      .get('/api/v1/users/me/favorites')
      .set(avec(jetons.admin))
      .expect(403);

    const ajoute = await http()
      .post('/api/v1/users/me/favorites')
      .set(avec(jetons.conducteur))
      .send(entree)
      .expect(201);
    expect(ajoute.body).toMatchObject({
      placeId: entree.placeId,
      customName: 'Maison',
      coordinates: entree.coordinates,
    });

    const autreConducteur = await compte('autre@exemple.cm', 'CONDUCTEUR');
    await http()
      .get('/api/v1/users/me/favorites')
      .set(avec(autreConducteur.jeton))
      .expect(200)
      .expect(({ body }) => expect(body.favorites).toEqual([]));
    const refuse = await http()
      .patch(`/api/v1/users/me/favorites/${ajoute.body.id}`)
      .set(avec(autreConducteur.jeton))
      .send({ customName: 'Intrus' })
      .expect(404);
    expect(refuse.body.code).toBe('FAVORI_INTROUVABLE');

    await http()
      .patch(`/api/v1/users/me/favorites/${ajoute.body.id}`)
      .set(avec(jetons.conducteur))
      .send({ customName: 'Bureau' })
      .expect(200)
      .expect(({ body }) => expect(body.customName).toBe('Bureau'));
  });

  it('liste les comptes avec pagination, filtres et recherche', async () => {
    const res = await http()
      .get('/api/v1/users?taille=2')
      .set(avec(jetons.admin))
      .expect(200);
    // Le super-administrateur n'apparaît pas dans la liste d'un administrateur.
    expect(res.body).toMatchObject({ total: 2, page: 1, taille: 2 });
    expect(res.body.elements.map((u: { id: string }) => u.id)).not.toContain(
      ids.super,
    );
    const cache = await http()
      .get(`/api/v1/users/${ids.super}`)
      .set(avec(jetons.admin))
      .expect(404);
    expect(cache.body.code).toBe('UTILISATEUR_INTROUVABLE');
    await http()
      .get(`/api/v1/users/${ids.super}`)
      .set(avec(jetons.super))
      .expect(200);
    expect(res.body.elements).toHaveLength(2);
    expect(res.body.elements[0]).not.toHaveProperty('motDePasseHash');

    const filtre = await http()
      .get('/api/v1/users?role=CONDUCTEUR&recherche=paul')
      .set(avec(jetons.admin))
      .expect(200);
    expect(filtre.body.elements.map((u: { id: string }) => u.id)).toEqual([
      ids.conducteur,
    ]);

    await http()
      .get('/api/v1/users?taille=500')
      .set(avec(jetons.admin))
      .expect(400);
  });

  it('refuse les conducteurs (403) et les requêtes sans jeton (401)', async () => {
    await http().get('/api/v1/users').expect(401);
    const res = await http()
      .get('/api/v1/users')
      .set(avec(jetons.conducteur))
      .expect(403);
    expect(res.body.code).toBe('ACCES_INTERDIT');
  });

  it('seul le super-administrateur crée un administrateur, qui active son compte par le lien', async () => {
    const corps = {
      nom: 'Ewondo',
      prenom: 'Clarisse',
      email: 'clarisse@lightway.cm',
      role: 'ADMINISTRATEUR',
    };
    await http()
      .post('/api/v1/users')
      .set(avec(jetons.admin))
      .send(corps)
      .expect(403);

    const cree = await http()
      .post('/api/v1/users')
      .set(avec(jetons.super))
      .send(corps)
      .expect(201);
    expect(cree.body).toMatchObject({
      invitationEnvoyee: true,
      utilisateur: { statut: 'EN_ATTENTE', role: 'ADMINISTRATEUR' },
    });

    const jeton = notifications.dernierJetonInvitation('clarisse@lightway.cm');
    await http()
      .post('/api/v1/auth/invitation/accept')
      .send({ jeton, motDePasse: 'Lightway2026' })
      .expect(204);
    const reutilise = await http()
      .post('/api/v1/auth/invitation/accept')
      .send({ jeton, motDePasse: 'Lightway2026' })
      .expect(410);
    expect(reutilise.body.code).toBe('INVITATION_INVALIDE');

    // Le nouvel administrateur se connecte ensuite avec son second facteur.
    const connexion = await http()
      .post('/api/v1/auth/login')
      .send({
        identifiant: 'clarisse@lightway.cm',
        motDePasse: 'Lightway2026',
        appareil: 'Chrome',
      })
      .expect(200);
    expect(connexion.body).toEqual({
      secondFacteurRequis: true,
      canal: 'EMAIL',
    });
  });

  it('valide la création (rôle conducteur refusé, champ inconnu refusé)', async () => {
    const res = await http()
      .post('/api/v1/users')
      .set(avec(jetons.super))
      .send({
        nom: 'A',
        prenom: 'Joël',
        email: 'pas-un-email',
        role: 'CONDUCTEUR',
        x: 1,
      })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION');
    expect(
      res.body.erreurs.map((e: { champ: string }) => e.champ).sort(),
    ).toEqual(['email', 'nom', 'role', 'x']);
  });

  it('suspend, réactive, modifie et supprime', async () => {
    const suspendu = await http()
      .post(`/api/v1/users/${ids.conducteur}/suspension`)
      .set(avec(jetons.admin))
      .send({ motif: 'Signalements abusifs' })
      .expect(200);
    expect(suspendu.body.statut).toBe('SUSPENDU');
    await http()
      .post(`/api/v1/users/${ids.conducteur}/reactivation`)
      .set(avec(jetons.admin))
      .expect(200);

    const modifie = await http()
      .patch(`/api/v1/users/${ids.admin}`)
      .set(avec(jetons.super))
      .send({ prenom: 'Awa' })
      .expect(200);
    expect(modifie.body).toMatchObject({
      prenom: 'Awa',
      role: 'ADMINISTRATEUR',
    });
    const promotion = await http()
      .patch(`/api/v1/users/${ids.admin}`)
      .set(avec(jetons.super))
      .send({ role: 'SUPER_ADMINISTRATEUR' })
      .expect(409);
    expect(promotion.body.code).toBe('SUPER_ADMINISTRATEUR_UNIQUE');

    const soi = await http()
      .delete(`/api/v1/users/${ids.super}`)
      .set(avec(jetons.super))
      .expect(409);
    expect(soi.body.code).toBe('ACTION_SUR_SOI');

    await http()
      .delete(`/api/v1/users/${ids.conducteur}`)
      .set(avec(jetons.admin))
      .expect(204);
    const absent = await http()
      .get(`/api/v1/users/${ids.conducteur}`)
      .set(avec(jetons.admin))
      .expect(404);
    expect(absent.body.code).toBe('UTILISATEUR_INTROUVABLE');
    await http()
      .get('/api/v1/users/pas-un-uuid')
      .set(avec(jetons.admin))
      .expect(404);
  });
});
