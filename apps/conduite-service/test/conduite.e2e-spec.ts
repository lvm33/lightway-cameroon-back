import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ConduiteService } from '../src/application/conduite.service';
import { GEOCODING_PORT, type GeocodingPort } from '../src/domain/geocoding.port';
import { ROUTING_PORT, type RoutingPort } from '../src/domain/routing.port';
import type { UsefulPlaceCategory } from '../src/domain/lieu';
import { ConduiteController } from '../src/presentation/conduite.controller';
import { ConductorJwtGuard } from '../src/security/conductor-jwt.guard';
import { createValidationPipe } from '../src/shared/http/validation';

describe('ConduiteController (e2e)', () => {
  let app: INestApplication;
  const geocoding: jest.Mocked<GeocodingPort> = {
    search: jest.fn(),
    searchByCategory: jest.fn(),
  };
  const routing: jest.Mocked<RoutingPort> = {
    calculateDistances: jest.fn(),
  };

  beforeAll(async () => {
    jest
      .spyOn(ConductorJwtGuard.prototype, 'canActivate')
      .mockResolvedValue(true);
    const moduleRef = await Test.createTestingModule({
      controllers: [ConduiteController],
      providers: [
        ConduiteService,
        {
          provide: ConfigService,
          useValue: {
            getOrThrow: () => ({
              jwt: {
                jwksUrl: 'http://127.0.0.1:3001/.well-known/jwks.json',
                issuer: 'lightway-identite',
                audience: 'lightway-api',
              },
            }),
          },
        },
        { provide: GEOCODING_PORT, useValue: geocoding },
        { provide: ROUTING_PORT, useValue: routing },
        ConductorJwtGuard,
        { provide: APP_PIPE, useFactory: createValidationPipe },
      ],
    })
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('serves a valid manual place search', async () => {
    geocoding.search.mockResolvedValue({
      places: [
        {
          name: 'Bonapriso',
          address: 'Douala, Littoral, Cameroun',
          coordinates: { latitude: 4.03, longitude: 9.7 },
        },
      ],
    });

    await request(app.getHttpServer())
      .get('/api/v1/conduite/lieux/recherche')
      .query({ query: 'Bonapriso' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.results).toHaveLength(1);
        expect(body.results[0].name).toBe('Bonapriso');
      });
  });

  it('rejects a query shorter than three characters', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/conduite/lieux/recherche')
      .query({ query: 'ab' })
      .expect(400);
    expect(geocoding.search.mock.calls).toHaveLength(0);
  });

  it('accepts a three-character query and rejects invalid manual coordinates', async () => {
    geocoding.search.mockResolvedValue({ places: [] });

    await request(app.getHttpServer())
      .get('/api/v1/conduite/lieux/recherche')
      .query({ query: 'abc' })
      .expect(200)
      .expect({ results: [] });

    await request(app.getHttpServer())
      .post('/api/v1/conduite/destinations/recherche')
      .send({
        query: 'abc',
        origin: { latitude: 91, longitude: 9 },
      })
      .expect(400);

    expect(geocoding.search.mock.calls).toEqual([['abc', 10]]);
    expect(routing.calculateDistances.mock.calls).toHaveLength(0);
  });

  it('returns destinations ordered by road distance from the submitted origin', async () => {
    geocoding.search.mockResolvedValue({
      places: [
        {
          name: 'A',
          address: 'Douala, Cameroun',
          coordinates: { latitude: 4.1, longitude: 9.7 },
        },
        {
          name: 'B',
          address: 'Douala, Cameroun',
          coordinates: { latitude: 4.2, longitude: 9.8 },
        },
      ],
    });
    routing.calculateDistances.mockResolvedValue([5000, 1200]);

    await request(app.getHttpServer())
      .post('/api/v1/conduite/destinations/recherche')
      .send({
        query: 'destination',
        origin: { latitude: 4, longitude: 9 },
      })
      .expect(200)
      .expect(({ body }) => {
        expect(body.results.map((place: { name: string }) => place.name)).toEqual([
          'B',
          'A',
        ]);
        expect(body.results.map((place: { distanceMeters: number }) => place.distanceMeters)).toEqual([
          1200,
          5000,
        ]);
      });
  });

  it('returns category places ordered by road distance', async () => {
      const origin = { latitude: 4, longitude: 9 };
      geocoding.searchByCategory.mockResolvedValue([
        {
          name: 'Station A',
          category: 'fuel_station',
          coordinates: { latitude: 4.1, longitude: 9.7 },
        },
        {
          name: 'Station B',
          address: 'Douala',
          category: 'fuel_station',
          coordinates: { latitude: 4.2, longitude: 9.8 },
        },
      ]);
      routing.calculateDistances.mockResolvedValue([5000, 1200]);

      await request(app.getHttpServer())
        .post('/api/v1/conduite/lieux/categorie/recherche')
        .send({ category: 'fuel_station', origin })
        .expect(200)
        .expect(({ body }) => {
          expect(body.results.map((place: { name: string }) => place.name)).toEqual([
            'Station B',
            'Station A',
          ]);
          expect(body.results[0]).toMatchObject({
            category: 'fuel_station',
            address: 'Douala',
            distanceMeters: 1200,
          });
        });
      expect(geocoding.searchByCategory.mock.calls).toEqual([
        ['fuel_station' satisfies UsefulPlaceCategory, origin, 10],
      ]);
  });

  it('rejects unknown categories and invalid reference coordinates', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/conduite/lieux/categorie/recherche')
        .send({
          category: 'airport',
          origin: { latitude: 4, longitude: 9 },
        })
        .expect(400);

      await request(app.getHttpServer())
        .post('/api/v1/conduite/lieux/categorie/recherche')
        .send({
          category: 'hospital',
          origin: { latitude: 4, longitude: 181 },
        })
        .expect(400);

      expect(geocoding.searchByCategory.mock.calls).toHaveLength(0);
  });
});
