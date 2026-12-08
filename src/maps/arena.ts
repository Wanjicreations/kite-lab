import type { MapDef, Rect, SpawnEdge } from './types';

const W = 1600;
const H = 900;
const bounds: Rect = { x: 60, y: 60, w: W - 120, h: H - 120 };

/** Enemies spawn this far inside the playable edge. */
const SPAWN_INSET = 30;

const left = bounds.x + SPAWN_INSET;
const right = bounds.x + bounds.w - SPAWN_INSET;
const top = bounds.y + SPAWN_INSET;
const bottom = bounds.y + bounds.h - SPAWN_INSET;

// Order matches the prototype's side index (0 left, 1 right, 2 top, 3 bottom) so a
// seeded run consumes the RNG the same way the prototype's Math.random calls did.
const spawnEdges: SpawnEdge[] = [
  { from: { x: left, y: bounds.y }, to: { x: left, y: bounds.y + bounds.h } },
  { from: { x: right, y: bounds.y }, to: { x: right, y: bounds.y + bounds.h } },
  { from: { x: bounds.x, y: top }, to: { x: bounds.x + bounds.w, y: top } },
  { from: { x: bounds.x, y: bottom }, to: { x: bounds.x + bounds.w, y: bottom } },
];

export const ARENA: MapDef = {
  id: 'arena',
  name: 'Pillar Arena',
  world: { w: W, h: H },
  bounds,
  pillars: [
    { x: 520, y: 300, r: 55 },
    { x: 1080, y: 600, r: 55 },
    { x: 1110, y: 270, r: 40 },
    { x: 490, y: 640, r: 40 },
  ],
  playerStart: { x: W / 2, y: H / 2 },
  spawnEdges,
  colors: {
    backdrop: '#06090d',
    outside: '#16202b',
    floor: '#1c2a24',
    floorAccent: '#20302a',
    grid: 'rgba(255,255,255,0.035)',
    border: '#3a4d44',
    pillar: '#2b3640',
    pillarEdge: '#45525e',
  },
};
