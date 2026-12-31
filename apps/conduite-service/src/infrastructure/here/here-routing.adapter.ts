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
import type { Coordinates } from '../../domain/lieu';
import type { RoutingPort } from '../../domain/routing.port';
import { hereRequest } from './here-http';

const MATRIX_URL = 'https://matrix.router.hereapi.com/v8/matrix';

@Injectable()
export class HereRoutingAdapter implements RoutingPort {
  private readonly config;

  constructor(@Inject(ConfigService) config: ConduiteConfigService) {
    this.config = getConduiteConfig(config);
  }

  async calculateDistances(
    origin: Coordinates,
    destinations: readonly Coordinates[],
  ): Promise<readonly (number | null)[]> {
    if (destinations.length === 0) return [];

    const url = new URL(MATRIX_URL);
    url.searchParams.set('async', 'false');
    const response = await hereRequest(url, this.config, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        origins: [{ lat: origin.latitude, lng: origin.longitude }],
        destinations: destinations.map(({ latitude, longitude }) => ({
          lat: latitude,
          lng: longitude,
        })),
        profile: 'carFast',
        regionDefinition: { type: 'world' },
        matrixAttributes: ['distances'],
      }),
    });
    const payload = await readMatrix(response);
    if (
      payload.numOrigins !== 1 ||
      payload.numDestinations !== destinations.length ||
      payload.distances.length !== destinations.length
    ) {
      throw new ServiceUnavailableException(
        'Le fournisseur de calcul d’itinéraire a renvoyé une matrice invalide.',
      );
    }

    return payload.distances.map((distance, index) => {
      const errorCode = payload.errorCodes?.[index] ?? 0;
      if (errorCode !== 0 || !Number.isSafeInteger(distance) || distance < 0) {
        return null;
      }
      return distance;
    });
  }
}

interface HereMatrix {
  numOrigins: number;
  numDestinations: number;
  distances: number[];
  errorCodes?: number[];
}

async function readMatrix(response: Response): Promise<HereMatrix> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new ServiceUnavailableException(
      'Le fournisseur de calcul d’itinéraire a renvoyé une réponse invalide.',
    );
  }
  const root = asRecord(payload);
  const matrix = asRecord(root?.matrix);
  if (
    !matrix ||
    !Number.isInteger(matrix.numOrigins) ||
    !Number.isInteger(matrix.numDestinations) ||
    !Array.isArray(matrix.distances) ||
    !matrix.distances.every((value) => typeof value === 'number') ||
    (matrix.errorCodes !== undefined &&
      (!Array.isArray(matrix.errorCodes) ||
        !matrix.errorCodes.every((value) => Number.isInteger(value))))
  ) {
    throw new ServiceUnavailableException(
      'Le fournisseur de calcul d’itinéraire a renvoyé une réponse invalide.',
    );
  }
  return {
    numOrigins: matrix.numOrigins as number,
    numDestinations: matrix.numDestinations as number,
    distances: matrix.distances as number[],
    ...(Array.isArray(matrix.errorCodes)
      ? { errorCodes: matrix.errorCodes as number[] }
      : {}),
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)
    : undefined;
}
