import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Response } from 'express';
import request from 'supertest';
import type { App } from 'supertest/types';
import { ProblemDetailsFilter } from '../src/shared/http/problem-details.filter';
import type { RequeteLightway } from '../src/shared/http/requete';
import { creerValidationPipe } from '../src/shared/http/validation';
import {
  FAVORI_LIEU_REPOSITORY,
  type FavoriLieuRepository,
  type NouveauFavoriLieu,
} from '../src/modules/users/business/favori-lieu.repository';
import { FavorisService } from '../src/modules/users/business/favoris.service';
import { FavoriLieu } from '../src/modules/users/data-access/entities/favori-lieu.entity';
import { FavorisController } from '../src/modules/users/presentation/favoris.controller';

class FavorisApiEnMemoire implements FavoriLieuRepository {
  private readonly lignes: FavoriLieu[] = [];

  listerParUtilisateur(utilisateurId: string): Promise<FavoriLieu[]> {
    return Promise.resolve(
      this.lignes.filter((favori) => favori.utilisateurId === utilisateurId),
    );
  }

  trouverParUtilisateurEtLieu(
    utilisateurId: string,
    placeId: string,
  ): Promise<FavoriLieu | null> {
    return Promise.resolve(
      this.lignes.find(
        (favori) =>
          favori.utilisateurId === utilisateurId && favori.placeId === placeId,
      ) ?? null,
    );
  }

  trouverParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<FavoriLieu | null> {
    return Promise.resolve(
      this.lignes.find(
        (favori) =>
          favori.id === id && favori.utilisateurId === utilisateurId,
      ) ?? null,
    );
  }

  supprimerParIdEtUtilisateur(
    id: string,
    utilisateurId: string,
  ): Promise<boolean> {
    const index = this.lignes.findIndex(
      (favori) => favori.id === id && favori.utilisateurId === utilisateurId,
    );
    if (index < 0) return Promise.resolve(false);
    this.lignes.splice(index, 1);
    return Promise.resolve(true);
  }

  creer(donnees: NouveauFavoriLieu): Promise<FavoriLieu> {
    const now = new Date();
    const favori = Object.assign(new FavoriLieu(), {
      ...donnees,
      id: randomUUID(),
      creeLe: now,
      modifieLe: now,
    });
    this.lignes.push(favori);
    return Promise.resolve(favori);
  }

  enregistrer(favori: FavoriLieu): Promise<FavoriLieu> {
    favori.modifieLe = new Date();
    return Promise.resolve(favori);
  }
}

describe('Favoris conducteur API (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [FavorisController],
      providers: [
        FavorisService,
        {
          provide: FAVORI_LIEU_REPOSITORY,
          useValue: new FavorisApiEnMemoire(),
        },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use(
      (
        req: RequeteLightway,
        _res: Response,
        next: NextFunction,
      ) => {
        req.utilisateur = {
          id: req.header('x-test-user') ?? 'driver-1',
          role: 'CONDUCTEUR',
        };
        next();
      },
    );
    app.useGlobalPipes(creerValidationPipe());
    app.useGlobalFilters(new ProblemDetailsFilter());
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  it('creates, lists, and renames a favorite only for its owner', async () => {
    const created = await http()
      .post('/api/v1/users/me/favorites')
      .set('x-test-user', 'driver-1')
      .send({
        placeId: 'here:place:bonapriso',
        customName: 'Maison',
        name: 'Bonapriso',
        address: 'Douala, Cameroun',
        coordinates: { latitude: 4.03, longitude: 9.7 },
      })
      .expect(201);
    expect(created.body).toMatchObject({
      placeId: 'here:place:bonapriso',
      customName: 'Maison',
      coordinates: { latitude: 4.03, longitude: 9.7 },
    });

    const id = created.body.id as string;
    await http()
      .get('/api/v1/users/me/favorites')
      .set('x-test-user', 'driver-1')
      .expect(200)
      .expect(({ body }) => {
        expect(body.favorites).toHaveLength(1);
        expect(body.favorites[0].id).toBe(id);
      });
    await http()
      .get('/api/v1/users/me/favorites')
      .set('x-test-user', 'driver-2')
      .expect(200)
      .expect(({ body }) => expect(body.favorites).toEqual([]));
    await http()
      .patch(`/api/v1/users/me/favorites/${id}`)
      .set('x-test-user', 'driver-2')
      .send({ customName: 'Intrus' })
      .expect(404);
    await http()
      .patch(`/api/v1/users/me/favorites/${id}`)
      .set('x-test-user', 'driver-1')
      .send({ customName: 'Bureau' })
      .expect(200)
      .expect(({ body }) => expect(body.customName).toBe('Bureau'));
  });

  it('rejects invalid coordinates and caller-supplied ownership', async () => {
    const response = await http()
      .post('/api/v1/users/me/favorites')
      .set('x-test-user', 'driver-1')
      .send({
        userId: 'driver-2',
        placeId: 'here:place:bonapriso',
        customName: 'Maison',
        name: 'Bonapriso',
        address: 'Douala, Cameroun',
        coordinates: { latitude: 91, longitude: 9.7 },
      })
      .expect(400);

    expect(response.body.code).toBe('VALIDATION');
  });

  it('deletes only the owner favorite and returns not found for others or missing ids', async () => {
    const created = await http()
      .post('/api/v1/users/me/favorites')
      .set('x-test-user', 'driver-1')
      .send({
        placeId: 'here:place:delete-me',
        customName: 'Maison',
        name: 'Bonapriso',
        address: 'Douala, Cameroun',
        coordinates: { latitude: 4.03, longitude: 9.7 },
      })
      .expect(201);
    const id = created.body.id as string;

    await http()
      .delete(`/api/v1/users/me/favorites/${id}`)
      .set('x-test-user', 'driver-2')
      .expect(404);
    await http()
      .get('/api/v1/users/me/favorites')
      .set('x-test-user', 'driver-1')
      .expect(200)
      .expect(({ body }) => expect(body.favorites).toHaveLength(1));

    await http()
      .delete(`/api/v1/users/me/favorites/${id}`)
      .set('x-test-user', 'driver-1')
      .expect(204);
    await http()
      .delete(`/api/v1/users/me/favorites/${id}`)
      .set('x-test-user', 'driver-1')
      .expect(404);
    await http()
      .delete('/api/v1/users/me/favorites/not-a-uuid')
      .set('x-test-user', 'driver-1')
      .expect(404);
    await http()
      .get('/api/v1/users/me/favorites')
      .set('x-test-user', 'driver-1')
      .expect(200)
      .expect(({ body }) => expect(body.favorites).toEqual([]));
  });
});
