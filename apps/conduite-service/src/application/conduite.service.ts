import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { GEOCODING_PORT, type GeocodingPort } from '../domain/geocoding.port';
import type {
  Coordinates,
  DestinationCandidate,
  PlaceCandidate,
  UsefulPlaceCandidate,
  UsefulPlaceCategory,
} from '../domain/lieu';
import { ROUTING_PORT, type RoutingPort } from '../domain/routing.port';

export interface PlaceSearchResponse {
  results: PlaceCandidate[];
  spellingSuggestion?: string;
}

export interface DestinationSearchResponse {
  results: DestinationCandidate[];
  spellingSuggestion?: string;
  unroutableCount: number;
}

export interface UsefulPlaceSearchResponse {
  results: UsefulPlaceCandidate[];
  unroutableCount: number;
}

@Injectable()
export class ConduiteService {
  constructor(
    @Inject(GEOCODING_PORT) private readonly geocoding: GeocodingPort,
    @Inject(ROUTING_PORT) private readonly routing: RoutingPort,
  ) {}

  async searchPlaces(
    query: string,
    limit: number,
  ): Promise<PlaceSearchResponse> {
    const result = await this.geocoding.search(query, limit);
    return {
      results: result.places.slice(0, limit),
      ...(result.spellingSuggestion
        ? { spellingSuggestion: result.spellingSuggestion }
        : {}),
    };
  }

  async searchDestinations(
    query: string,
    origin: Coordinates,
    limit: number,
  ): Promise<DestinationSearchResponse> {
    const search = await this.geocoding.search(query, limit, origin);
    if (search.places.length === 0) {
      return {
        results: [],
        ...(search.spellingSuggestion
          ? { spellingSuggestion: search.spellingSuggestion }
          : {}),
        unroutableCount: 0,
      };
    }

    const ranked = await this.rankByRoadDistance(origin, search.places);

    return {
      results: ranked.results,
      ...(search.spellingSuggestion
        ? { spellingSuggestion: search.spellingSuggestion }
        : {}),
      unroutableCount: ranked.unroutableCount,
    };
  }

  async searchUsefulPlaces(
    category: UsefulPlaceCategory,
    origin: Coordinates,
    limit: number,
  ): Promise<UsefulPlaceSearchResponse> {
    const places = await this.geocoding.searchByCategory(
      category,
      origin,
      limit,
    );
    const ranked = await this.rankByRoadDistance(origin, places);
    return {
      results: ranked.results,
      unroutableCount: ranked.unroutableCount,
    };
  }

  private async rankByRoadDistance<
    T extends { coordinates: Coordinates },
  >(
    origin: Coordinates,
    places: readonly T[],
  ): Promise<{
    results: Array<T & { distanceMeters: number }>;
    unroutableCount: number;
  }> {
    if (places.length === 0) return { results: [], unroutableCount: 0 };
    const distances = await this.routing.calculateDistances(
      origin,
      places.map((place) => place.coordinates),
    );
    if (distances.length !== places.length) {
      throw new ServiceUnavailableException(
        'Le fournisseur de calcul d’itinéraire a renvoyé une matrice invalide.',
      );
    }

    const routable: Array<{
      place: T;
      distanceMeters: number;
      index: number;
    }> = [];
    for (const [index, distanceMeters] of distances.entries()) {
      if (distanceMeters === null) continue;
      if (!Number.isSafeInteger(distanceMeters) || distanceMeters < 0) {
        throw new ServiceUnavailableException(
          'Le fournisseur de calcul d’itinéraire a renvoyé une distance invalide.',
        );
      }
      routable.push({ place: places[index], distanceMeters, index });
    }
    routable.sort(
      (left, right) =>
        left.distanceMeters - right.distanceMeters || left.index - right.index,
    );
    return {
      results: routable.map(({ place, distanceMeters }) => ({
        ...place,
        distanceMeters,
      })),
      unroutableCount: places.length - routable.length,
    };
  }
}
