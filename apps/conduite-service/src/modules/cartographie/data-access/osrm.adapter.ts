import { Inject, Injectable, Logger } from '@nestjs/common';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import { estPolylineValide } from '../../../shared/polyline6';
import type {
  DemandeItineraire,
  Itineraire,
  MoteurRoutagePort,
} from '../business/moteur-routage.port';
import { traduireRoute } from './osrm.traduction';
import type { OsrmReponse } from './osrm.types';

export const OSRM_CONFIG = Symbol('OSRM_CONFIG');

export interface OsrmConfig {
  url: string;
  delaiMaxMs: number;
}

/** Tolérance autour du cap du véhicule, en degrés. */
const TOLERANCE_CAP_DEG = 45;
const NOMBRE_ALTERNATIVES = 2;

/** Moteur OSRM auto-hébergé. Les coordonnées ne sont jamais journalisées. */
@Injectable()
export class OsrmAdapter implements MoteurRoutagePort {
  private readonly logger = new Logger(OsrmAdapter.name);

  constructor(@Inject(OSRM_CONFIG) private readonly config: OsrmConfig) {}

  async calculer(demande: DemandeItineraire): Promise<Itineraire[]> {
    let reponse = await this.interroger(demande);
    // Aucune route orientée dans le sens de marche : on accepte un demi-tour.
    if (!reponse.routes?.length && demande.cap !== undefined) {
      reponse = await this.interroger({ ...demande, cap: undefined });
    }
    if (!reponse.routes?.length) throw new ErreurMetier('AUCUN_ITINERAIRE');
    if (!reponse.routes.every((r) => estPolylineValide(r.geometry))) {
      this.logger.error('Géométrie OSRM illisible');
      throw new ErreurMetier('MOTEUR_ROUTAGE_INDISPONIBLE');
    }
    return reponse.routes.map(traduireRoute);
  }

  private async interroger(demande: DemandeItineraire): Promise<OsrmReponse> {
    const { origine, destination, cap, alternatives, eviterPeages } = demande;
    const parametres = new URLSearchParams({
      overview: 'full',
      geometries: 'polyline6',
      steps: 'true',
      alternatives: alternatives ? String(NOMBRE_ALTERNATIVES) : 'false',
    });
    if (cap !== undefined)
      parametres.set('bearings', `${Math.round(cap)},${TOLERANCE_CAP_DEG};`);
    if (eviterPeages) parametres.set('exclude', 'toll');
    const points = `${origine.lon},${origine.lat};${destination.lon},${destination.lat}`;

    let corps: OsrmReponse;
    try {
      const http = await fetch(
        `${this.config.url}/route/v1/driving/${points}?${parametres.toString()}`,
        { signal: AbortSignal.timeout(this.config.delaiMaxMs) },
      );
      corps = (await http.json()) as OsrmReponse;
    } catch (erreur) {
      this.logger.error(`OSRM ne répond pas : ${(erreur as Error).name}`);
      throw new ErreurMetier('MOTEUR_ROUTAGE_INDISPONIBLE');
    }
    if (corps.code === 'Ok') return corps;
    if (corps.code === 'NoRoute' || corps.code === 'NoSegment')
      return { code: corps.code };
    this.logger.error(`Réponse OSRM inattendue : ${String(corps.code)}`);
    throw new ErreurMetier('MOTEUR_ROUTAGE_INDISPONIBLE');
  }
}
