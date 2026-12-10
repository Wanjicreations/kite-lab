// Three-Lane Valley: an original map in the classic MOBA layout. Two bases in
// opposite corners, three lanes between them (top, middle, bottom), a river running
// corner to corner across the middle lane, and jungle with clearings in the four
// wedges between. The layout is point-symmetric about the centre.
//
// Each drill plays in its own open area of the map (the playable bounds), the same
// size as the classic arena so balance is unchanged; the rest is scenery.

import type { SimModeKey } from '../modes';
import { sideEdges } from './edges';
import type { MapDef, Pillar, Point, Rect, Shape, Structure, Terrain } from './types';

const SIZE = 6000;
const C = SIZE / 2;

const LANE_W = 380;
const RIVER_W = 440;
const PATH_W = 230;

/** Area of a drill: the classic arena's playable size. */
const AREA_W = 1480;
const AREA_H = 780;

const pt = (x: number, y: number): Point => ({ x, y });
const circle = (x: number, y: number, r: number): Shape => ({ kind: 'circle', x, y, r });
const rect = (r: Rect): Shape => ({
  kind: 'poly',
  pts: [pt(r.x, r.y), pt(r.x + r.w, r.y), pt(r.x + r.w, r.y + r.h), pt(r.x, r.y + r.h)],
});

/** A path of the given width: a quad per segment plus round joints. */
function thick(points: readonly Point[], width: number): Shape[] {
  const out: Shape[] = [];
  const h = width / 2;
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = (-(b.y - a.y) / len) * h;
    const ny = ((b.x - a.x) / len) * h;
    out.push({
      kind: 'poly',
      pts: [
        pt(a.x + nx, a.y + ny),
        pt(b.x + nx, b.y + ny),
        pt(b.x - nx, b.y - ny),
        pt(a.x - nx, a.y - ny),
      ],
    });
  }
  for (const p of points) out.push(circle(p.x, p.y, h));
  return out;
}

/** The same shape on the other side of the map (rotated half a turn about the centre). */
function mirror(s: Shape): Shape {
  return s.kind === 'circle'
    ? circle(SIZE - s.x, SIZE - s.y, s.r)
    : { kind: 'poly', pts: s.pts.map((p) => pt(SIZE - p.x, SIZE - p.y)) };
}

const both = (shapes: Shape[]): Shape[] => [...shapes, ...shapes.map(mirror)];

const area = (cx: number, cy: number): Rect => ({
  x: cx - AREA_W / 2,
  y: cy - AREA_H / 2,
  w: AREA_W,
  h: AREA_H,
});

/** Where each drill plays. */
const AREAS: Record<SimModeKey, { rect: Rect; name: string; pillars: Pillar[] }> = {
  // A clearing in the west jungle.
  kite: {
    rect: area(1560, 3200),
    name: 'West jungle',
    pillars: [
      { x: 1290, y: 3000, r: 50 },
      { x: 1850, y: 3420, r: 50 },
      { x: 1880, y: 2960, r: 36 },
    ],
  },
  // The straight stretch of the bottom lane, in front of your outer tower.
  lasthit: { rect: area(3000, 5330), name: 'Bottom lane', pillars: [] },
  // The river north-west of the middle.
  dodge: {
    rect: area(1750, 1800),
    name: 'Upper river',
    pillars: [
      { x: 1400, y: 1640, r: 46 },
      { x: 2100, y: 1960, r: 46 },
    ],
  },
  // Where the river crosses the middle lane.
  target: { rect: area(3000, 3000), name: 'Middle crossing', pillars: [] },
  // The river south-east of the middle.
  survival: {
    rect: area(4250, 4200),
    name: 'Lower river',
    pillars: [
      { x: 3780, y: 4000, r: 55 },
      { x: 4720, y: 4400, r: 55 },
      { x: 4250, y: 3950, r: 40 },
      { x: 4250, y: 4450, r: 40 },
    ],
  },
};

// Lanes: blue's base is bottom-left, red's top-right. The bottom lane is the top lane's
// mirror image.
const TOP = [pt(700, 4650), pt(660, 1050), pt(1050, 660), pt(4650, 700)];
const MID = [pt(1150, 4850), pt(4850, 1150)];
const RIVER = [pt(1000, 1000), pt(2300, 2380), pt(3700, 3620), pt(5000, 5000)];

// Jungle paths and camp clearings for the west and south wedges; the other two
// wedges are their mirror images.
const JUNGLE_PATHS: Point[][] = [
  [pt(700, 2300), pt(1300, 2300), pt(1900, 2150)],
  [pt(1560, 3600), pt(1700, 4150), pt(2300, 4350), pt(2800, 3900), pt(3150, 3450)],
  [pt(2300, 4350), pt(2650, 4850), pt(2900, 5330)],
  [pt(2800, 3900), pt(3550, 4050), pt(3700, 3620)],
  [pt(1700, 4150), pt(1250, 4500), pt(700, 4300)],
];
const CAMPS: Shape[] = [
  circle(1300, 2300, 230),
  circle(1700, 4150, 210),
  circle(2300, 4350, 240),
  circle(2800, 3900, 200),
  circle(3550, 4050, 190),
  circle(1250, 4500, 200),
];

const BASE_R = 650;
const BLUE_BASE = pt(720, 5280);

const open: Shape[] = [
  ...both([
    ...thick(TOP, LANE_W),
    ...thick(MID, LANE_W),
    ...JUNGLE_PATHS.flatMap((p) => thick(p, PATH_W)),
    ...CAMPS,
    circle(BLUE_BASE.x, BLUE_BASE.y, BASE_R),
  ]),
  ...thick(RIVER, RIVER_W),
  rect(AREAS.kite.rect),
  rect(AREAS.lasthit.rect),
  rect(AREAS.dodge.rect),
  rect(AREAS.survival.rect),
  rect(AREAS.target.rect),
];

const tower = (x: number, y: number): Structure => ({ kind: 'tower', x, y, team: 'blue' });
const BLUE_STRUCTURES: Structure[] = [
  tower(700, 3950),
  tower(690, 2450),
  tower(1880, 4120),
  tower(2330, 3670),
  tower(1650, 5330),
  tower(2150, 5330),
  tower(1150, 4850),
  { kind: 'core', x: 620, y: 5380, team: 'blue' },
];
const structures: Structure[] = [
  ...BLUE_STRUCTURES,
  ...BLUE_STRUCTURES.map((s) => ({ ...s, x: SIZE - s.x, y: SIZE - s.y, team: 'red' as const })),
];

export const VALLEY_TERRAIN: Terrain = {
  open,
  lanes: both([...thick(TOP, LANE_W * 0.62), ...thick(MID, LANE_W * 0.62)]),
  river: thick(RIVER, RIVER_W * 0.8),
  brush: both([
    circle(1080, 1620, 110),
    circle(2480, 4980, 120),
    circle(1980, 3880, 100),
    circle(980, 3640, 100),
  ]),
  bases: [
    { x: BLUE_BASE.x, y: BLUE_BASE.y, r: BASE_R * 0.8, team: 'blue' },
    { x: SIZE - BLUE_BASE.x, y: SIZE - BLUE_BASE.y, r: BASE_R * 0.8, team: 'red' },
  ],
  structures,
  wallHeight: 120,
  colors: {
    wallTop: '#16231a',
    cliff: '#0c140f',
    ground: '#33422f',
    lane: '#4a4433',
    river: '#1d3a4a',
    riverEdge: '#2c5468',
    brush: '#2e5a34',
    blue: '#3a5a8c',
    red: '#8c3a3a',
  },
};

export const VALLEY_ID = 'valley';
export const VALLEY_NAME = 'Three-Lane Valley';

const COLORS: MapDef['colors'] = {
  backdrop: '#0a100c',
  outside: '#1b2a20',
  floor: '#2a372b',
  floorAccent: '#2e3c2f',
  grid: 'rgba(255,255,255,0.03)',
  border: '#c89b3c',
  pillar: '#3a4038',
  pillarEdge: '#5a6356',
};

const cache = new Map<SimModeKey, MapDef>();

/** The valley set up for a drill: its playable area, obstacles and spawn edges. */
export function valleyFor(mode: SimModeKey): MapDef {
  let m = cache.get(mode);
  if (!m) {
    const a = AREAS[mode];
    const bounds = a.rect;
    m = {
      id: VALLEY_ID,
      name: VALLEY_NAME,
      world: { w: SIZE, h: SIZE },
      bounds,
      pillars: a.pillars,
      playerStart: { x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 },
      spawnEdges: sideEdges(bounds, 30),
      colors: COLORS,
      terrain: VALLEY_TERRAIN,
      area: a.name,
    };
    cache.set(mode, m);
  }
  return m;
}

/** Centre of the map (for tests). */
export const VALLEY_CENTRE: Point = pt(C, C);
