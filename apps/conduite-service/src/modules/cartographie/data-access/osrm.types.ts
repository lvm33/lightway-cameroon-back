/** Partie utilisée de la réponse d'OSRM (API HTTP v5, service route). */
export interface OsrmEtape {
  distance: number;
  name?: string;
  ref?: string;
  maneuver: {
    type: string;
    modifier?: string;
    exit?: number;
    location: [number, number];
  };
  intersections?: { classes?: string[] }[];
}

export interface OsrmRoute {
  distance: number;
  duration: number;
  geometry: string;
  legs: { steps: OsrmEtape[] }[];
}

export interface OsrmReponse {
  code: string;
  routes?: OsrmRoute[];
}
