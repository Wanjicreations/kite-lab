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
}
