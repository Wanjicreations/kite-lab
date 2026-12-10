import { sideEdges } from './edges';
import type { MapDef, Rect } from './types';

const W = 1600;
const H = 900;
const bounds: Rect = { x: 60, y: 60, w: W - 120, h: H - 120 };

/** No cover at all: pure spacing and footwork. */
export const OPEN_FIELD: MapDef = {
  id: 'open',
  name: 'Open Field',
  world: { w: W, h: H },
  bounds,
  pillars: [],
  playerStart: { x: W / 2, y: H / 2 },
  spawnEdges: sideEdges(bounds, 30),
  colors: {
    backdrop: '#07090e',
    outside: '#181d29',
    floor: '#1f2633',
    floorAccent: '#232b3a',
    grid: 'rgba(255,255,255,0.04)',
    border: '#3f4a5e',
    pillar: '#2b3640',
    pillarEdge: '#45525e',
  },
};
