// Draws a big map's scenery. The ground layer (walls, cliffs, ground, lanes, river,
// pits, bases, camps, brush and the trees on top of the walls) is rendered into
// 512-pixel tiles once per zoom level and reused as the camera moves; only what moves
// or stands among the units (rocks, buildings) is drawn every frame.
//
// Walls are everything outside the open shapes. With an angled camera their tops sit
// `wallHeight` up, so the open area seen at the top surface is the open shapes moved
// up the screen. Filling that in cliff colour and then the ground (clipped to it)
// leaves exactly the visible cliff faces: the far edges of each open area.

import type { Viewport } from '../core/viewport';
import type { MapDef, Shape, Structure, Terrain } from '../maps/types';
import { clearance, rasterize, shapeBox, signedDistance, type NavGrid } from '../sim/nav';

const TAU = Math.PI * 2;
const TILE = 512;
const TILES_KEPT = 80;

/** Deterministic noise in [0, 1) for integer-ish inputs. */
function hash2(x: number, y: number, k = 0): number {
  const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

function signedArea(pts: readonly { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a;
}

/** Adds shapes to a path, all wound the same way so overlaps merge (nonzero fill). */
function addShapes(path: Path2D, shapes: readonly Shape[]): Path2D {
  for (const s of shapes) {
    if (s.kind === 'circle') {
      path.moveTo(s.x + s.r, s.y);
      path.arc(s.x, s.y, s.r, 0, TAU);
    } else {
      const pts = signedArea(s.pts) < 0 ? [...s.pts].reverse() : s.pts;
      path.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) path.lineTo(pts[i].x, pts[i].y);
      path.closePath();
    }
  }
  return path;
}

interface Boxed {
  shape: Shape;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const boxed = (shapes: readonly Shape[]): Boxed[] =>
  shapes.map((shape) => {
    const b = shapeBox(shape);
    return { shape, x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h };
  });

/** Path of the shapes touching a world box. */
function pathIn(list: readonly Boxed[], x0: number, y0: number, x1: number, y1: number): Path2D {
  const path = new Path2D();
  const pick: Shape[] = [];
  for (const b of list)
    if (b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1) pick.push(b.shape);
  return addShapes(path, pick);
}

interface Tree {
  x: number;
  y: number;
  r: number;
  tone: number;
}

/** Everything precomputed per terrain. */
interface Prepared {
  open: Boxed[];
  lanes: Boxed[];
  river: Boxed[];
  brush: Boxed[];
  /** Coarse distance-to-open over the whole map (for placing trees). */
  coarse: NavGrid;
  /** Trees on the walls, sorted back to front. */
  trees: Tree[];
}

const prepared = new WeakMap<Terrain, Prepared>();

/** How far up the ground (world units) a tree's trunk and the wall it stands on reach. */
const TREE_REACH = 120;

function prepare(t: Terrain): Prepared {
  let p = prepared.get(t);
  if (p) return p;
  const cell = 40;
  const n = Math.ceil(t.size / cell);
  const mask = rasterize(t.open, 0, 0, cell, n, n);
  const coarse: NavGrid = {
    x0: 0,
    y0: 0,
    cell,
    cols: n,
    rows: n,
    sdf: signedDistance(mask, n, n, cell),
  };
  const trees: Tree[] = [];
  const step = 92;
  for (let gy = -1; gy * step < t.size + step; gy++) {
    for (let gx = -1; gx * step < t.size + step; gx++) {
      const x = gx * step + (hash2(gx, gy, 1) - 0.5) * 70;
      const y = gy * step + (hash2(gx, gy, 2) - 0.5) * 70;
      const r = 44 + hash2(gx, gy, 3) * 34;
      const d = clearance(coarse, x, y);
      // Trunks stay in the wall; the forest is thick near the edges, sparse deep in.
      if (d > -r * 0.55) continue;
      if (d < -420 && hash2(gx, gy, 4) > 0.35) continue;
      // Seen at an angle a tree covers the ground behind it (up the screen) as far as
      // its raised canopy reaches: keep that over wall, never over walkable ground.
      const reach = TREE_REACH + r * 1.7;
      let covers = false;
      for (let k = 1; k <= 4 && !covers; k++) {
        if (clearance(coarse, x, y - (reach * k) / 4) > -r * 0.5) covers = true;
      }
      if (covers) continue;
      trees.push({ x, y, r, tone: hash2(gx, gy, 5) });
    }
  }
  trees.sort((a, b) => a.y - b.y);
  p = {
    open: boxed(t.open),
    lanes: boxed(t.lanes),
    river: boxed(t.river),
    brush: boxed(t.brush),
    coarse,
    trees,
  };
  prepared.set(t, p);
  return p;
}

// ---- tiles ---------------------------------------------------------------------

interface TileCache {
  key: string;
  tiles: Map<string, HTMLCanvasElement>;
}
const tileCaches = new WeakMap<Terrain, TileCache>();

function tileCache(t: Terrain, view: Viewport): TileCache {
  const key = `${view.scale.toFixed(5)}|${view.k}|${view.rise}`;
  let c = tileCaches.get(t);
  if (!c || c.key !== key) {
    c = { key, tiles: new Map() };
    tileCaches.set(t, c);
  }
  return c;
}

function getTile(t: Terrain, view: Viewport, ix: number, iy: number): HTMLCanvasElement | null {
  const cache = tileCache(t, view);
  const id = `${ix},${iy}`;
  let tile = cache.tiles.get(id);
  if (tile) {
    // Most recently used last.
    cache.tiles.delete(id);
    cache.tiles.set(id, tile);
    return tile;
  }
  const reuse = cache.tiles.size >= TILES_KEPT ? cache.tiles.keys().next().value : undefined;
  if (reuse !== undefined) {
    tile = cache.tiles.get(reuse);
    cache.tiles.delete(reuse);
  }
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = tile.height = TILE;
  }
  const ctx = tile.getContext('2d');
  if (!ctx) return null;
  renderTile(ctx, t, view, ix, iy);
  cache.tiles.set(id, tile);
  return tile;
}

function renderTile(
  ctx: CanvasRenderingContext2D,
  t: Terrain,
  view: Viewport,
  ix: number,
  iy: number,
): void {
  const p = prepare(t);
  const c = t.colors;
  const s = view.scale;
  const sk = s * view.k;
  const px = ix * TILE;
  const py = iy * TILE;
  // World box of the tile, with room for raised walls and overhanging trees.
  const lift = view.angled ? (t.wallHeight * view.rise) / view.k : 0;
  const wx0 = px / s - 120;
  const wx1 = (px + TILE) / s + 120;
  const wy0 = py / sk - 120;
  const wy1 = (py + TILE) / sk + lift + 220;

  const ground = (): void => ctx.setTransform(s, 0, 0, sk, -px, -py);
  const raised = (): void => ctx.setTransform(s, 0, 0, sk, -px, -py - lift * sk);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = c.wallTop;
  ctx.fillRect(0, 0, TILE, TILE);

  // Wall tops: low shrubs and moss (flat; the open ground and cliffs cover them).
  ctx.save();
  raised();
  for (let band = 0; band < 2; band++) {
    ctx.fillStyle = band === 0 ? c.treeDark : c.tree;
    ctx.globalAlpha = band === 0 ? 0.7 : 0.45;
    ctx.beginPath();
    const sg = 64;
    for (let y = Math.floor(wy0 / sg) * sg; y < wy1; y += sg) {
      for (let x = Math.floor(wx0 / sg) * sg; x < wx1; x += sg) {
        if (hash2(x, y, 81 + band) < 0.5) continue;
        const bx = x + hash2(x, y, 83) * sg;
        const by = y + hash2(x, y, 84) * sg;
        const br = 14 + hash2(x, y, 85 + band) * 26;
        ctx.moveTo(bx + br, by);
        ctx.arc(bx, by, br, 0, TAU);
      }
    }
    ctx.fill();
  }
  ctx.restore();

  const open = pathIn(p.open, wx0, wy0 - lift, wx1, wy1);
  const openHere = pathIn(p.open, wx0, wy0, wx1, wy1);

  ctx.save();
  if (lift > 0) {
    // Cliffs: the raised outline of the open ground, with vertical strata.
    raised();
    ctx.fillStyle = c.cliff;
    ctx.fill(open);
    ctx.clip(open);
    ground();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = c.cliffDark;
    ctx.lineWidth = 6;
    ctx.beginPath();
    for (let x = Math.floor(wx0 / 26) * 26; x < wx1; x += 26) {
      const j = hash2(x, 7);
      ctx.moveTo(x, wy0 - lift);
      ctx.lineTo(x + (j - 0.5) * 8, wy1);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
    // Darker at the foot of each cliff.
    ctx.strokeStyle = c.cliffDark;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 28;
    ctx.stroke(openHere);
    ctx.globalAlpha = 1;
  } else {
    ground();
    ctx.strokeStyle = c.cliffDark;
    ctx.lineWidth = 26;
    ctx.stroke(openHere);
  }

  // Ground.
  ground();
  ctx.save();
  ctx.clip(openHere);
  ctx.fillStyle = c.ground;
  ctx.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
  // Mottled patches and grass tufts, fixed to the world.
  const g = 170;
  ctx.fillStyle = c.groundDark;
  for (let band = 0; band < 2; band++) {
    ctx.globalAlpha = band === 0 ? 0.3 : 0.5;
    ctx.beginPath();
    for (let y = Math.floor(wy0 / g) * g; y < wy1; y += g) {
      for (let x = Math.floor(wx0 / g) * g; x < wx1; x += g) {
        const h = hash2(x, y, 11);
        if (h < 0.45 || (h < 0.75 ? 0 : 1) !== band) continue;
        const cx = x + hash2(x, y, 13) * g;
        const cy = y + hash2(x, y, 14) * g;
        const rx = 50 + hash2(x, y, 15) * 70;
        ctx.moveTo(cx + rx, cy);
        ctx.ellipse(cx, cy, rx, rx * (0.6 + hash2(x, y, 16) * 0.3), 0, 0, TAU);
      }
    }
    ctx.fill();
  }
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = c.brush;
  ctx.lineWidth = 3;
  ctx.beginPath();
  const tg = 46;
  for (let y = Math.floor(wy0 / tg) * tg; y < wy1; y += tg) {
    for (let x = Math.floor(wx0 / tg) * tg; x < wx1; x += tg) {
      if (hash2(x, y, 21) < 0.55) continue;
      const bx = x + hash2(x, y, 22) * tg;
      const by = y + hash2(x, y, 23) * tg;
      ctx.moveTo(bx - 5, by);
      ctx.lineTo(bx - 2, by - 9);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + 1, by - 12);
      ctx.moveTo(bx + 5, by);
      ctx.lineTo(bx + 4, by - 8);
    }
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  // Shade along the foot of the walls.
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 46;
  ctx.stroke(openHere);
  ctx.restore();

  // Lanes: worn edges, dirt and pebbles.
  const lanes = pathIn(p.lanes, wx0, wy0, wx1, wy1);
  ctx.strokeStyle = c.laneEdge;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 22;
  ctx.stroke(lanes);
  ctx.globalAlpha = 1;
  ctx.fillStyle = c.lane;
  ctx.fill(lanes);
  ctx.save();
  ctx.clip(lanes);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  for (let y = Math.floor(wy0 / 40) * 40; y < wy1; y += 40) {
    for (let x = Math.floor(wx0 / 40) * 40; x < wx1; x += 40) {
      if (hash2(x, y, 31) < 0.6) continue;
      const bx = x + hash2(x, y, 32) * 40;
      const by = y + hash2(x, y, 33) * 40;
      const br = 3 + hash2(x, y, 34) * 6;
      ctx.moveTo(bx + br, by);
      ctx.arc(bx, by, br, 0, TAU);
    }
  }
  ctx.fill();
  ctx.restore();

  // Bases: paved platforms with rings and spokes in the team colour.
  for (const b of t.bases) {
    if (b.x + b.r < wx0 || b.x - b.r > wx1 || b.y + b.r < wy0 || b.y - b.r > wy1) continue;
    const team = b.team === 'blue' ? c.blue : c.red;
    ctx.save();
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.clip();
    ctx.fillStyle = c.paving;
    ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    ctx.strokeStyle = c.pavingLine;
    ctx.lineWidth = 6;
    for (let r = 90; r < b.r; r += 90) {
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, TAU);
      ctx.stroke();
    }
    ctx.beginPath();
    for (let a = 0; a < 24; a++) {
      const ang = (a / 24) * TAU;
      ctx.moveTo(b.x + Math.cos(ang) * 90, b.y + Math.sin(ang) * 90);
      ctx.lineTo(b.x + Math.cos(ang) * b.r, b.y + Math.sin(ang) * b.r);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = team;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Fountains: a glowing pool where each team starts.
  for (const f of t.fountains) {
    if (f.x + f.r < wx0 || f.x - f.r > wx1 || f.y + f.r < wy0 || f.y - f.r > wy1) continue;
    const team = f.team === 'blue' ? c.blue : c.red;
    const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
    grad.addColorStop(0, 'rgba(255,255,255,0.55)');
    grad.addColorStop(0.35, team);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = c.rockLight;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r * 0.62, 0, TAU);
    ctx.stroke();
  }

  // River: banks, water, deeper middle and ripples.
  const river = pathIn(p.river, wx0, wy0, wx1, wy1);
  ctx.strokeStyle = c.riverEdge;
  ctx.lineWidth = 46;
  ctx.globalAlpha = 0.8;
  ctx.stroke(river);
  ctx.globalAlpha = 1;
  ctx.fillStyle = c.river;
  ctx.fill(river);
  ctx.save();
  ctx.clip(river);
  ctx.strokeStyle = c.riverDeep;
  ctx.lineWidth = 150;
  ctx.stroke(river);
  ctx.fillStyle = c.riverDeep;
  ctx.globalAlpha = 0.6;
  ctx.fill(river);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(190,230,240,0.18)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let y = Math.floor(wy0 / 70) * 70; y < wy1; y += 70) {
    for (let x = Math.floor(wx0 / 70) * 70; x < wx1; x += 70) {
      if (hash2(x, y, 41) < 0.55) continue;
      const rx = x + hash2(x, y, 42) * 70;
      const ry = y + hash2(x, y, 43) * 70;
      const len = 14 + hash2(x, y, 44) * 22;
      ctx.moveTo(rx - len, ry);
      ctx.quadraticCurveTo(rx, ry - 6, rx + len, ry);
    }
  }
  ctx.stroke();
  ctx.restore();

  // Pits: a sunken floor ringed with standing stones.
  for (const pit of t.pits) {
    if (pit.x + pit.r < wx0 || pit.x - pit.r > wx1 || pit.y + pit.r < wy0 || pit.y - pit.r > wy1) {
      continue;
    }
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.arc(pit.x, pit.y, pit.r * 0.78, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = c.paving;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(pit.x, pit.y, pit.r * 0.78, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = c.rock;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      ctx.beginPath();
      ctx.arc(pit.x + Math.cos(a) * pit.r * 0.86, pit.y + Math.sin(a) * pit.r * 0.86, 15, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(200,155,60,0.35)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(pit.x, pit.y, pit.r * 0.35, 0, TAU);
    ctx.stroke();
  }

  // Camps: a faint marked circle on the ground.
  ctx.strokeStyle = 'rgba(220,200,150,0.22)';
  ctx.lineWidth = 6;
  ctx.setLineDash([22, 16]);
  for (const camp of t.camps) {
    if (camp.x + camp.r < wx0 || camp.x - camp.r > wx1) continue;
    if (camp.y + camp.r < wy0 || camp.y - camp.r > wy1) continue;
    ctx.beginPath();
    ctx.arc(camp.x, camp.y, camp.r * 0.55, 0, TAU);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Brush: dense tall grass.
  const brush = pathIn(p.brush, wx0, wy0, wx1, wy1);
  ctx.fillStyle = c.brushDark;
  ctx.fill(brush);
  ctx.save();
  ctx.clip(brush);
  ctx.strokeStyle = c.brush;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const b of p.brush) {
    if (b.x1 < wx0 || b.x0 > wx1 || b.y1 < wy0 || b.y0 > wy1) continue;
    for (let y = Math.floor(b.y0 / 18) * 18; y < b.y1 + 18; y += 18) {
      for (let x = Math.floor(b.x0 / 18) * 18; x < b.x1; x += 18) {
        const bx = x + hash2(x, y, 51) * 18;
        const by = y + hash2(x, y, 52) * 18;
        const lean = (hash2(x, y, 53) - 0.5) * 14;
        ctx.moveTo(bx, by + 8);
        ctx.lineTo(bx + lean, by - 18);
      }
    }
  }
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.restore();
  ctx.restore();

  // Trees on the wall tops, back to front, standing up with the angled camera.
  const treeLift = lift * sk;
  const up = view.angled ? s * view.rise : 0;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const tr of p.trees) {
    if (tr.x + tr.r < wx0 || tr.x - tr.r > wx1 || tr.y < wy0 - 160 || tr.y > wy1) continue;
    const x = tr.x * s - px;
    const y = tr.y * sk - py - treeLift;
    const r = tr.r * s;
    const trunk = 34 * up;
    if (y + r < -20 || y - r - trunk > TILE + 20) continue;
    // Shadow on the wall top, then trunk, then a layered canopy.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.15, y + r * 0.1 * view.k, r * 0.95, r * 0.95 * view.k, 0, 0, TAU);
    ctx.fill();
    if (trunk > 0) {
      ctx.fillStyle = '#3a2c1e';
      ctx.fillRect(x - r * 0.12, y - trunk, r * 0.24, trunk);
    }
    const cy = y - trunk - r * 0.35 * (up > 0 ? 1 : 0);
    ctx.fillStyle = c.treeDark;
    ctx.beginPath();
    ctx.arc(x, cy, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = tr.tone > 0.5 ? c.tree : c.treeDark;
    ctx.beginPath();
    ctx.arc(x - r * 0.12, cy - r * 0.12, r * 0.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = c.treeLight;
    ctx.globalAlpha = 0.55 + tr.tone * 0.3;
    ctx.beginPath();
    ctx.arc(x - r * 0.3, cy - r * 0.32, r * 0.42, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

/** Draws the scenery, the darkened outside of the playable area and its border. */
export function drawTerrain(ctx: CanvasRenderingContext2D, view: Viewport, map: MapDef): void {
  const t = map.terrain;
  if (!t) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = t.colors.wallTop;
  ctx.fillRect(0, 0, w, h);
  // Whole pixels, so tiles meet without seams.
  const ox = Math.round(view.ox);
  const oy = Math.round(view.oy);
  const ix0 = Math.floor(-ox / TILE);
  const iy0 = Math.floor(-oy / TILE);
  const ix1 = Math.floor((w - ox) / TILE);
  const iy1 = Math.floor((h - oy) / TILE);
  for (let iy = iy0; iy <= iy1; iy++) {
    for (let ix = ix0; ix <= ix1; ix++) {
      const tile = getTile(t, view, ix, iy);
      if (tile) ctx.drawImage(tile, ox + ix * TILE, oy + iy * TILE);
    }
  }
  // Build one tile just outside the view per frame, so walking rarely waits for one.
  const cache = tileCache(t, view);
  const maxI = Math.ceil((t.size * view.scale) / TILE);
  const maxJ = Math.ceil((t.size * view.scale * view.k) / TILE) + 1;
  outer: for (let iy = iy0 - 1; iy <= iy1 + 1; iy++) {
    for (let ix = ix0 - 1; ix <= ix1 + 1; ix++) {
      if (ix < -1 || iy < -1 || ix > maxI || iy > maxJ) continue;
      if (!cache.tiles.has(`${ix},${iy}`)) {
        getTile(t, view, ix, iy);
        break outer;
      }
    }
  }

  // Outside the drill area: darkened, with a gold border around the playable bounds.
  const s = view.scale;
  const sk = s * view.k;
  const b = map.bounds;
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.rect(view.ox + b.x * s, view.oy + b.y * sk, b.w * s, b.h * sk);
  ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(200,155,60,0.6)';
  ctx.lineWidth = Math.max(1, 2 * view.dpr);
  ctx.strokeRect(view.ox + b.x * s, view.oy + b.y * sk, b.w * s, b.h * sk);
}

const TOWER_R = 62;
const TOWER_H = 230;
const GATE_R = 50;
const GATE_H = 70;
const CORE_R = 120;
const CORE_H = 150;

/** A standing cylinder (pillar, tower body) at (x, y). Straight down: a lit disc. */
export function drawCylinder(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  x: number,
  y: number,
  r: number,
  height: number,
  side: string,
  top: string,
  taper = 1,
  /** Height its base starts at (stacking a shaft on a plinth). */
  base = 0,
): void {
  const s = view.scale;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const cx = view.ox + x * s;
  const cy = view.oy + y * s * view.k - base * s * view.rise;
  const rx = r * s;
  const ry = r * s * view.k;
  const up = height * s * view.rise;
  const trx = rx * (up > 0 ? taper : 1);
  const tryy = ry * (up > 0 ? taper : 1);
  if (up > 0) {
    const g = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    g.addColorStop(0, top);
    g.addColorStop(0.45, side);
    g.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(cx - trx, cy - up);
    ctx.ellipse(cx, cy - up, trx, tryy, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.ellipse(cx, cy - up, trx, tryy, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = Math.max(1, 2 * view.dpr);
  ctx.stroke();
}

/** Soft shadow on the ground under something standing at (x, y). */
export function drawShadow(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  x: number,
  y: number,
  r: number,
): void {
  view.ground(ctx);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.15, r * 1.05, 0, TAU);
  ctx.fill();
}

/** A boulder: an irregular block, its top lit and the near faces in shade. */
export function drawRock(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  x: number,
  y: number,
  r: number,
  t: Terrain,
): void {
  const s = view.scale;
  const k = view.k;
  const up = r * 0.9 * s * view.rise;
  const cx = view.ox + x * s;
  const cy = view.oy + y * s * k;
  const n = 7;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + hash2(x, y, 60) * 0.6;
    const rr = r * (0.82 + hash2(x + i, y, 61) * 0.3) * s;
    xs.push(cx + Math.cos(a) * rr);
    ys.push(cy + Math.sin(a) * rr * k);
  }
  drawShadow(ctx, view, x, y, r);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineJoin = 'round';
  if (up > 0) {
    // Faces whose outward normal points toward the camera (down the screen).
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      // Outward normal (dy, -dx): keep faces whose normal points down the screen.
      if (xs[j] >= xs[i]) continue;
      // Lit from the left.
      ctx.fillStyle = ys[j] - ys[i] < 0 ? t.colors.rock : '#3e3d39';
      ctx.beginPath();
      ctx.moveTo(xs[i], ys[i]);
      ctx.lineTo(xs[j], ys[j]);
      ctx.lineTo(xs[j], ys[j] - up);
      ctx.lineTo(xs[i], ys[i] - up);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = t.colors.rockLight;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = Math.max(1, 1.5 * view.dpr);
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    if (i === 0) ctx.moveTo(xs[i], ys[i] - up);
    else ctx.lineTo(xs[i], ys[i] - up);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.lineJoin = 'miter';
}

/** A crystal (diamond) floating at screen point (cx, cy). */
function crystal(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  cx: number,
  cy: number,
  cr: number,
  color: string,
): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = Math.max(1, 1.5 * view.dpr);
  ctx.beginPath();
  ctx.moveTo(cx, cy - cr);
  ctx.lineTo(cx + cr * 0.6, cy);
  ctx.lineTo(cx, cy + cr * 0.8);
  ctx.lineTo(cx - cr * 0.6, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - cr);
  ctx.lineTo(cx - cr * 0.6, cy);
  ctx.lineTo(cx, cy - cr * 0.1);
  ctx.closePath();
  ctx.fill();
}

/** A tower, gate or base core, in its team's colour. */
export function drawStructure(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  st: Structure,
  t: Terrain,
): void {
  const team = st.team === 'blue' ? t.colors.blue : t.colors.red;
  const s = view.scale;
  const sx = view.ox + st.x * s;
  const sy = view.oy + st.y * s * view.k;
  const angled = view.angled;
  if (st.kind === 'tower') {
    drawShadow(ctx, view, st.x, st.y, TOWER_R * 1.15);
    // Stepped stone plinth, a tapering shaft, then the crystal.
    drawCylinder(ctx, view, st.x, st.y, TOWER_R * 1.1, 26, '#4a4e55', '#6e737b');
    drawCylinder(ctx, view, st.x, st.y, TOWER_R * 0.7, TOWER_H - 26, '#50555e', '#7a808a', 0.7, 26);
    const top = sy - TOWER_H * s * view.rise;
    const cr = TOWER_R * s * 0.55;
    // Team band below the crystal.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = team;
    ctx.beginPath();
    ctx.ellipse(sx, top, TOWER_R * 0.5 * s, TOWER_R * 0.5 * s * view.k, 0, 0, TAU);
    ctx.fill();
    crystal(ctx, view, sx, top - (angled ? cr * 1.4 : 0), cr, team);
  } else if (st.kind === 'gate') {
    drawShadow(ctx, view, st.x, st.y, GATE_R * 1.1);
    drawCylinder(ctx, view, st.x, st.y, GATE_R, GATE_H, '#4a4e55', '#6e737b');
    const top = sy - GATE_H * s * view.rise;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.strokeStyle = team;
    ctx.lineWidth = Math.max(2, 6 * s);
    ctx.beginPath();
    ctx.ellipse(
      sx,
      top - (angled ? 26 * s : 0),
      GATE_R * 0.8 * s,
      GATE_R * 0.8 * s * (angled ? 1 : view.k),
      0,
      0,
      TAU,
    );
    ctx.stroke();
    crystal(ctx, view, sx, top - (angled ? 26 * s : 0), GATE_R * 0.45 * s, team);
  } else {
    drawShadow(ctx, view, st.x, st.y, CORE_R * 1.1);
    drawCylinder(ctx, view, st.x, st.y, CORE_R, 40, '#4a4e55', '#6e737b');
    const top = sy - 40 * s * view.rise;
    const cr = CORE_R * s * 0.75;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const glow = ctx.createRadialGradient(sx, top, 0, sx, top, CORE_R * s);
    glow.addColorStop(0, 'rgba(255,255,255,0.5)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sx, top, CORE_R * s, 0, TAU);
    ctx.fill();
    crystal(ctx, view, sx, top - (angled ? (CORE_H - 40) * s * view.rise : 0), cr, team);
  }
}

// ---- minimap -----------------------------------------------------------------

/** Where the minimap sits on the canvas (device pixels). */
export function minimapRect(
  w: number,
  h: number,
  dpr: number,
): { x: number; y: number; size: number } {
  const size = Math.round(Math.min(w, h) * 0.26);
  const pad = Math.round(12 * dpr);
  return { x: w - size - pad, y: h - size - pad, size };
}

const minimapCache = new WeakMap<Terrain, HTMLCanvasElement>();

function minimapImage(t: Terrain, size: number): HTMLCanvasElement | null {
  let img = minimapCache.get(t);
  if (img && img.width === size) return img;
  img = document.createElement('canvas');
  img.width = img.height = size;
  const ctx = img.getContext('2d');
  if (!ctx) return null;
  const p = prepare(t);
  const k = size / t.size;
  ctx.fillStyle = '#10190f';
  ctx.fillRect(0, 0, size, size);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  const all = (list: Boxed[]): Path2D => pathIn(list, -1e9, -1e9, 1e9, 1e9);
  ctx.fillStyle = t.colors.ground;
  ctx.fill(all(p.open));
  ctx.fillStyle = t.colors.lane;
  ctx.fill(all(p.lanes));
  ctx.fillStyle = t.colors.river;
  ctx.fill(all(p.river));
  ctx.fillStyle = t.colors.brush;
  ctx.fill(all(p.brush));
  for (const pit of t.pits) {
    ctx.strokeStyle = t.colors.rockLight;
    ctx.lineWidth = 40;
    ctx.beginPath();
    ctx.arc(pit.x, pit.y, pit.r * 0.8, 0, TAU);
    ctx.stroke();
  }
  for (const b of t.bases) {
    ctx.fillStyle = b.team === 'blue' ? t.colors.blue : t.colors.red;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const st of t.structures) {
    ctx.fillStyle = st.team === 'blue' ? '#8fb3ff' : '#ff9a8f';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.kind === 'core' ? 120 : st.kind === 'gate' ? 60 : 75, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  minimapCache.set(t, img);
  return img;
}

export interface MinimapDots {
  playerX: number;
  playerY: number;
  enemies: readonly { x: number; y: number; dead: boolean }[];
}

/**
 * Bottom-right minimap: the whole map, the drill area, what the camera sees, units,
 * and (when `spots` is given) each drill's default spot as a gold marker.
 */
export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  map: MapDef,
  dots: MinimapDots | null,
  spots: readonly { x: number; y: number }[] | null,
  hint: string | null,
): void {
  const t = map.terrain;
  if (!t) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const { x: x0, y: y0, size } = minimapRect(w, h, view.dpr);
  const img = minimapImage(t, size);
  if (!img) return;
  const k = size / t.size;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x0 - 4, y0 - 4, size + 8, size + 8);
  ctx.drawImage(img, x0, y0);
  ctx.strokeStyle = 'rgba(200,155,60,0.9)';
  ctx.lineWidth = Math.max(1, view.dpr);
  ctx.strokeRect(x0 - 0.5, y0 - 0.5, size + 1, size + 1);

  if (spots) {
    const d = Math.max(3, 4 * view.dpr);
    ctx.fillStyle = 'rgba(200,155,60,0.85)';
    for (const sp of spots) {
      const sx = x0 + sp.x * k;
      const sy = y0 + sp.y * k;
      ctx.beginPath();
      ctx.moveTo(sx, sy - d);
      ctx.lineTo(sx + d, sy);
      ctx.lineTo(sx, sy + d);
      ctx.lineTo(sx - d, sy);
      ctx.closePath();
      ctx.fill();
    }
  }

  const b = map.bounds;
  ctx.strokeStyle = '#e8c06a';
  ctx.lineWidth = Math.max(1, 1.5 * view.dpr);
  ctx.strokeRect(x0 + b.x * k, y0 + b.y * k, b.w * k, b.h * k);

  // What the camera sees.
  const vx = -view.ox / view.scale;
  const vy = -view.oy / (view.scale * view.k);
  const vw = w / view.scale;
  const vh = h / (view.scale * view.k);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = Math.max(1, view.dpr);
  ctx.strokeRect(x0 + vx * k, y0 + vy * k, vw * k, vh * k);

  if (hint) {
    ctx.font = `${Math.round(11 * view.dpr)}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(230,237,243,0.75)';
    ctx.fillText(hint, x0 + size, y0 - 8 * view.dpr);
  }

  if (!dots) return;
  const r = Math.max(2, 2.5 * view.dpr);
  ctx.fillStyle = '#ff6b6b';
  for (const e of dots.enemies) {
    if (e.dead) continue;
    ctx.beginPath();
    ctx.arc(x0 + e.x * k, y0 + e.y * k, r, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = '#7fd4ff';
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x0 + dots.playerX * k, y0 + dots.playerY * k, r * 1.4, 0, TAU);
  ctx.fill();
  ctx.stroke();
}
