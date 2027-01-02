import {
  BadGatewayException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';

export type PlaceCategory = 'fuel' | 'hotel' | 'hospital' | 'emergency' | 'toll' | 'rest_area';

export interface Place {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  category?: PlaceCategory;
  distanceMeters?: number;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface RouteStep {
  instruction: string;
  roadName: string;
  distanceMeters: number;
  durationSeconds: number;
}

export interface PlannedRoute {
  id: string;
  distanceMeters: number;
  durationSeconds: number;
  steps: RouteStep[];
}

export interface RoutePlan {
  alternatives: PlannedRoute[];
}

interface PhotonFeature {
  properties?: {
    osm_id?: number | string;
    osm_type?: string;
    name?: string;
    country?: string;
    countrycode?: string;
    city?: string;
    district?: string;
    suburb?: string;
    state?: string;
    street?: string;
    housenumber?: string;
    postcode?: string;
    osm_value?: string;
  };
  geometry?: { coordinates?: number[] };
}

interface PhotonResponse {
  features?: PhotonFeature[];
}

interface OsrmStep {
  name?: string;
  distance: number;
  duration: number;
  maneuver?: { type?: string; modifier?: string };
}

interface OsrmResponse {
  code?: string;
  routes?: Array<{
    distance: number;
    duration: number;
    legs?: Array<{ steps?: OsrmStep[] }>;
  }>;
}

const NEARBY_CATEGORIES: Record<PlaceCategory, { query: string; osmTag: string }> = {
  fuel: { query: 'station-service', osmTag: 'amenity:fuel' },
  hotel: { query: 'hôtel', osmTag: 'tourism:hotel' },
  hospital: { query: 'hôpital', osmTag: 'amenity:hospital' },
  emergency: { query: 'poste de secours', osmTag: 'emergency:ambulance_station' },
  toll: { query: 'péage', osmTag: 'barrier:toll_booth' },
  rest_area: { query: 'aire de repos', osmTag: 'highway:services' },
};

@Injectable()
export class ConduiteService {
  private nextGeocodingSlot = 0;
  private geocodingQueue: Promise<void> = Promise.resolve();

  async searchPlaces(query: string, near?: Coordinates): Promise<Place[]> {
    return this.searchPhoton(query, near);
  }

  async searchNearby(category: PlaceCategory, center: Coordinates): Promise<Place[]> {
    const filter = NEARBY_CATEGORIES[category];
    const results = await this.searchPhoton(filter.query, center, filter.osmTag);
    return results.map((place) => ({ ...place, category }));
  }

  async planRoute(origin: Coordinates, destination: Coordinates): Promise<RoutePlan> {
    const endpoint = new URL(
      `/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}`,
      process.env.ROUTING_BASE_URL ?? 'https://router.project-osrm.org',
    );
    endpoint.searchParams.set('steps', 'true');
    endpoint.searchParams.set('overview', 'false');
    endpoint.searchParams.set('alternatives', '2');

    let response: Response;
    try {
      response = await fetch(endpoint, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(15_000),
      });
    } catch {
      throw new ServiceUnavailableException('Le calcul d’itinéraire est momentanément indisponible.');
    }
    if (!response.ok) {
      throw new BadGatewayException('Le fournisseur de calcul d’itinéraire a refusé la requête.');
    }

    const result = (await response.json()) as OsrmResponse;
    if (result.code !== 'Ok' || !result.routes?.length) {
      throw new BadGatewayException('Aucun itinéraire routier n’a été trouvé entre ces deux lieux.');
    }

    return {
      alternatives: result.routes.slice(0, 3).map((route, index) => ({
        id: String(index),
        distanceMeters: route.distance,
        durationSeconds: route.duration,
        steps: (route.legs ?? []).flatMap((leg) =>
          (leg.steps ?? [])
            .filter((step) => step.distance > 0)
            .map((step) => ({
              instruction: this.describeManeuver(step.maneuver),
              roadName: step.name?.trim() ?? '',
              distanceMeters: step.distance,
              durationSeconds: step.duration,
            })),
        ),
      })),
    };
  }

  private async searchPhoton(query: string, near?: Coordinates, osmTag?: string): Promise<Place[]> {
    await this.waitForGeocodingSlot();
    const endpoint = new URL('/api', process.env.GEOCODING_BASE_URL ?? 'https://photon.komoot.io');
    endpoint.searchParams.set('q', query);
    endpoint.searchParams.set('limit', '8');
    endpoint.searchParams.set('lang', 'fr');
    endpoint.searchParams.set('bbox', '8.3,1.5,16.3,13.1');
    if (near) {
      endpoint.searchParams.set('lat', String(near.latitude));
      endpoint.searchParams.set('lon', String(near.longitude));
      endpoint.searchParams.set('zoom', '13');
    }
    if (osmTag) endpoint.searchParams.set('osm_tag', osmTag);

    let response: Response;
    try {
      response = await fetch(endpoint, {
        headers: {
          Accept: 'application/json',
          'Accept-Language': 'fr',
          'User-Agent': process.env.GEOCODING_USER_AGENT ?? 'LightWayCameroon/1.0',
        },
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new ServiceUnavailableException('La recherche de lieux est momentanément indisponible.');
    }
    if (!response.ok) {
      throw new BadGatewayException('Le fournisseur de recherche de lieux a refusé la requête.');
    }

    const body = (await response.json()) as PhotonResponse;
    const places = (body.features ?? []).flatMap((feature) => {
      const properties = feature.properties;
      const coordinates = feature.geometry?.coordinates;
      const longitude = Number(coordinates?.[0]);
      const latitude = Number(coordinates?.[1]);
      const countryCode = properties?.countrycode?.toLowerCase();
      if (!properties || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        (countryCode && countryCode !== 'cm')) return [];

      const name = properties.name?.trim() || properties.street?.trim() || properties.city?.trim();
      if (!name) return [];
      const street = [properties.housenumber, properties.street].filter(Boolean).join(' ');
      const address = [...new Set([name, street, properties.suburb, properties.district, properties.city, properties.state, properties.country].filter(Boolean))].join(', ');
      const distanceMeters = near ? this.distanceMeters(near, { latitude, longitude }) : undefined;
      return [{
        id: `${properties.osm_type ?? 'place'}:${properties.osm_id ?? `${latitude}:${longitude}`}`,
        name,
        address,
        latitude,
        longitude,
        ...(distanceMeters === undefined ? {} : { distanceMeters }),
      }];
    });
    return near ? places.sort((a, b) => (a.distanceMeters ?? 0) - (b.distanceMeters ?? 0)) : places;
  }

  private distanceMeters(a: Coordinates, b: Coordinates): number {
    const radians = (degrees: number) => (degrees * Math.PI) / 180;
    const deltaLat = radians(b.latitude - a.latitude);
    const deltaLon = radians(b.longitude - a.longitude);
    const firstLat = radians(a.latitude);
    const secondLat = radians(b.latitude);
    const value = Math.sin(deltaLat / 2) ** 2 + Math.cos(firstLat) * Math.cos(secondLat) * Math.sin(deltaLon / 2) ** 2;
    return Math.round(6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value)));
  }

  private async waitForGeocodingSlot(): Promise<void> {
    let release!: () => void;
    const previous = this.geocodingQueue;
    this.geocodingQueue = new Promise<void>((resolve) => { release = resolve; });
    await previous;
    try {
      const waitMs = Math.max(0, this.nextGeocodingSlot - Date.now());
      if (waitMs > 0) await new Promise((resolve) => setTimeout(resolve, waitMs));
      this.nextGeocodingSlot = Date.now() + 1_000;
    } finally {
      release();
    }
  }

  private describeManeuver(maneuver: OsrmStep['maneuver']): string {
    const modifier = maneuver?.modifier;
    const direction = modifier === 'left' ? 'à gauche'
      : modifier === 'right' ? 'à droite'
        : modifier === 'slight left' ? 'légèrement à gauche'
          : modifier === 'slight right' ? 'légèrement à droite'
            : modifier === 'uturn' ? 'faites demi-tour' : '';
    const type = maneuver?.type;
    if (type === 'depart') return 'Démarrez';
    if (type === 'arrive') return 'Vous êtes arrivé à destination';
    if (type === 'roundabout' || type === 'rotary') return direction ? `Prenez le rond-point ${direction}` : 'Prenez le rond-point';
    if (type === 'merge') return direction ? `Rejoignez la voie ${direction}` : 'Rejoignez la voie';
    if (type === 'fork') return direction ? `Prenez la branche ${direction}` : 'Prenez la branche indiquée';
    if (type === 'end of road') return direction ? `Au bout de la route, tournez ${direction}` : 'Continuez au bout de la route';
    if (type === 'new name' || type === 'continue') return 'Continuez tout droit';
    if (type === 'turn') return direction ? `Tournez ${direction}` : 'Continuez';
    return 'Continuez votre trajet';
  }
}