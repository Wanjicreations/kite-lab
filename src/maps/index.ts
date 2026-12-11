import type { SimModeKey } from '../modes';
import { ARENA } from './arena';
import { GROVE } from './grove';
import { OPEN_FIELD } from './open';
import type { MapDef, Point } from './types';
import { VALLEY_ID, VALLEY_NAME, valleyFor } from './valley';

/** The small one-screen maps. */
export const MAPS: readonly MapDef[] = [ARENA, OPEN_FIELD, GROVE];

/** What the menu offers, in order: the big map first, then the small classic maps. */
export const MAP_CHOICES: readonly { id: string; name: string }[] = [
  { id: VALLEY_ID, name: VALLEY_NAME },
  ...MAPS.map((m) => ({ id: m.id, name: `${m.name} (classic)` })),
];

export const DEFAULT_MAP_ID = VALLEY_ID;

/** Map of runs saved before maps were recorded. */
export const LEGACY_MAP_ID = ARENA.id;

/** The small map with this id, or the arena if there is none. */
export function mapById(id: string): MapDef {
  return MAPS.find((m) => m.id === id) ?? ARENA;
}

/**
 * The map to play a mode on. On the big map each mode has a default spot, or plays
 * around `at` (picked on the minimap).
 */
export function mapFor(id: string, mode: SimModeKey, at?: Point): MapDef {
  return id === VALLEY_ID ? valleyFor(mode, at) : mapById(id);
}

export const isMapId = (id: unknown): id is string =>
  typeof id === 'string' && (id === VALLEY_ID || MAPS.some((m) => m.id === id));
