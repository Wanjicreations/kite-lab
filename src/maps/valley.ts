// Three-Lane Valley: an original map in the classic MOBA layout. Two bases in
// opposite corners, three lanes between them (top, middle, bottom), a river running
// corner to corner across the middle lane with a pit on each bank, and jungle with
// camps and paths in the four wedges between. Point-symmetric about the centre: the
// red half is the blue half turned half a turn.
//
// A drill plays in an arena-sized rectangle anywhere on the map (each mode has a
// default spot; the minimap moves it). Inside it, the map's walls, rocks and buildings
// are real obstacles.

import type { SimModeKey } from '../modes';
import { buildNav, cellIndex, clearance, insideAny, type NavGrid } from '../sim/nav';
import type {
  MapDef,
  Pillar,
  Point,
  Rect,
  Region,
  Shape,
  SpawnEdge,
  Spot,
  Structure,
  Team,
  Terrain,
} from './types';

const SIZE = 6000;

const LANE_W = 400;
const RIVER_W = 460;
const PATH_W = 240;

/** Area of a drill: the classic arena's playable size. */
export const AREA_W = 1480;
export const AREA_H = 780;

const pt = (x: number, y: number): Point => ({ x, y });
const flip = (p: Point): Point => pt(SIZE - p.x, SIZE - p.y);

/** Deterministic noise in [0, 1). */
function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** A wobbly round polygon (organic clearing). */
function blob(x: number, y: number, r: number, seed: number, wobble = 0.14): Shape {
  const n = Math.max(14, Math.round(r / 18));
  const a1 = hash(seed) * 6.283;
  const a2 = hash(seed + 1) * 6.283;
  const pts: Point[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + wobble * (0.6 * Math.sin(3 * a + a1) + 0.4 * Math.sin(5 * a + a2));
    pts.push(pt(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k));
  }
  return { kind: 'poly', pts };
}

const circle = (x: number, y: number, r: number): Shape => ({ kind: 'circle', x, y, r });

/**
 * A path of roughly the given width: a quad per segment (so it never gets narrower),
 * plus wobbly blobs along it for natural edges.
 */
function trail(points: readonly Point[], width: number, seed: number, wobble = true): Shape[] {
  const out: Shape[] = [];
  const h = width / 2;
  let n = seed * 31;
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
    if (wobble) {
      const steps = Math.floor(len / 170);
      for (let k = 1; k <= steps; k++) {
        const t = k / (steps + 1);
        const side = hash(n++) - 0.5;
        out.push(
          blob(
            a.x + (b.x - a.x) * t + (nx / h) * side * h * 0.5,
            a.y + (b.y - a.y) * t + (ny / h) * side * h * 0.5,
            h * (0.85 + hash(n++) * 0.35),
            n++,
          ),
        );
      }
    }
  }
  for (const p of points) out.push(circle(p.x, p.y, h));
  return out;
}

/** The same shape on the other half of the map. */
function mirror(s: Shape): Shape {
  return s.kind === 'circle'
    ? circle(SIZE - s.x, SIZE - s.y, s.r)
    : { kind: 'poly', pts: s.pts.map(flip) };
}

const both = (shapes: Shape[]): Shape[] => [...shapes, ...shapes.map(mirror)];
const bothSpots = (spots: Spot[]): Spot[] => [
  ...spots,
  ...spots.map((s) => ({ x: SIZE - s.x, y: SIZE - s.y, r: s.r })),
];

// ---- layout (blue half; blue's base is bottom-left, red's top-right) -------------

const TOP = [
  pt(650, 4550),
  pt(610, 3300),
  pt(600, 2100),
  pt(640, 1250),
  pt(820, 820),
  pt(1250, 640),
  pt(2100, 600),
  pt(3300, 610),
  pt(4550, 650),
];
const BOT = TOP.map(flip);
const MID = [pt(1200, 4800), pt(2050, 3950), pt(3000, 3000), pt(3950, 2050), pt(4800, 1200)];
const RIVER = [
  pt(1000, 1000),
  pt(1450, 1550),
  pt(1900, 1900),
  pt(2450, 2400),
  pt(3000, 3000),
  pt(3550, 3600),
  pt(4100, 4100),
  pt(4550, 4450),
  pt(5000, 5000),
];

const BLUE_BASE: Spot = { x: 760, y: 5240, r: 720 };
const BLUE_FOUNTAIN: Spot = { x: 420, y: 5580, r: 250 };
const NORTH_PIT: Spot = { x: 2170, y: 1540, r: 330 };
const SOUTH_PIT: Spot = { x: SIZE - NORTH_PIT.x, y: SIZE - NORTH_PIT.y, r: NORTH_PIT.r };
const PLAZA: Spot = { x: 3000, y: 3000, r: 470 };

/** Blue's jungle camps (the west and south wedges). */
const CAMPS: Spot[] = [
  { x: 1150, y: 2350, r: 230 },
  { x: 1560, y: 3200, r: 430 },
  { x: 2000, y: 2700, r: 210 },
  { x: 1150, y: 3950, r: 200 },
  { x: 2750, y: 4850, r: 230 },
  { x: 2350, y: 4250, r: 210 },
  { x: 3250, y: 4000, r: 200 },
  { x: 3450, y: 4750, r: 190 },
];

const JUNGLE_PATHS: Point[][] = [
  [pt(620, 2350), pt(1150, 2350), pt(1350, 2750), pt(1560, 3200)],
  [pt(1560, 3200), pt(2000, 2700), pt(2380, 2330)],
  [pt(1150, 2350), pt(1500, 1950), pt(1680, 1720)],
  [pt(1560, 3200), pt(2050, 3550), pt(2320, 3680)],
  [pt(1560, 3200), pt(1300, 3600), pt(1150, 3950), pt(950, 4450)],
  [pt(2650, 5370), pt(2750, 4850), pt(2350, 4250), pt(2080, 3920)],
  [pt(2750, 4850), pt(3450, 4750), pt(3830, 4460)],
  [pt(2350, 4250), pt(3250, 4000), pt(3520, 3570)],
  [pt(3250, 4000), pt(2650, 3350)],
  [pt(3450, 4750), pt(3950, 5370)],
  [pt(1350, 4650), pt(2350, 4250)],
];

const BRUSH: Shape[] = [
  blob(830, 3000, 115, 11, 0.25),
  blob(820, 1760, 105, 12, 0.25),
  blob(2400, 5150, 125, 13, 0.25),
  blob(3600, 5170, 110, 14, 0.25),
  blob(1640, 2240, 120, 15, 0.25),
  blob(2560, 2700, 105, 16, 0.25),
  blob(1830, 3560, 100, 17, 0.25),
  blob(2600, 4600, 100, 18, 0.25),
  blob(1240, 2700, 90, 19, 0.25),
  blob(3020, 4420, 95, 20, 0.25),
  blob(1940, 1250, 110, 21, 0.25),
  blob(2420, 3920, 90, 22, 0.25),
];

const ROCKS: Spot[] = [
  { x: 1340, y: 3040, r: 48 },
  { x: 1810, y: 3390, r: 44 },
  { x: 1860, y: 2990, r: 34 },
  { x: 1380, y: 1700, r: 42 },
  { x: 2080, y: 2000, r: 44 },
  { x: 2700, y: 2860, r: 30 },
  { x: 2300, y: 4420, r: 32 },
  { x: 3330, y: 4880, r: 30 },
  { x: 1020, y: 3850, r: 30 },
];

const team = (t: Team, s: Omit<Structure, 'team'>[]): Structure[] =>
  s.map((x) => ({ ...x, team: t }));
const BLUE_STRUCTURES: Structure[] = team('blue', [
  { kind: 'tower', x: 620, y: 1700 },
  { kind: 'tower', x: 600, y: 2850 },
  { kind: 'tower', x: 610, y: 3900 },
  { kind: 'tower', x: 2520, y: 3480 },
  { kind: 'tower', x: 2100, y: 3900 },
  { kind: 'tower', x: 1600, y: 4400 },
  { kind: 'tower', x: 4650, y: 5370 },
  { kind: 'tower', x: 3950, y: 5380 },
  { kind: 'tower', x: 1900, y: 5390 },
  { kind: 'gate', x: 640, y: 4520 },
  { kind: 'gate', x: 1180, y: 4820 },
  { kind: 'gate', x: 1480, y: 5360 },
  { kind: 'core', x: 700, y: 5300 },
]);

const STRUCTURES: Structure[] = [
  ...BLUE_STRUCTURES,
  ...BLUE_STRUCTURES.map((s) => ({ ...s, x: SIZE - s.x, y: SIZE - s.y, team: 'red' as const })),
];

/** Footprint of a building (obstacle radius). */
export const STRUCTURE_R: Record<Structure['kind'], number> = { tower: 62, gate: 50, core: 120 };

const OPEN: Shape[] = [
  ...both([
    ...trail(TOP, LANE_W, 1),
    ...JUNGLE_PATHS.flatMap((p, i) => trail(p, PATH_W, 10 + i)),
    ...CAMPS.map((c, i) => blob(c.x, c.y, c.r, 50 + i)),
    blob(BLUE_BASE.x, BLUE_BASE.y, BLUE_BASE.r, 70, 0.06),
    circle(BLUE_FOUNTAIN.x, BLUE_FOUNTAIN.y, BLUE_FOUNTAIN.r + 60),
    blob(NORTH_PIT.x, NORTH_PIT.y, NORTH_PIT.r, 71, 0.08),
    ...trail([pt(NORTH_PIT.x, NORTH_PIT.y), pt(1780, 1820)], 300, 72),
  ]),
  ...trail(MID, LANE_W, 2),
  ...trail(RIVER, RIVER_W, 3),
  blob(PLAZA.x, PLAZA.y, PLAZA.r, 73, 0.1),
];

const REGION_PAD = 60;
const REGIONS: Region[] = [
  { name: 'Blue base', shapes: [circle(BLUE_BASE.x, BLUE_BASE.y, BLUE_BASE.r + 120)] },
  { name: 'Red base', shapes: [circle(SIZE - BLUE_BASE.x, SIZE - BLUE_BASE.y, BLUE_BASE.r + 120)] },
  { name: 'North pit', shapes: [circle(NORTH_PIT.x, NORTH_PIT.y, NORTH_PIT.r + REGION_PAD)] },
  { name: 'South pit', shapes: [circle(SOUTH_PIT.x, SOUTH_PIT.y, SOUTH_PIT.r + REGION_PAD)] },
  { name: 'Middle crossing', shapes: [circle(PLAZA.x, PLAZA.y, PLAZA.r)] },
  { name: 'River', shapes: trail(RIVER, RIVER_W + REGION_PAD, 3, false) },
  { name: 'Top lane', shapes: trail(TOP, LANE_W + REGION_PAD, 1, false) },
  { name: 'Middle lane', shapes: trail(MID, LANE_W + REGION_PAD, 2, false) },
  { name: 'Bottom lane', shapes: trail(BOT, LANE_W + REGION_PAD, 1, false) },
];

export const VALLEY_TERRAIN: Terrain = {
  size: SIZE,
  open: OPEN,
  lanes: [
    ...both(trail(TOP, LANE_W * 0.6, 4)),
    ...trail(MID, LANE_W * 0.6, 5),
    blob(PLAZA.x, PLAZA.y, 210, 74, 0.1),
  ],
  river: trail(RIVER, RIVER_W * 0.78, 6),
  brush: both(BRUSH),
  bases: [
    { ...BLUE_BASE, r: BLUE_BASE.r * 0.82, team: 'blue' },
    { x: SIZE - BLUE_BASE.x, y: SIZE - BLUE_BASE.y, r: BLUE_BASE.r * 0.82, team: 'red' },
  ],
  fountains: [
    { ...BLUE_FOUNTAIN, team: 'blue' },
    { x: SIZE - BLUE_FOUNTAIN.x, y: SIZE - BLUE_FOUNTAIN.y, r: BLUE_FOUNTAIN.r, team: 'red' },
  ],
  pits: [NORTH_PIT, SOUTH_PIT],
  camps: bothSpots(CAMPS.filter((c) => c.r < 400)),
  rocks: bothSpots(ROCKS),
  structures: STRUCTURES,
  regions: REGIONS,
  wallHeight: 120,
  colors: {
    wallTop: '#1a2a1d',
    cliff: '#3a3428',
    cliffDark: '#1d1a14',
    ground: '#36452f',
    groundDark: '#2d3b28',
    lane: '#5a5039',
    laneEdge: '#6b604a',
    river: '#24506a',
    riverDeep: '#1b3f56',
    riverEdge: '#4a7a7a',
    brush: '#2f6b35',
    brushDark: '#22512a',
    paving: '#4c4a44',
    pavingLine: '#3a3833',
    tree: '#1f4a26',
    treeDark: '#153519',
    treeLight: '#2f6a34',
    rock: '#5b5a55',
    rockLight: '#7c7a72',
    blue: '#3d6cc4',
    red: '#c44a3d',
  },
};

export const VALLEY_ID = 'valley';
export const VALLEY_NAME = 'Three-Lane Valley';

const COLORS: MapDef['colors'] = {
  backdrop: '#0a100c',
  outside: '#1a2a1d',
  floor: '#36452f',
  floorAccent: '#3a4a33',
  grid: 'rgba(255,255,255,0.03)',
  border: '#c89b3c',
  pillar: '#5b5a55',
  pillarEdge: '#7c7a72',
};

/** Each mode's default spot. */
export const DEFAULT_SPOTS: Record<SimModeKey, { at: Point; name: string }> = {
  kite: { at: pt(1560, 3200), name: 'West jungle' },
  lasthit: { at: pt(3000, 5370), name: 'Bottom lane' },
  dodge: { at: pt(1750, 1800), name: 'Upper river' },
  target: { at: pt(3000, 3000), name: 'Middle crossing' },
  survival: { at: pt(4250, 4200), name: 'Lower river' },
};

/** What part of the map (x, y) is in. */
export function placeName(x: number, y: number): string {
  for (const r of REGIONS) if (insideAny(r.shapes, x, y)) return r.name;
  return x < y ? 'Blue jungle' : 'Red jungle';
}

/** The drill rectangle around a point, kept inside the map. */
export function areaAround(x: number, y: number): Rect {
  const m = 40;
  return {
    x: Math.round(Math.max(m, Math.min(SIZE - m - AREA_W, x - AREA_W / 2))),
    y: Math.round(Math.max(m, Math.min(SIZE - m - AREA_H, y - AREA_H / 2))),
    w: AREA_W,
    h: AREA_H,
  };
}

const overlaps = (b: Rect, x: number, y: number, r: number): boolean =>
  x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h;

/** Rocks and buildings inside the drill area: solid obstacles. */
function solidsIn(b: Rect): Pillar[] {
  const out: Pillar[] = [];
  for (const r of VALLEY_TERRAIN.rocks) if (overlaps(b, r.x, r.y, r.r)) out.push(r);
  for (const s of STRUCTURES) {
    const r = STRUCTURE_R[s.kind];
    if (overlaps(b, s.x, s.y, r)) out.push({ x: s.x, y: s.y, r });
  }
  return out;
}

/** Spawn room: enough for the biggest enemy, with a little to spare. */
const SPAWN_ROOM = 34;

/**
 * Where enemies come in: stretches of open ground along the drill area's edge (or, if
 * the edge is all wall, along rings further in).
 */
function openEdges(nav: NavGrid, b: Rect): SpawnEdge[] {
  const step = 10;
  for (const inset of [30, 80, 140, 210, 300]) {
    const edges: SpawnEdge[] = [];
    let total = 0;
    const sides: [Point, Point][] = [
      [pt(b.x + inset, b.y + inset), pt(b.x + inset, b.y + b.h - inset)],
      [pt(b.x + b.w - inset, b.y + inset), pt(b.x + b.w - inset, b.y + b.h - inset)],
      [pt(b.x + inset, b.y + inset), pt(b.x + b.w - inset, b.y + inset)],
      [pt(b.x + inset, b.y + b.h - inset), pt(b.x + b.w - inset, b.y + b.h - inset)],
    ];
    for (const [a, z] of sides) {
      const len = Math.hypot(z.x - a.x, z.y - a.y);
      let runStart = -1;
      for (let t = 0; t <= len + 0.01; t += step) {
        const k = Math.min(1, t / len);
        const x = a.x + (z.x - a.x) * k;
        const y = a.y + (z.y - a.y) * k;
        const ok = clearance(nav, x, y) >= SPAWN_ROOM;
        const last = t + step > len + 0.01;
        if (ok && runStart < 0) runStart = t;
        if ((!ok || last) && runStart >= 0) {
          const end = ok ? t : t - step;
          if (end - runStart >= 30) {
            const k0 = runStart / len;
            const k1 = end / len;
            edges.push({
              from: pt(a.x + (z.x - a.x) * k0, a.y + (z.y - a.y) * k0),
              to: pt(a.x + (z.x - a.x) * k1, a.y + (z.y - a.y) * k1),
            });
            total += end - runStart;
          }
          runStart = -1;
        }
      }
    }
    if (total >= 500) return edges;
  }
  // Almost no room anywhere: spawn on the roomiest cells.
  const cells: number[] = [];
  for (let i = 0; i < nav.sdf.length; i++) if (nav.sdf[i] >= SPAWN_ROOM) cells.push(i);
  const pick = cells.length > 0 ? cells : [cellIndex(nav, b.x + b.w / 2, b.y + b.h / 2)];
  return pick.slice(0, 40).map((i) => {
    const x = nav.x0 + ((i % nav.cols) + 0.5) * nav.cell;
    const y = nav.y0 + (Math.floor(i / nav.cols) + 0.5) * nav.cell;
    return { from: pt(x, y), to: pt(x, y) };
  });
}

const cache = new Map<string, MapDef>();

/**
 * The valley set up for a drill at a spot (the mode's default spot if none): the drill
 * rectangle, its walls, obstacles and spawn edges.
 */
export function valleyFor(mode: SimModeKey, at?: Point): MapDef {
  const spot = at ?? DEFAULT_SPOTS[mode].at;
  const key = `${mode}:${Math.round(spot.x)},${Math.round(spot.y)}`;
  let m = cache.get(key);
  if (m) return m;
  const bounds = areaAround(spot.x, spot.y);
  const pillars = solidsIn(bounds);
  const solid: Shape[] = pillars.map((p) => circle(p.x, p.y, p.r));
  const { nav, start } = buildNav(OPEN, bounds, spot, 70, solid);
  m = {
    id: VALLEY_ID,
    name: VALLEY_NAME,
    world: { w: SIZE, h: SIZE },
    bounds,
    pillars,
    playerStart: start,
    spawnEdges: openEdges(nav, bounds),
    colors: COLORS,
    terrain: VALLEY_TERRAIN,
    area: at ? placeName(start.x, start.y) : DEFAULT_SPOTS[mode].name,
    nav,
  };
  if (cache.size > 40) cache.clear();
  cache.set(key, m);
  return m;
}
