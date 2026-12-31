import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { estAuCameroun } from '../../../shared/emprise';
import { ErreurMetier } from '../../../shared/erreurs/erreur-metier';
import {
  type DemandeItineraire,
  type Itineraire,
  MOTEUR_ROUTAGE,
  type MoteurRoutagePort,
} from '../../cartographie/business/moteur-routage.port';
import { CACHE_ITINERAIRES, type CacheItineraires } from './cache-itineraires';

export interface ItinerairesCalcules {
  id: string;
  itineraires: Itineraire[];
}

/** Calcul d'un itinéraire, au départ comme lors d'un recalcul (algorithme A7). */
@Injectable()
export class ItinerairesService {
  private readonly logger = new Logger(ItinerairesService.name);

  constructor(
    @Inject(MOTEUR_ROUTAGE) private readonly moteur: MoteurRoutagePort,
    @Inject(CACHE_ITINERAIRES) private readonly cache: CacheItineraires,
  ) {}

  async calculer(demande: DemandeItineraire): Promise<ItinerairesCalcules> {
    if (!estAuCameroun(demande.origine) || !estAuCameroun(demande.destination))
      throw new ErreurMetier('HORS_ZONE_COUVERTE');
    const itineraires = await this.moteur.calculer(demande);
    const id = randomUUID();
    try {
      await this.cache.enregistrer(id, itineraires);
    } catch (erreur) {
      // Le conducteur doit être guidé même sans cache : seul le résumé de prévention en dépend.
      this.logger.warn(
        `Itinéraire non conservé : ${(erreur as Error).message}`,
      );
    }
    return { id, itineraires };
  }
}
