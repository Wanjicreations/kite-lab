import { sideEdges } from './edges';
import type { MapDef, Rect } from './types';

const W = 1600;
const H = 900;
const bounds: Rect = { x: 60, y: 60, w: W - 120, h: H - 120 };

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
  // Enemies spawn 30 units inside the playable edge.
  spawnEdges: sideEdges(bounds, 30),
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
