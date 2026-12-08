import { sideEdges } from './edges';
import type { MapDef, Rect } from './types';

const W = 1600;
const H = 900;
const bounds: Rect = { x: 60, y: 60, w: W - 120, h: H - 120 };

/** Many small pillars: lots of cover, and lots of things to get stuck on. */
export const GROVE: MapDef = {
  id: 'grove',
  name: 'Grove',
  world: { w: W, h: H },
  bounds,
  pillars: [
    { x: 420, y: 260, r: 32 },
    { x: 800, y: 210, r: 30 },
    { x: 1180, y: 260, r: 32 },
    { x: 600, y: 470, r: 24 },
    { x: 990, y: 300, r: 24 },
    { x: 380, y: 660, r: 30 },
    { x: 800, y: 700, r: 28 },
    { x: 1220, y: 650, r: 30 },
  ],
  playerStart: { x: W / 2, y: H / 2 },
  spawnEdges: sideEdges(bounds, 30),
  colors: {
    backdrop: '#050a07',
    outside: '#142019',
    floor: '#1a2b1e',
    floorAccent: '#1e3223',
    grid: 'rgba(255,255,255,0.03)',
    border: '#38503d',
    pillar: '#2e3a2f',
    pillarEdge: '#4a5c4b',
  },
};
