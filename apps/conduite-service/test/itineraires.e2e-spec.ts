import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import RedisMock from 'ioredis-mock';
import request from 'supertest';
import { ConduiteServiceModule } from '../src/conduite-service.module';
import { OSRM_CONFIG } from '../src/modules/cartographie/data-access/osrm.adapter';
import { REDIS_CLIENT } from '../src/core/redis/redis.service';

const ROUTE = '/api/v1/conduite/itineraires';
const YAOUNDE = { lat: 3.8667, lon: 11.5174 };
const DOUALA = { lat: 4.0511, lon: 9.7043 };
const OK = readFileSync(join(__dirname, 'osrm-yaounde-douala.json'), 'utf8');

describe('POST /api/v1/conduite/itineraires (e2e)', () => {
  let app: INestApplication;
  let osrm: Server;
  const redis = new RedisMock();
  /** Réponses successives du faux OSRM ; null : aucune réponse. */
  let reponses: (string | null)[] = [];
  let urls: URL[] = [];

  beforeAll(async () => {
    osrm = createServer((req, res) => {
      urls.push(new URL(req.url!, 'http://osrm'));
      const corps = reponses.shift();
      if (corps) res.end(corps);
    });
    await new Promise<void>((r) => osrm.listen(0, '127.0.0.1', r));
    const { port } = osrm.address() as AddressInfo;
    const module = await Test.createTestingModule({
      imports: [ConduiteServiceModule],
    })
      .overrideProvider(REDIS_CLIENT)
      .useValue(redis)
      .overrideProvider(OSRM_CONFIG)
      .useValue({ url: `http://127.0.0.1:${port}`, delaiMaxMs: 1000 })
      .compile();
    app = module.createNestApplication();
    await app.init();
  }, 30_000);

  afterAll(async () => {
    await app.close();
    osrm.closeAllConnections();
    osrm.close();
  });

  beforeEach(() => {
    reponses = [OK];
    urls = [];
  });

  const appeler = (corps: object) =>
    request(app.getHttpServer()).post(ROUTE).send(corps);

  it('calcule un itinéraire et le conserve 30 minutes', async () => {
    const { body } = await appeler({
      origine: YAOUNDE,
      destination: DOUALA,
    }).expect(200);

    const { id, itineraires } = body as {
      id: string;
      itineraires: { etapes: unknown[]; distanceM: number }[];
    };
    expect(itineraires[0].distanceM).toBe(240627);
    expect(itineraires[0].etapes.length).toBeGreaterThan(5);
    expect(urls[0].pathname).toBe(
      '/route/v1/driving/11.5174,3.8667;9.7043,4.0511',
    );
    expect(urls[0].searchParams.get('geometries')).toBe('polyline6');
    expect(urls[0].searchParams.has('bearings')).toBe(false);
    expect(await redis.ttl(`itineraire:${id}`)).toBeGreaterThan(1790);
  });

  it('transmet le cap lors d’un recalcul, puis accepte un demi-tour s’il n’y a pas d’autre route', async () => {
    reponses = ['{"code":"NoSegment"}', OK];
    await appeler({ origine: YAOUNDE, destination: DOUALA, cap: 270 }).expect(
      200,
    );
    expect(urls.map((u) => u.searchParams.get('bearings'))).toEqual([
      '270,45;',
      null,
    ]);
  });

  it('refuse un point hors du Cameroun sans appeler OSRM', async () => {
    const { body } = await appeler({
      origine: YAOUNDE,
      destination: { lat: 48.85, lon: 2.35 },
    }).expect(422);
    expect((body as { code: string }).code).toBe('HORS_ZONE_COUVERTE');
    expect(urls).toHaveLength(0);
  });

  it.each([
    ['{"code":"NoRoute"}', 422, 'AUCUN_ITINERAIRE'],
    ['{"code":"InvalidQuery"}', 503, 'MOTEUR_ROUTAGE_INDISPONIBLE'],
    ['<html>', 503, 'MOTEUR_ROUTAGE_INDISPONIBLE'],
    [null, 503, 'MOTEUR_ROUTAGE_INDISPONIBLE'],
  ])('OSRM répond %s → %i %s', async (reponse, status, code) => {
    reponses = [reponse];
    const res = await appeler({ origine: YAOUNDE, destination: DOUALA });
    expect([res.status, (res.body as { code: string }).code]).toEqual([
      status,
      code,
    ]);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('détaille les champs invalides', async () => {
    const { body } = await appeler({
      origine: { lat: 'x', lon: 11 },
      cap: 400,
    }).expect(400);
    const champs = (body as { erreurs: { champ: string }[] }).erreurs.map(
      (e) => e.champ,
    );
    expect(champs).toEqual(
      expect.arrayContaining(['origine.lat', 'destination', 'cap']),
    );
  });
});
