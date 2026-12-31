import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import type { ConduiteConfig } from '../../config/conduite-config';
import { HereGeocodingAdapter } from './here-geocoding.adapter';
import { HereRoutingAdapter } from './here-routing.adapter';
import { USEFUL_PLACE_CATEGORIES } from '../../domain/lieu';

const config: ConduiteConfig = {
  nodeEnv: 'test',
  port: 3003,
  jwt: {
    jwksUrl: 'http://localhost:3001/.well-known/jwks.json',
    issuer: 'lightway-identite',
    audience: 'lightway-api',
  },
  here: { apiKey: 'test-only', timeoutMs: 20_000 },
};

function configService(): ConfigService<{ conduite: ConduiteConfig }, true> {
  return new ConfigService<{ conduite: ConduiteConfig }, true>(
    { conduite: config },
  );
}

describe('HERE adapters', () => {
  afterEach(() => jest.restoreAllMocks());

  it('geocodes in Cameroon and only supplies an origin when it was manually selected', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              id: 'here:place:bonapriso',
              title: 'Bonapriso',
              address: { label: 'Douala, Littoral, Cameroun' },
              position: { lat: 4.03, lng: 9.7 },
              categories: [{ name: 'Quartier' }],
            },
          ],
        }),
        { status: 200 },
      ),
    );
    const adapter = new HereGeocodingAdapter(configService());

    const result = await adapter.search('Bonapriso', 10, {
      latitude: 4.03,
      longitude: 9.7,
    });

    expect(result.places[0]).toEqual({
      placeId: 'here:place:bonapriso',
      name: 'Bonapriso',
      address: 'Douala, Littoral, Cameroun',
      coordinates: { latitude: 4.03, longitude: 9.7 },
      category: 'Quartier',
    });
    const requestUrl = requestUrlFrom(fetch.mock.calls[0][0]);
    expect(requestUrl.searchParams.get('in')).toBe('countryCode:CMR');
    expect(requestUrl.searchParams.get('at')).toBe('4.03,9.7');
    expect(requestUrl.searchParams.get('q')).toBe('Bonapriso');
  });

  it('returns a provider spelling suggestion when Discover has no matching place', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [] }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ items: [{ title: 'Bonapriso, Douala' }] }),
          { status: 200 },
        ),
      );
    const adapter = new HereGeocodingAdapter(configService());

    await expect(adapter.search('Bonaprizo', 10)).resolves.toEqual({
      places: [],
      spellingSuggestion: 'Bonapriso, Douala',
    });
  });

  it.each([
    ['fuel_station', '700-7600-0116'],
    ['hotel', '500-5000-0000'],
    ['hospital', '800-8000-0159'],
    ['rescue_station', '700-7300-0280'],
    ['toll', '400-4100-0326'],
  ] as const)(
    'uses the HERE Browse category for %s and accepts an unavailable address',
    async (category, hereCategory) => {
      const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(
          JSON.stringify({
            items: [
              {
                title: 'Lieu utile',
                position: { lat: 4.03, lng: 9.7 },
              },
            ],
          }),
          { status: 200 },
        ),
      );
      const adapter = new HereGeocodingAdapter(configService());

      await expect(
        adapter.searchByCategory(category, { latitude: 4, longitude: 9 }, 10),
      ).resolves.toEqual([
        {
          name: 'Lieu utile',
          coordinates: { latitude: 4.03, longitude: 9.7 },
          category,
        },
      ]);

      const requestUrl = requestUrlFrom(fetch.mock.calls[0][0]);
      expect(requestUrl.pathname).toBe('/v1/browse');
      expect(requestUrl.searchParams.get('at')).toBe('4,9');
      expect(requestUrl.searchParams.get('area')).toBe('countryCode:CMR');
      expect(requestUrl.searchParams.get('categories')).toBe(hereCategory);
      expect(requestUrl.searchParams.get('limit')).toBe('10');
    },
  );

  it('rejects an invalid HERE Browse payload instead of returning an empty list', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ items: null }), { status: 200 }),
    );
    const adapter = new HereGeocodingAdapter(configService());

    await expect(
      adapter.searchByCategory(
        USEFUL_PLACE_CATEGORIES[0],
        { latitude: 4, longitude: 9 },
        10,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('surfaces HERE Browse provider failures', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ title: 'Service unavailable' }), {
        status: 503,
      }),
    );
    const adapter = new HereGeocodingAdapter(configService());

    await expect(
      adapter.searchByCategory(
        'hospital',
        { latitude: 4, longitude: 9 },
        10,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('requests a carFast distance matrix and maps route failures to null', async () => {
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          matrix: {
            numOrigins: 1,
            numDestinations: 2,
            distances: [1600, 0],
            errorCodes: [0, 3],
          },
        }),
        { status: 200 },
      ),
    );
    const adapter = new HereRoutingAdapter(configService());

    await expect(
      adapter.calculateDistances(
        { latitude: 4, longitude: 9 },
        [
          { latitude: 4.1, longitude: 9.1 },
          { latitude: 4.2, longitude: 9.2 },
        ],
      ),
    ).resolves.toEqual([1600, null]);

    const requestUrl = requestUrlFrom(fetch.mock.calls[0][0]);
    expect(requestUrl.searchParams.get('async')).toBe('false');
    const requestOptions = fetch.mock.calls[0][1] as RequestInit;
    if (typeof requestOptions.body !== 'string') {
      throw new Error('Expected the HERE matrix request to have a JSON body');
    }
    const body = JSON.parse(requestOptions.body) as {
      profile: string;
      matrixAttributes: string[];
      regionDefinition: { type: string };
    };
    expect(body).toMatchObject({
      profile: 'carFast',
      matrixAttributes: ['distances'],
      regionDefinition: { type: 'world' },
    });
  });

  function requestUrlFrom(input: RequestInfo | URL): URL {
    if (input instanceof URL) return input;
    if (input instanceof Request) return new URL(input.url);
    return new URL(input);
  }

  it('fails explicitly when the HERE key is absent', async () => {
    const noKey = new ConfigService<{ conduite: ConduiteConfig }, true>({
      conduite: { ...config, here: { ...config.here, apiKey: undefined } },
    });
    const adapter = new HereGeocodingAdapter(noKey);

    await expect(adapter.search('Douala', 10)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
