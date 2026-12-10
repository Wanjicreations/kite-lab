// Draws a big map's scenery every frame (the camera moves, so nothing is cached
// except the shape paths): raised walls with cliff faces when the camera is angled,
// open ground, dirt lanes, the river, brush, base platforms and standing structures.
// Also the minimap.
//
// Walls are everything outside the open shapes. With an angled camera their tops sit
// `wallHeight` up, so the open area seen at the top surface is the open shapes moved
// up the screen. Filling that in cliff colour and then the ground (clipped to it)
// leaves exactly the visible cliff faces: the far edges of each open area.

import type { Viewport } from '../core/viewport';
import type { MapDef, Shape, Structure, Terrain } from '../maps/types';

const TAU = Math.PI * 2;
const GRID = 120;

function signedArea(pts: readonly { x: number; y: number }[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return a;
}

/** One path holding every shape, all wound the same way so overlaps merge (nonzero). */
function unionPath(shapes: readonly Shape[]): Path2D {
  const path = new Path2D();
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

interface Paths {
  open: Path2D;
  lanes: Path2D;
  river: Path2D;
  brush: Path2D;
}

const pathCache = new WeakMap<Terrain, Paths>();

function pathsFor(t: Terrain): Paths {
  let p = pathCache.get(t);
  if (!p) {
    p = {
      open: unionPath(t.open),
      lanes: unionPath(t.lanes),
      river: unionPath(t.river),
      brush: unionPath(t.brush),
    };
    pathCache.set(t, p);
  }
  return p;
}

/** Draws the scenery, the darkened outside of the playable area and its border. */
export function drawTerrain(ctx: CanvasRenderingContext2D, view: Viewport, map: MapDef): void {
  const t = map.terrain;
  if (!t) return;
  const c = t.colors;
  const paths = pathsFor(t);
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = c.wallTop;
  ctx.fillRect(0, 0, w, h);

  // Wall tops are raised: their open area appears this far up the ground (world y).
  const lift = view.angled ? (t.wallHeight * view.rise) / view.k : 0;
  const s = view.scale;
  const sk = s * view.k;

  ctx.save();
  if (lift > 0) {
    ctx.setTransform(s, 0, 0, sk, view.ox, view.oy - lift * sk);
    ctx.fillStyle = c.cliff;
    ctx.fill(paths.open);
    ctx.clip(paths.open);
  } else {
    // Straight down: a dark rim marks where the walls begin.
    view.ground(ctx);
    ctx.strokeStyle = c.cliff;
    ctx.lineWidth = 22;
    ctx.stroke(paths.open);
  }
  view.ground(ctx);
  ctx.fillStyle = c.ground;
  ctx.fill(paths.open);
  ctx.fillStyle = c.lane;
  ctx.fill(paths.lanes);
  // River: a lighter bank (the outer half of a wide stroke), then the water over it.
  ctx.strokeStyle = c.riverEdge;
  ctx.lineWidth = 50;
  ctx.stroke(paths.river);
  ctx.fillStyle = c.river;
  ctx.fill(paths.river);
  ctx.fillStyle = c.brush;
  ctx.fill(paths.brush);

  for (const b of t.bases) {
    ctx.fillStyle = b.team === 'blue' ? c.blue : c.red;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 10;
    ctx.strokeStyle = b.team === 'blue' ? c.blue : c.red;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // A faint ground grid in view, so movement reads even on plain ground.
  const x0 = Math.floor(-view.ox / s / GRID) * GRID;
  const x1 = (w - view.ox) / s;
  const y0 = Math.floor(-view.oy / sk / GRID) * GRID;
  const y1 = (h - view.oy) / sk;
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = x0; x <= x1; x += GRID) {
    ctx.moveTo(x, y0);
    ctx.lineTo(x, y1);
  }
  for (let y = y0; y <= y1; y += GRID) {
    ctx.moveTo(x0, y);
    ctx.lineTo(x1, y);
  }
  ctx.stroke();
  ctx.restore();

  // Outside the drill area: darkened, with a gold border around the playable bounds.
  const b = map.bounds;
  view.ground(ctx);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.rect(x0 - GRID, y0 - GRID, x1 - x0 + 2 * GRID, y1 - y0 + 2 * GRID + lift);
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(200,155,60,0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(b.x, b.y, b.w, b.h);
}

const TOWER_R = 62;
const TOWER_H = 230;
const CORE_R = 120;
const CORE_H = 170;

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
): void {
  const s = view.scale;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const cx = view.ox + x * s;
  const cy = view.oy + y * s * view.k;
  const rx = r * s;
  const ry = r * s * view.k;
  const up = height * s * view.rise;
  if (up > 0) {
    const g = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    g.addColorStop(0, top);
    g.addColorStop(0.45, side);
    g.addColorStop(1, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI);
    ctx.lineTo(cx - rx, cy - up);
    ctx.ellipse(cx, cy - up, rx, ry, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.ellipse(cx, cy - up, rx, ry, 0, 0, TAU);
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

/** A tower or a base core, in its team's colour. */
export function drawStructure(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  st: Structure,
  t: Terrain,
): void {
  const team = st.team === 'blue' ? t.colors.blue : t.colors.red;
  const r = st.kind === 'core' ? CORE_R : TOWER_R;
  const hgt = st.kind === 'core' ? CORE_H : TOWER_H;
  drawShadow(ctx, view, st.x, st.y, r * 1.1);
  drawCylinder(ctx, view, st.x, st.y, r, hgt, '#4a5058', '#6b727c');
  // Glowing crystal on top.
  const s = view.scale;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const cx = view.ox + st.x * s;
  const cy = view.oy + st.y * s * view.k - hgt * s * view.rise;
  const cr = r * s * (st.kind === 'core' ? 0.75 : 0.55);
  const lift = view.angled ? cr * 1.3 : 0;
  ctx.fillStyle = team;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = Math.max(1, 1.5 * view.dpr);
  ctx.beginPath();
  ctx.moveTo(cx, cy - lift - cr);
  ctx.lineTo(cx + cr * 0.6, cy - lift);
  ctx.lineTo(cx, cy - lift + cr * 0.8);
  ctx.lineTo(cx - cr * 0.6, cy - lift);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

// ---- minimap -----------------------------------------------------------------

const minimapCache = new WeakMap<Terrain, HTMLCanvasElement>();

function minimapImage(map: MapDef, size: number): HTMLCanvasElement | null {
  const t = map.terrain;
  if (!t) return null;
  let img = minimapCache.get(t);
  if (img && img.width === size) return img;
  img = document.createElement('canvas');
  img.width = img.height = size;
  const ctx = img.getContext('2d');
  if (!ctx) return null;
  const paths = pathsFor(t);
  const k = size / map.world.w;
  ctx.fillStyle = t.colors.wallTop;
  ctx.fillRect(0, 0, size, size);
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.fillStyle = t.colors.ground;
  ctx.fill(paths.open);
  ctx.fillStyle = t.colors.lane;
  ctx.fill(paths.lanes);
  ctx.fillStyle = t.colors.river;
  ctx.fill(paths.river);
  for (const b of t.bases) {
    ctx.fillStyle = b.team === 'blue' ? t.colors.blue : t.colors.red;
    ctx.globalAlpha = 0.6;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const st of t.structures) {
    ctx.fillStyle = st.team === 'blue' ? '#8fb3ff' : '#ff8f8f';
    ctx.beginPath();
    ctx.arc(st.x, st.y, st.kind === 'core' ? 110 : 70, 0, TAU);
    ctx.fill();
  }
  minimapCache.set(t, img);
  return img;
}

export interface MinimapDots {
  playerX: number;
  playerY: number;
  enemies: readonly { x: number; y: number; dead: boolean }[];
}

/** Bottom-right minimap: the whole map, the drill area, what the camera sees, and units. */
export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  view: Viewport,
  map: MapDef,
  dots: MinimapDots | null,
): void {
  if (!map.terrain) return;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const size = Math.round(Math.min(w, h) * 0.24);
  const img = minimapImage(map, size);
  if (!img) return;
  const pad = Math.round(12 * view.dpr);
  const x0 = w - size - pad;
  const y0 = h - size - pad;
  const k = size / map.world.w;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 0.92;
  ctx.drawImage(img, x0, y0);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(200,155,60,0.9)';
  ctx.lineWidth = Math.max(1, view.dpr);
  ctx.strokeRect(x0 - 0.5, y0 - 0.5, size + 1, size + 1);

  const b = map.bounds;
  ctx.strokeStyle = '#c89b3c';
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
