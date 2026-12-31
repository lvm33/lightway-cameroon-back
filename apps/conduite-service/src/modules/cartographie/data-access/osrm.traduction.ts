import type {
  Etape,
  Itineraire,
  Modificateur,
  TypeManoeuvre,
} from '../business/moteur-routage.port';
import type { OsrmEtape, OsrmRoute } from './osrm.types';

const MODIFICATEURS: Record<string, Modificateur> = {
  left: 'GAUCHE',
  'slight left': 'LEGEREMENT_GAUCHE',
  'sharp left': 'FORTEMENT_GAUCHE',
  right: 'DROITE',
  'slight right': 'LEGEREMENT_DROITE',
  'sharp right': 'FORTEMENT_DROITE',
  straight: 'TOUT_DROIT',
};

const DIRECTIONS: Record<Modificateur, string> = {
  GAUCHE: 'à gauche',
  LEGEREMENT_GAUCHE: 'légèrement à gauche',
  FORTEMENT_GAUCHE: 'franchement à gauche',
  DROITE: 'à droite',
  LEGEREMENT_DROITE: 'légèrement à droite',
  FORTEMENT_DROITE: 'franchement à droite',
  TOUT_DROIT: 'tout droit',
};

/** Sans action du conducteur : la route change de nom, ou l'on sort du rond-point déjà annoncé. */
const SANS_ACTION = new Set([
  'new name',
  'notification',
  'use lane',
  'exit roundabout',
  'exit rotary',
]);

/** Convertit une route OSRM dans le vocabulaire du contrat, avec des instructions en français. */
export function traduireRoute(route: OsrmRoute, variante: number): Itineraire {
  const brutes = route.legs.flatMap((leg) => leg.steps);
  return {
    variante,
    polyline6: route.geometry,
    distanceM: Math.round(route.distance),
    dureeS: Math.round(route.duration),
    etapes: traduireEtapes(brutes),
    peages: compterPeages(brutes),
    limites: [],
  };
}

function traduireEtapes(brutes: OsrmEtape[]): Etape[] {
  const etapes: Etape[] = [];
  for (const brute of brutes) {
    const precedente = etapes[etapes.length - 1];
    if (precedente && SANS_ACTION.has(brute.maneuver.type)) {
      precedente.distanceM += brute.distance;
      // La route suivie après un rond-point est celle de sa sortie.
      if (brute.maneuver.type.startsWith('exit '))
        precedente.nomRoute = nomRoute(brute);
      continue;
    }
    etapes.push(traduireEtape(brute));
  }
  return etapes.map((e) => ({
    ...e,
    distanceM: Math.round(e.distanceM * 10) / 10,
  }));
}

function traduireEtape(brute: OsrmEtape): Etape {
  const { maneuver } = brute;
  const [lon, lat] = maneuver.location;
  const type = typeManoeuvre(maneuver.type, maneuver.modifier);
  const modificateur = MODIFICATEURS[maneuver.modifier ?? ''];
  return {
    type,
    ...(modificateur ? { modificateur } : {}),
    instruction: instruction(type, modificateur, maneuver.exit),
    nomRoute: nomRoute(brute),
    distanceM: brute.distance,
    position: { lat, lon },
  };
}

function typeManoeuvre(type: string, modifier?: string): TypeManoeuvre {
  if (type === 'depart') return 'DEPART';
  if (type === 'arrive') return 'ARRIVEE';
  if (type === 'roundabout' || type === 'rotary') return 'ROND_POINT';
  if (modifier === 'uturn') return 'DEMI_TOUR';
  if (type === 'off ramp') return 'SORTIE';
  if (type === 'on ramp' || type === 'merge') return 'INSERTION';
  return modifier === 'straight' || !modifier ? 'CONTINUER' : 'TOURNER';
}

function instruction(
  type: TypeManoeuvre,
  modificateur: Modificateur | undefined,
  sortie: number | undefined,
): string {
  const direction = modificateur ? DIRECTIONS[modificateur] : 'tout droit';
  switch (type) {
    case 'DEPART':
      return "Suivez l'itinéraire";
    case 'ARRIVEE':
      return 'Vous arrivez à destination';
    case 'ROND_POINT':
      return sortie
        ? `Au rond-point, ${sortie === 1 ? '1re' : `${sortie}e`} sortie`
        : `Au rond-point, prenez ${direction}`;
    case 'DEMI_TOUR':
      return 'Faites demi-tour';
    case 'SORTIE':
      return `Prenez la sortie ${direction}`;
    case 'INSERTION':
      return `Insérez-vous ${direction}`;
    case 'CONTINUER':
      return 'Continuez tout droit';
    case 'TOURNER':
      return `Tournez ${direction}`;
  }
}

/** « N 3;N5 » → « N3 » ; à défaut de numéro, le nom de la route. */
function nomRoute({ ref, name }: OsrmEtape): string | undefined {
  const numero = ref?.split(';')[0].replace(/\s+/g, '');
  return numero || name?.trim() || undefined;
}

/** Nombre de tronçons « toll » distincts. */
function compterPeages(etapes: OsrmEtape[]): number {
  let total = 0;
  let surPeage = false;
  for (const { intersections = [] } of etapes) {
    for (const { classes = [] } of intersections) {
      const peage = classes.includes('toll');
      if (peage && !surPeage) total++;
      surPeage = peage;
    }
  }
  return total;
}
