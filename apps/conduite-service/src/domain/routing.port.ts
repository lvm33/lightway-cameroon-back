import type { Coordinates } from './lieu';

export const ROUTING_PORT = Symbol('ROUTING_PORT');

export interface RoutingPort {
  calculateDistances(
    origin: Coordinates,
    destinations: readonly Coordinates[],
  ): Promise<readonly (number | null)[]>;
}
