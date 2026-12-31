export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface PlaceCandidate {
  placeId?: string;
  name: string;
  address: string;
  coordinates: Coordinates;
  category?: string;
}

export interface PlaceSearchResult {
  places: PlaceCandidate[];
  spellingSuggestion?: string;
}

export interface DestinationCandidate extends PlaceCandidate {
  distanceMeters: number;
}

export const USEFUL_PLACE_CATEGORIES = [
  'fuel_station',
  'hotel',
  'hospital',
  'rescue_station',
  'toll',
] as const;

export type UsefulPlaceCategory = (typeof USEFUL_PLACE_CATEGORIES)[number];

export interface UsefulPlaceCandidate {
  name: string;
  address?: string;
  coordinates: Coordinates;
  category: UsefulPlaceCategory;
  distanceMeters: number;
}
