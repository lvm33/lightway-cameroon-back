import { ServiceUnavailableException } from '@nestjs/common';
import { ConduiteService } from './conduite.service';
import type { GeocodingPort } from '../domain/geocoding.port';
import type { RoutingPort } from '../domain/routing.port';
import { USEFUL_PLACE_CATEGORIES } from '../domain/lieu';

const places = [
  {
    name: 'Destination A',
    address: 'Douala, Cameroun',
    coordinates: { latitude: 4.02, longitude: 9.71 },
  },
  {
    name: 'Destination B',
    address: 'Douala, Cameroun',
    coordinates: { latitude: 4.03, longitude: 9.72 },
  },
  {
    name: 'Destination C',
    address: 'Douala, Cameroun',
    coordinates: { latitude: 4.04, longitude: 9.73 },
  },
];

describe('ConduiteService', () => {
  let geocoding: jest.Mocked<GeocodingPort>;
  let routing: jest.Mocked<RoutingPort>;
  let service: ConduiteService;

  beforeEach(() => {
    geocoding = {
      search: jest.fn(),
      searchByCategory: jest.fn(),
    };
    routing = { calculateDistances: jest.fn() };
    service = new ConduiteService(geocoding, routing);
  });

  it('returns a manual departure search without routing or a GPS origin', async () => {
    geocoding.search.mockResolvedValue({
      places: [places[0]],
      spellingSuggestion: 'Destination A',
    });

    await expect(service.searchPlaces('destination', 10)).resolves.toEqual({
      results: [places[0]],
      spellingSuggestion: 'Destination A',
    });
    expect(geocoding.search.mock.calls).toEqual([['destination', 10]]);
    expect(routing.calculateDistances.mock.calls).toHaveLength(0);
  });

  it('sorts destinations using only road distances and counts unroutable places', async () => {
    geocoding.search.mockResolvedValue({ places });
    routing.calculateDistances.mockResolvedValue([5400, null, 1200]);

    await expect(
      service.searchDestinations(
        'destination',
        { latitude: 4, longitude: 9 },
        10,
      ),
    ).resolves.toEqual({
      results: [
        { ...places[2], distanceMeters: 1200 },
        { ...places[0], distanceMeters: 5400 },
      ],
      unroutableCount: 1,
    });
    expect(geocoding.search.mock.calls).toEqual([
      ['destination', 10, { latitude: 4, longitude: 9 }],
    ]);
    expect(routing.calculateDistances.mock.calls).toEqual([
      [{ latitude: 4, longitude: 9 }, places.map((place) => place.coordinates)],
    ]);
  });

  it('returns a successful empty search without calling routing', async () => {
    geocoding.search.mockResolvedValue({ places: [] });

    await expect(
      service.searchDestinations(
        'inconnu',
        { latitude: 4, longitude: 9 },
        10,
      ),
    ).resolves.toEqual({ results: [], unroutableCount: 0 });
    expect(routing.calculateDistances.mock.calls).toHaveLength(0);
  });

  it('rejects malformed or invalid route distances instead of fabricating a result', async () => {
    geocoding.search.mockResolvedValue({ places: [places[0]] });
    routing.calculateDistances.mockResolvedValue([Number.NaN]);

    await expect(
      service.searchDestinations(
        'destination',
        { latitude: 4, longitude: 9 },
        10,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it.each(USEFUL_PLACE_CATEGORIES)(
    'searches the provider for the selected %s category and ranks by road distance',
    async (category) => {
      const candidates = [
        {
          name: 'Lieu A',
          address: 'Douala',
          category,
          coordinates: { latitude: 4.1, longitude: 9.7 },
        },
        {
          name: 'Lieu B',
          category,
          coordinates: { latitude: 4.2, longitude: 9.8 },
        },
      ];
      const origin = { latitude: 4, longitude: 9 };
      geocoding.searchByCategory.mockResolvedValue(candidates);
      routing.calculateDistances.mockResolvedValue([5400, 1200]);

      await expect(
        service.searchUsefulPlaces(category, origin, 10),
      ).resolves.toEqual({
        results: [
          { ...candidates[1], distanceMeters: 1200 },
          { ...candidates[0], distanceMeters: 5400 },
        ],
        unroutableCount: 0,
      });
      expect(geocoding.searchByCategory.mock.calls).toEqual([
        [category, origin, 10],
      ]);
    },
  );

  it('does not request routes when a category has no results', async () => {
    geocoding.searchByCategory.mockResolvedValue([]);

    await expect(
      service.searchUsefulPlaces(
        'hospital',
        { latitude: 4, longitude: 9 },
        10,
      ),
    ).resolves.toEqual({ results: [], unroutableCount: 0 });
    expect(routing.calculateDistances.mock.calls).toHaveLength(0);
  });
});
