import {
  BadRequestException,
  Controller,
  Get,
  Query,
} from '@nestjs/common';
import { ConduiteService, type PlaceCategory } from './conduite.service';

const placeCategories = new Set<PlaceCategory>([
  'fuel', 'hotel', 'hospital', 'emergency', 'toll', 'rest_area',
]);

@Controller('api/v1')
export class ConduiteController {
  constructor(private readonly conduiteService: ConduiteService) {}

  @Get('lieux/recherche')
  searchPlaces(
    @Query('q') query: string | undefined,
    @Query('lat') latitude: string | undefined,
    @Query('lon') longitude: string | undefined,
  ) {
    if (!query || query.trim().length < 3 || query.trim().length > 120) {
      throw new BadRequestException(
        'La recherche doit contenir entre 3 et 120 caractères.',
      );
    }
    const near = this.parseCoordinates(latitude, longitude);
    return this.conduiteService.searchPlaces(query.trim(), near);
  }

  @Get('lieux/proches')
  searchNearby(
    @Query('categorie') category: string | undefined,
    @Query('lat') latitude: string | undefined,
    @Query('lon') longitude: string | undefined,
  ) {
    if (!category || !placeCategories.has(category as PlaceCategory)) {
      throw new BadRequestException('La catégorie de lieu est invalide.');
    }
    const center = this.parseCoordinates(latitude, longitude);
    if (!center) throw new BadRequestException('Le point de recherche est invalide.');
    return this.conduiteService.searchNearby(category as PlaceCategory, center);
  }

  @Get('itineraires')
  planRoute(
    @Query('departLat') departLat: string | undefined,
    @Query('departLon') departLon: string | undefined,
    @Query('arriveeLat') arriveeLat: string | undefined,
    @Query('arriveeLon') arriveeLon: string | undefined,
  ) {
    const coordinates = [departLat, departLon, arriveeLat, arriveeLon].map(
      (value) => (value === undefined ? Number.NaN : Number(value)),
    );
    const [originLatitude, originLongitude, destinationLatitude, destinationLongitude] =
      coordinates;

    if (
      !Number.isFinite(originLatitude) ||
      !Number.isFinite(originLongitude) ||
      !Number.isFinite(destinationLatitude) ||
      !Number.isFinite(destinationLongitude) ||
      Math.abs(originLatitude) > 90 ||
      Math.abs(destinationLatitude) > 90 ||
      Math.abs(originLongitude) > 180 ||
      Math.abs(destinationLongitude) > 180
    ) {
      throw new BadRequestException('Les coordonnées du trajet sont invalides.');
    }

    return this.conduiteService.planRoute(
      { latitude: originLatitude, longitude: originLongitude },
      { latitude: destinationLatitude, longitude: destinationLongitude },
    );
  }

  private parseCoordinates(latitude: string | undefined, longitude: string | undefined) {
    if (latitude === undefined && longitude === undefined) return undefined;
    const lat = Number(latitude);
    const lon = Number(longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      throw new BadRequestException('Les coordonnées du point de recherche sont invalides.');
    }
    return { latitude: lat, longitude: lon };
  }
}
