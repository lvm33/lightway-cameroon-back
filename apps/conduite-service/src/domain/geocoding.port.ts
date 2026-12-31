import type {
  Coordinates,
  PlaceSearchResult,
  UsefulPlaceCandidate,
  UsefulPlaceCategory,
} from './lieu';

export const GEOCODING_PORT = Symbol('GEOCODING_PORT');

export interface GeocodingPort {
  search(
    query: string,
    limit: number,
    origin?: Coordinates,
  ): Promise<PlaceSearchResult>;
  searchByCategory(
    category: UsefulPlaceCategory,
    origin: Coordinates,
    limit: number,
  ): Promise<Omit<UsefulPlaceCandidate, 'distanceMeters'>[]>;
}
