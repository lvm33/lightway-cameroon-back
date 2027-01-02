import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import { ConduiteService } from './conduite.service';

const feature = (id: number, name: string, longitude: number, latitude: number) => ({
  properties: { osm_id: id, osm_type: 'N', name, city: 'Douala', country: 'Cameroon', countrycode: 'CM' },
  geometry: { coordinates: [longitude, latitude] },
});

describe('ConduiteService', () => {
  const originalFetch = global.fetch;
  const originalGeocodingUrl = process.env.GEOCODING_BASE_URL;
  const originalRoutingUrl = process.env.ROUTING_BASE_URL;

  beforeEach(() => {
    process.env.GEOCODING_BASE_URL = 'https://geocode.test';
    process.env.ROUTING_BASE_URL = 'https://route.test';
  });
  afterEach(() => {
    global.fetch = originalFetch;
    if (originalGeocodingUrl === undefined) delete process.env.GEOCODING_BASE_URL;
    else process.env.GEOCODING_BASE_URL = originalGeocodingUrl;
    if (originalRoutingUrl === undefined) delete process.env.ROUTING_BASE_URL;
    else process.env.ROUTING_BASE_URL = originalRoutingUrl;
  });

  it('normalizes Photon results and orders them by distance from a chosen point', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [feature(1, 'Bafoussam', 10, 5), feature(2, 'Douala', 9.7, 4.05)] }) }) as typeof fetch;
    const result = await new ConduiteService().searchPlaces('Douala', { latitude: 4.05, longitude: 9.7 });
    expect(result.map(({ name }) => name)).toEqual(['Douala', 'Bafoussam']);
    expect(result[0]).toMatchObject({ id: 'N:2', name: 'Douala', address: 'Douala, Cameroon', distanceMeters: 0 });
    expect(global.fetch).toHaveBeenCalledWith(expect.objectContaining({ searchParams: expect.any(URLSearchParams) }), expect.objectContaining({ headers: expect.objectContaining({ 'User-Agent': 'LightWayCameroon/1.0' }) }));
  });

  it('finds nearby categorized services', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [feature(7, 'Station-service A', 9.71, 4.05)] }) }) as typeof fetch;
    await expect(new ConduiteService().searchNearby('fuel', { latitude: 4.05, longitude: 9.7 })).resolves.toMatchObject([
      { id: 'N:7', name: 'Station-service A', category: 'fuel', distanceMeters: expect.any(Number) },
    ]);
    expect(global.fetch).toHaveBeenCalledWith(expect.objectContaining({ searchParams: expect.objectContaining({ get: expect.any(Function) }) }), expect.any(Object));
  });

  it('returns at most two alternatives with French steps', async () => {
    const route = (distance: number) => ({ distance, duration: 1_800, legs: [{ steps: [
      { name: '', distance: 0, duration: 0, maneuver: { type: 'depart' } },
      { name: 'N3', distance, duration: 1_800, maneuver: { type: 'turn', modifier: 'right' } },
    ] }] });
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ code: 'Ok', routes: [route(12_400), route(14_000), route(16_000), route(18_000)] }) }) as typeof fetch;
    await expect(new ConduiteService().planRoute(
      { latitude: 4.05, longitude: 9.7 }, { latitude: 3.85, longitude: 11.5 },
    )).resolves.toEqual({ alternatives: [12_400, 14_000, 16_000].map((distance, index) => ({
      id: String(index), distanceMeters: distance, durationSeconds: 1_800,
      steps: [{ instruction: 'Tournez à droite', roadName: 'N3', distanceMeters: distance, durationSeconds: 1_800 }],
    })) });
  });

  it('reports when the geocoding provider is unavailable', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline')) as typeof fetch;
    await expect(new ConduiteService().searchPlaces('Douala')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('reports when no road route exists', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ code: 'NoRoute' }) }) as typeof fetch;
    await expect(new ConduiteService().planRoute(
      { latitude: 4.05, longitude: 9.7 }, { latitude: 3.85, longitude: 11.5 },
    )).rejects.toBeInstanceOf(BadGatewayException);
  });
});