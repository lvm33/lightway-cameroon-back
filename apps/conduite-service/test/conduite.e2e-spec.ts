import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { ConduiteModule } from '../src/conduite.module';
import { ConduiteService } from '../src/conduite.service';

describe('conduite service HTTP API', () => {
  let app: INestApplication;
  const service = {
    searchPlaces: jest.fn().mockResolvedValue([{ id: 'N:1', name: 'Douala', address: 'Douala, Cameroun', latitude: 4.05, longitude: 9.7 }]),
    searchNearby: jest.fn().mockResolvedValue([{ id: 'N:2', name: 'Station', address: 'Douala', latitude: 4.05, longitude: 9.7, category: 'fuel', distanceMeters: 20 }]),
    planRoute: jest.fn().mockResolvedValue({ alternatives: [{ id: '0', distanceMeters: 12_400, durationSeconds: 1_800, steps: [{ instruction: 'Continuez', roadName: 'N3', distanceMeters: 12_400, durationSeconds: 1_800 }] }] }),
  };

  beforeAll(async () => {
    const moduleRef: TestingModule = await Test.createTestingModule({ imports: [ConduiteModule] })
      .overrideProvider(ConduiteService).useValue(service).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });
  afterAll(async () => app.close());
  beforeEach(() => jest.clearAllMocks());

  it('returns place search results for explicit text', async () => {
    await request(app.getHttpServer() as App).get('/api/v1/lieux/recherche').query({ q: 'Douala' }).expect(200)
      .expect([{ id: 'N:1', name: 'Douala', address: 'Douala, Cameroun', latitude: 4.05, longitude: 9.7 }]);
  });
  it('rejects too-short place queries', async () => {
    await request(app.getHttpServer() as App).get('/api/v1/lieux/recherche').query({ q: 'ya' }).expect(400);
  });
  it('returns nearby services for a selected point and category', async () => {
    await request(app.getHttpServer() as App).get('/api/v1/lieux/proches').query({ categorie: 'fuel', lat: 4.05, lon: 9.7 }).expect(200)
      .expect((response) => expect(response.body[0].category).toBe('fuel'));
  });
  it('returns up to three route variants from selected coordinates', async () => {
    await request(app.getHttpServer() as App).get('/api/v1/itineraires')
      .query({ departLat: 4.05, departLon: 9.7, arriveeLat: 3.87, arriveeLon: 11.52 }).expect(200)
      .expect((response) => expect(response.body.alternatives[0].distanceMeters).toBe(12_400));
  });
  it('rejects invalid coordinate ranges', async () => {
    await request(app.getHttpServer() as App).get('/api/v1/itineraires')
      .query({ departLat: 91, departLon: 9.7, arriveeLat: 3.87, arriveeLon: 11.52 }).expect(400);
  });
});