import type { Position } from '../modules/cartographie/business/moteur-routage.port';

/** Rectangle qui contient le Cameroun ; les routes au-delà de la frontière ne sont pas dans l'extrait OSM. */
const CAMEROUN = { latMin: 1.6, latMax: 13.1, lonMin: 8.4, lonMax: 16.2 };

export function estAuCameroun({ lat, lon }: Position): boolean {
  return (
    lat >= CAMEROUN.latMin &&
    lat <= CAMEROUN.latMax &&
    lon >= CAMEROUN.lonMin &&
    lon <= CAMEROUN.lonMax
  );
}
