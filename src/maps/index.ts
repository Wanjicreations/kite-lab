import { ARENA } from './arena';
import { GROVE } from './grove';
import { OPEN_FIELD } from './open';
import type { MapDef } from './types';

/** Every map, in the order the menu lists them. */
export const MAPS: readonly MapDef[] = [ARENA, OPEN_FIELD, GROVE];

export const DEFAULT_MAP_ID = ARENA.id;

/** The map with this id, or the default map if there is none. */
export function mapById(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? ARENA;
}

export const isMapId = (id: unknown): id is string =>
  typeof id === 'string' && MAPS.some((m) => m.id === id);
