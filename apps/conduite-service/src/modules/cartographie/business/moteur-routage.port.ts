export interface Position {
  lat: number;
  lon: number;
}

export type TypeManoeuvre =
  | 'DEPART'
  | 'TOURNER'
  | 'CONTINUER'
  | 'ROND_POINT'
  | 'SORTIE'
  | 'INSERTION'
  | 'DEMI_TOUR'
  | 'ARRIVEE';

export type Modificateur =
  | 'GAUCHE'
  | 'LEGEREMENT_GAUCHE'
  | 'FORTEMENT_GAUCHE'
  | 'DROITE'
  | 'LEGEREMENT_DROITE'
  | 'FORTEMENT_DROITE'
  | 'TOUT_DROIT';

export interface Etape {
  type: TypeManoeuvre;
  modificateur?: Modificateur;
  instruction: string;
  nomRoute?: string;
  /** Distance parcourue après la manœuvre, jusqu'à la suivante. */
  distanceM: number;
  position: Position;
}

export interface Itineraire {
  variante: number;
  polyline6: string;
  distanceM: number;
  dureeS: number;
  etapes: Etape[];
  /** Tronçons à péage traversés, d'après les données du moteur de routage. */
  peages: number;
  /** Limitations connues ; vide tant que les données routières ne les fournissent pas. */
  limites: { debutM: number; finM: number; vitesseKmh: number }[];
}

export interface DemandeItineraire {
  origine: Position;
  destination: Position;
  /** Cap du véhicule (recalcul) : l'itinéraire part dans son sens de marche. */
  cap?: number;
  alternatives: boolean;
  eviterPeages: boolean;
}

export const MOTEUR_ROUTAGE = Symbol('MOTEUR_ROUTAGE');

/** Calcul d'itinéraires. Lève AUCUN_ITINERAIRE ou MOTEUR_ROUTAGE_INDISPONIBLE. */
export interface MoteurRoutagePort {
  calculer(demande: DemandeItineraire): Promise<Itineraire[]>;
}
