import type { Itineraire } from '../../cartographie/business/moteur-routage.port';

export const CACHE_ITINERAIRES = Symbol('CACHE_ITINERAIRES');

/** Conservation des itinéraires calculés pendant 30 minutes (résumé de prévention). */
export interface CacheItineraires {
  enregistrer(id: string, itineraires: Itineraire[]): Promise<void>;
}
