import type { NavGrid } from '../sim/nav';

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Pillar {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** A segment enemies can spawn on. One edge is picked uniformly, then a point along it. */
export interface SpawnEdge {
  readonly from: Point;
  readonly to: Point;
}

export interface MapColors {
  /** Letterbox area outside the world rectangle. */
  readonly backdrop: string;
  /** World area outside the playable bounds. */
  readonly outside: string;
  readonly floor: string;
  readonly floorAccent: string;
  readonly grid: string;
  readonly border: string;
  readonly pillar: string;
  readonly pillarEdge: string;
}

/** A circle or polygon of ground on the big map. */
export type Shape =
  | { readonly kind: 'circle'; readonly x: number; readonly y: number; readonly r: number }
  | { readonly kind: 'poly'; readonly pts: readonly Point[] };

export type Team = 'blue' | 'red';

/** A building on the big map. Solid: drills treat its footprint as an obstacle. */
export interface Structure {
  readonly kind: 'tower' | 'gate' | 'core';
  readonly x: number;
  readonly y: number;
  readonly team: Team;
}

/** A circle on the big map (rock, camp, pit, fountain, base platform). */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

/** A named region, for the HUD ("Bottom lane", "River", ...). First match wins. */
export interface Region {
  readonly name: string;
  readonly shapes: readonly Shape[];
}

/** Scenery for a big map: everything outside `open` is raised wall with trees on it. */
export interface Terrain {
  readonly size: number;
  readonly open: readonly Shape[];
  /** Dirt lanes, drawn on the ground (inside the open ground). */
  readonly lanes: readonly Shape[];
  readonly river: readonly Shape[];
  readonly brush: readonly Shape[];
  /** Base platforms, paved. */
  readonly bases: readonly (Spot & { readonly team: Team })[];
  readonly fountains: readonly (Spot & { readonly team: Team })[];
  /** Sunken arenas beside the river, ringed with stones. */
  readonly pits: readonly Spot[];
  /** Jungle camps: a marked clearing (scenery only). */
  readonly camps: readonly Spot[];
  /** Solid boulders. */
  readonly rocks: readonly Spot[];
  readonly structures: readonly Structure[];
  readonly regions: readonly Region[];
  /** Wall height (world units), seen with the angled camera. */
  readonly wallHeight: number;
  readonly colors: {
    readonly wallTop: string;
    readonly cliff: string;
    readonly cliffDark: string;
    readonly ground: string;
    readonly groundDark: string;
    readonly lane: string;
    readonly laneEdge: string;
    readonly river: string;
    readonly riverDeep: string;
    readonly riverEdge: string;
    readonly brush: string;
    readonly brushDark: string;
    readonly paving: string;
    readonly pavingLine: string;
    readonly tree: string;
    readonly treeDark: string;
    readonly treeLight: string;
    readonly rock: string;
    readonly rockLight: string;
    readonly blue: string;
    readonly red: string;
  };
}

export interface MapDef {
  readonly id: string;
  readonly name: string;
  /** Logical world size the canvas is letterboxed to. */
  readonly world: { readonly w: number; readonly h: number };
  /** Playable rectangle; everything is clamped inside it. */
  readonly bounds: Rect;
  readonly pillars: readonly Pillar[];
  readonly playerStart: Point;
  readonly spawnEdges: readonly SpawnEdge[];
  readonly colors: MapColors;
  /** Big map: drawn around the playable bounds, with the camera following the player. */
  readonly terrain?: Terrain;
  /** Big map: what the playable area is, e.g. "Bottom lane". */
  readonly area?: string;
  /** Walls inside the playable bounds (big map). Units stay out of them and walk around. */
  readonly nav?: NavGrid;
}
