import { traduireRoute } from './osrm.traduction';
import type { OsrmEtape, OsrmReponse } from './osrm.types';
import reponse from '../../../../test/osrm-yaounde-douala.json';

const route = (reponse as unknown as OsrmReponse).routes![0];
const etape = (
  type: string,
  modifier: string | undefined,
  distance: number,
  extra: Partial<OsrmEtape> & { exit?: number } = {},
): OsrmEtape => ({
  distance,
  ...extra,
  maneuver: { type, modifier, exit: extra.exit, location: [11.5, 3.8] },
});
const traduire = (...steps: OsrmEtape[]) =>
  traduireRoute(
    { distance: 0, duration: 0, geometry: '', legs: [{ steps }] },
    0,
  );

describe('traduireRoute', () => {
  it('fond la sortie de rond-point dans son entrée, sur une vraie réponse Yaoundé – Douala', () => {
    const { etapes } = traduireRoute(route, 0);
    const brutes = route.legs[0].steps;

    expect(etapes[0].type).toBe('DEPART');
    expect(etapes[2]).toMatchObject({
      type: 'ROND_POINT',
      instruction: 'Au rond-point, 3e sortie',
    });
    expect(etapes[2].distanceM).toBeCloseTo(
      brutes[2].distance + brutes[3].distance,
      0,
    );
    expect(etapes[etapes.length - 1].instruction).toBe(
      'Vous arrivez à destination',
    );
    // Aucune distance perdue : le guidage repose sur leur somme.
    const somme = (l: { distanceM?: number; distance?: number }[]) =>
      l.reduce((t, e) => t + (e.distanceM ?? e.distance ?? 0), 0);
    expect(somme(etapes)).toBeCloseTo(somme(brutes), -1);
  });

  it('n’annonce pas un simple changement de nom de route', () => {
    const { etapes } = traduire(
      etape('turn', 'right', 100, { ref: 'N 3;N5' }),
      etape('new name', 'straight', 50, { name: 'Douala-Edea' }),
    );
    expect(etapes).toHaveLength(1);
    expect(etapes[0]).toMatchObject({ nomRoute: 'N3', distanceM: 150 });
  });

  it.each([
    ['turn', 'slight left', 'TOURNER', 'Tournez légèrement à gauche'],
    ['end of road', 'right', 'TOURNER', 'Tournez à droite'],
    ['fork', 'slight right', 'TOURNER', 'Tournez légèrement à droite'],
    ['turn', 'straight', 'CONTINUER', 'Continuez tout droit'],
    ['continue', 'uturn', 'DEMI_TOUR', 'Faites demi-tour'],
    ['off ramp', 'right', 'SORTIE', 'Prenez la sortie à droite'],
    ['merge', 'slight left', 'INSERTION', 'Insérez-vous légèrement à gauche'],
    ['rotary', 'right', 'ROND_POINT', 'Au rond-point, prenez à droite'],
  ])('%s %s → %s', (type, modifier, attendu, instruction) => {
    expect(traduire(etape(type, modifier, 10)).etapes[0]).toMatchObject({
      type: attendu,
      instruction,
    });
  });

  it('compte chaque tronçon à péage une seule fois', () => {
    const peage = { classes: ['toll'] };
    const { peages } = traduire(
      etape('depart', undefined, 10, { intersections: [{}, peage, peage] }),
      etape('turn', 'left', 10, { intersections: [peage, {}, peage] }),
    );
    expect(peages).toBe(2);
  });
});
