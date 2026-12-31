import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  getConduiteConfig,
  type ConduiteConfigService,
} from '../../config/conduite-config';
import type {
  Coordinates,
  PlaceCandidate,
  PlaceSearchResult,
  UsefulPlaceCategory,
} from '../../domain/lieu';
import type { GeocodingPort } from '../../domain/geocoding.port';
import { hereRequest } from './here-http';

const DISCOVER_URL = 'https://discover.search.hereapi.com/v1/discover';
const AUTOSUGGEST_URL = 'https://autosuggest.search.hereapi.com/v1/autosuggest';
const BROWSE_URL = 'https://browse.search.hereapi.com/v1/browse';

const HERE_CATEGORY_IDS: Record<UsefulPlaceCategory, readonly string[]> = {
  fuel_station: ['700-7600-0116'],
  hotel: ['500-5000-0000'],
  hospital: ['800-8000-0159'],
  rescue_station: ['700-7300-0280'],
  toll: ['400-4100-0326'],
};

@Injectable()
export class HereGeocodingAdapter implements GeocodingPort {
  private readonly config;

  constructor(@Inject(ConfigService) config: ConduiteConfigService) {
    this.config = getConduiteConfig(config);
  }

  async search(
    query: string,
    limit: number,
    origin?: Coordinates,
  ): Promise<PlaceSearchResult> {
    const url = this.searchUrl(DISCOVER_URL, query, limit, origin);
    const response = await hereRequest(url, this.config);
    const payload = await readJson(response);
    const places = readPlaces(payload).slice(0, limit);
    if (places.length > 0) return { places };

    const suggestionResponse = await hereRequest(
      this.searchUrl(AUTOSUGGEST_URL, query, 1, origin),
      this.config,
    );
    const suggestionPayload = await readJson(suggestionResponse);
    const suggestion = readSuggestion(suggestionPayload, query);
    return { places, ...(suggestion ? { spellingSuggestion: suggestion } : {}) };
  }

  async searchByCategory(
    category: UsefulPlaceCategory,
    origin: Coordinates,
    limit: number,
  ) {
    const url = new URL(BROWSE_URL);
    url.searchParams.set('at', `${origin.latitude},${origin.longitude}`);
    url.searchParams.set('area', 'countryCode:CMR');
    url.searchParams.set('categories', HERE_CATEGORY_IDS[category].join(','));
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('lang', 'fr-FR');
    const response = await hereRequest(url, this.config);
    return readBrowsePlaces(await readJson(response), category).slice(0, limit);
  }

  private searchUrl(
    endpoint: string,
    query: string,
    limit: number,
    origin?: Coordinates,
  ): URL {
    const url = new URL(endpoint);
    url.searchParams.set('q', query);
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('in', 'countryCode:CMR');
    url.searchParams.set('lang', 'fr-FR');
    if (origin) {
      url.searchParams.set('at', `${origin.latitude},${origin.longitude}`);
    }
    return url;
  }
}

function readBrowsePlaces(
  payload: unknown,
  category: UsefulPlaceCategory,
): Array<{
  name: string;
  address?: string;
  coordinates: Coordinates;
  category: UsefulPlaceCategory;
}> {
  const record = asRecord(payload);
  if (!record || !Array.isArray(record.items)) {
    throw new ServiceUnavailableException(
      'Le fournisseur de géocodage a renvoyé une réponse invalide.',
    );
  }

  return record.items.flatMap((item) => {
    const candidate = asRecord(item);
    const position = asRecord(candidate?.position);
    const name = nonEmptyString(candidate?.title);
    const latitude = finiteNumber(position?.lat);
    const longitude = finiteNumber(position?.lng);
    if (
      !name ||
      latitude === undefined ||
      longitude === undefined ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return [];
    }

    const address = nonEmptyString(asRecord(candidate?.address)?.label);
    return [
      {
        name,
        ...(address ? { address } : {}),
        coordinates: { latitude, longitude },
        category,
      },
    ];
  });
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    throw new ServiceUnavailableException(
      'Le fournisseur de géocodage a renvoyé une réponse invalide.',
    );
  }
}

function readPlaces(payload: unknown): PlaceCandidate[] {
  const record = asRecord(payload);
  if (!record || !Array.isArray(record.items)) {
    throw new ServiceUnavailableException(
      'Le fournisseur de géocodage a renvoyé une réponse invalide.',
    );
  }

  return record.items.flatMap((item): PlaceCandidate[] => {
    const candidate = asRecord(item);
    const address = asRecord(candidate?.address);
    const position = asRecord(candidate?.position);
    const name = nonEmptyString(candidate?.title);
    const placeId = nonEmptyString(candidate?.id);
    const label = nonEmptyString(address?.label);
    const latitude = finiteNumber(position?.lat);
    const longitude = finiteNumber(position?.lng);
    if (
      !name ||
      !label ||
      latitude === undefined ||
      longitude === undefined ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return [];
    }

    const category = readFirstCategory(candidate?.categories);
    return [
      {
        ...(placeId ? { placeId } : {}),
        name,
        address: label,
        coordinates: { latitude, longitude },
        ...(category ? { category } : {}),
      },
    ];
  });
}

function readSuggestion(payload: unknown, query: string): string | undefined {
  const record = asRecord(payload);
  const firstItem = Array.isArray(record?.items)
    ? asRecord(record.items[0])
    : undefined;
  const title = nonEmptyString(firstItem?.title);
  return title && title.toLocaleLowerCase() !== query.toLocaleLowerCase()
    ? title
    : undefined;
}

function readFirstCategory(value: unknown): string | undefined {
  if (!Array.isArray(value)) return undefined;
  for (const item of value) {
    const category = nonEmptyString(asRecord(item)?.name);
    if (category) return category;
  }
  return undefined;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : undefined;
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
