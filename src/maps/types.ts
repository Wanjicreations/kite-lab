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

/** A circle or polygon of open (walkable-looking) ground on the big map. */
export type Shape =
  | { readonly kind: 'circle'; readonly x: number; readonly y: number; readonly r: number }
  | { readonly kind: 'poly'; readonly pts: readonly Point[] };

export type Team = 'blue' | 'red';

/** Decorative structure drawn standing on the big map (no collision). */
export interface Structure {
  readonly kind: 'tower' | 'core';
  readonly x: number;
  readonly y: number;
  readonly team: Team;
}

/** Scenery for a big map: everything outside `open` is raised wall. Drawing only. */
export interface Terrain {
  readonly open: readonly Shape[];
  /** Dirt lanes, drawn on the ground (subset of the open ground). */
  readonly lanes: readonly Shape[];
  readonly river: readonly Shape[];
  readonly brush: readonly Shape[];
  /** Base platforms. */
  readonly bases: readonly {
    readonly x: number;
    readonly y: number;
    readonly r: number;
    readonly team: Team;
  }[];
  readonly structures: readonly Structure[];
  /** Wall height (world units), seen with the angled camera. */
  readonly wallHeight: number;
  readonly colors: {
    readonly wallTop: string;
    readonly cliff: string;
    readonly ground: string;
    readonly lane: string;
    readonly river: string;
    readonly riverEdge: string;
    readonly brush: string;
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
}
