// Walls for big maps. A drill on the big map plays inside a rectangle, but the map's
// jungle walls cut through it, so the sim needs to know where units can stand.
//
// A NavGrid covers the drill rectangle with square cells. Each cell stores its signed
// distance to the nearest wall (positive in the open, negative inside walls), which
// gives cheap circle push-out (move along the distance gradient) and line-of-sight
// checks. Everything outside the rectangle, and open ground not connected to the
// player's start, counts as wall, so the playable area is one connected piece.
//
// Pure and deterministic: built from map data only.

import type { Point, Rect, Shape } from '../maps/types';

export interface NavGrid {
  /** World position of cell (0, 0)'s top-left corner. */
  readonly x0: number;
  readonly y0: number;
  readonly cell: number;
  readonly cols: number;
  readonly rows: number;
  /** Signed distance to the nearest wall at each cell centre (world units). */
  readonly sdf: Float32Array;
}

const INF = 1e20;

/** True where (x, y) is inside any of the shapes. */
export function insideAny(shapes: readonly Shape[], x: number, y: number): boolean {
  for (const s of shapes) if (insideShape(s, x, y)) return true;
  return false;
}

export function insideShape(s: Shape, x: number, y: number): boolean {
  if (s.kind === 'circle') {
    const dx = x - s.x;
    const dy = y - s.y;
    return dx * dx + dy * dy <= s.r * s.r;
  }
  const pts = s.pts;
  let hit = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Axis-aligned box of a shape. */
export function shapeBox(s: Shape): Rect {
  if (s.kind === 'circle') return { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of s.pts) {
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/**
 * Marks the cells (of a grid at x0, y0) whose centres are inside any shape. Only looks
 * at cells under each shape's box, so big maps with many shapes stay quick.
 */
export function rasterize(
  shapes: readonly Shape[],
  x0: number,
  y0: number,
  cell: number,
  cols: number,
  rows: number,
): Uint8Array {
  const open = new Uint8Array(cols * rows);
  for (const s of shapes) {
    const b = shapeBox(s);
    const c0 = Math.max(0, Math.floor((b.x - x0) / cell));
    const c1 = Math.min(cols - 1, Math.ceil((b.x + b.w - x0) / cell));
    const r0 = Math.max(0, Math.floor((b.y - y0) / cell));
    const r1 = Math.min(rows - 1, Math.ceil((b.y + b.h - y0) / cell));
    for (let r = r0; r <= r1; r++) {
      const y = y0 + (r + 0.5) * cell;
      for (let c = c0; c <= c1; c++) {
        const i = r * cols + c;
        if (open[i]) continue;
        if (insideShape(s, x0 + (c + 0.5) * cell, y)) open[i] = 1;
      }
    }
  }
  return open;
}

/** 1D squared distance transform (Felzenszwalb & Huttenlocher), in place on f. */
function edt1d(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const dq = q - v[k];
    d[q] = dq * dq + f[v[k]];
  }
  for (let q = 0; q < n; q++) f[q] = d[q];
}

/** Squared distance (in cells) from every cell to the nearest cell where `seed` is 1. */
function edt(seed: Uint8Array, cols: number, rows: number): Float64Array {
  const out = new Float64Array(cols * rows);
  for (let i = 0; i < out.length; i++) out[i] = seed[i] ? 0 : INF;
  const n = Math.max(cols, rows);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) f[r] = out[r * cols + c];
    edt1d(f, rows, d, v, z);
    for (let r = 0; r < rows; r++) out[r * cols + c] = f[r];
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) f[c] = out[r * cols + c];
    edt1d(f, cols, d, v, z);
    for (let c = 0; c < cols; c++) out[r * cols + c] = f[c];
  }
  return out;
}

/** Signed distance (world units) to the open/wall boundary at each cell centre. */
export function signedDistance(
  open: Uint8Array,
  cols: number,
  rows: number,
  cell: number,
): Float32Array {
  const wall = new Uint8Array(open.length);
  for (let i = 0; i < open.length; i++) wall[i] = open[i] ? 0 : 1;
  const toWall = edt(wall, cols, rows);
  const toOpen = edt(open, cols, rows);
  const sdf = new Float32Array(open.length);
  for (let i = 0; i < open.length; i++) {
    sdf[i] = open[i] ? (Math.sqrt(toWall[i]) - 0.5) * cell : -(Math.sqrt(toOpen[i]) - 0.5) * cell;
  }
  return sdf;
}

/** The k-th (0-3) side neighbour of cell i at column c, row r, or -1 off the grid. */
function neighbour(i: number, c: number, r: number, k: number, cols: number, rows: number): number {
  if (k === 0) return c > 0 ? i - 1 : -1;
  if (k === 1) return c < cols - 1 ? i + 1 : -1;
  if (k === 2) return r > 0 ? i - cols : -1;
  return r < rows - 1 ? i + cols : -1;
}

/** Keeps only the open cells connected to `start` (4-neighbour flood fill). */
function keepConnected(open: Uint8Array, cols: number, rows: number, start: number): void {
  const seen = new Uint8Array(open.length);
  const queue = new Int32Array(open.length);
  let head = 0;
  let tail = 0;
  if (open[start]) {
    seen[start] = 1;
    queue[tail++] = start;
  }
  while (head < tail) {
    const i = queue[head++];
    const c = i % cols;
    const r = (i - c) / cols;
    for (let k = 0; k < 4; k++) {
      const j = neighbour(i, c, r, k, cols, rows);
      if (j >= 0 && open[j] && !seen[j]) {
        seen[j] = 1;
        queue[tail++] = j;
      }
    }
  }
  for (let i = 0; i < open.length; i++) open[i] = seen[i];
}

export const NAV_CELL = 20;

/**
 * A nav grid for a drill rectangle: open where inside `open` and not inside `solid`.
 * `start` is moved to the nearest spot with at least `startClearance` of room, and only
 * open ground connected to it is kept.
 */
export function buildNav(
  open: readonly Shape[],
  bounds: Rect,
  start: Point,
  startClearance: number,
  solid: readonly Shape[] = [],
): { nav: NavGrid; start: Point } {
  const cell = NAV_CELL;
  // One wall cell of margin around the rectangle, so its edges are walls too.
  const x0 = bounds.x - cell;
  const y0 = bounds.y - cell;
  const cols = Math.ceil(bounds.w / cell) + 2;
  const rows = Math.ceil(bounds.h / cell) + 2;
  const mask = rasterize(open, x0, y0, cell, cols, rows);
  const blocked = rasterize(solid, x0, y0, cell, cols, rows);
  for (let i = 0; i < mask.length; i++) if (blocked[i]) mask[i] = 0;
  for (let c = 0; c < cols; c++) {
    mask[c] = 0;
    mask[(rows - 1) * cols + c] = 0;
  }
  for (let r = 0; r < rows; r++) {
    mask[r * cols] = 0;
    mask[r * cols + cols - 1] = 0;
  }
  let nav: NavGrid = { x0, y0, cell, cols, rows, sdf: signedDistance(mask, cols, rows, cell) };
  const s = { x: start.x, y: start.y };
  snapToRoom(nav, s, startClearance);
  keepConnected(mask, cols, rows, cellIndex(nav, s.x, s.y));
  nav = { x0, y0, cell, cols, rows, sdf: signedDistance(mask, cols, rows, cell) };
  return { nav, start: s };
}

export function cellIndex(nav: NavGrid, x: number, y: number): number {
  const c = Math.max(0, Math.min(nav.cols - 1, Math.floor((x - nav.x0) / nav.cell)));
  const r = Math.max(0, Math.min(nav.rows - 1, Math.floor((y - nav.y0) / nav.cell)));
  return r * nav.cols + c;
}

export function cellX(nav: NavGrid, i: number): number {
  return nav.x0 + ((i % nav.cols) + 0.5) * nav.cell;
}

export function cellY(nav: NavGrid, i: number): number {
  return nav.y0 + (Math.floor(i / nav.cols) + 0.5) * nav.cell;
}

/** Distance to the nearest wall at (x, y), interpolated between cell centres. */
export function clearance(nav: NavGrid, x: number, y: number): number {
  const { cols, rows, cell, sdf } = nav;
  const fx = (x - nav.x0) / cell - 0.5;
  const fy = (y - nav.y0) / cell - 0.5;
  const c0 = Math.max(0, Math.min(cols - 2, Math.floor(fx)));
  const r0 = Math.max(0, Math.min(rows - 2, Math.floor(fy)));
  const tx = Math.max(0, Math.min(1, fx - c0));
  const ty = Math.max(0, Math.min(1, fy - r0));
  const i = r0 * cols + c0;
  const a = sdf[i] + (sdf[i + 1] - sdf[i]) * tx;
  const b = sdf[i + cols] + (sdf[i + cols + 1] - sdf[i + cols]) * tx;
  let d = a + (b - a) * ty;
  // Outside the grid is wall: keep the distance falling away from it.
  const ox = Math.max(nav.x0 - x, x - (nav.x0 + cols * cell), 0);
  const oy = Math.max(nav.y0 - y, y - (nav.y0 + rows * cell), 0);
  if (ox > 0 || oy > 0) d = Math.min(d, -Math.hypot(ox, oy));
  return d;
}

/** Pushes a circle of radius r at `o` out of the walls. */
export function pushOut(nav: NavGrid, o: { x: number; y: number }, r: number): void {
  const h = nav.cell * 0.5;
  for (let k = 0; k < 4; k++) {
    const d = clearance(nav, o.x, o.y);
    if (d >= r) return;
    let gx = clearance(nav, o.x + h, o.y) - clearance(nav, o.x - h, o.y);
    let gy = clearance(nav, o.x, o.y + h) - clearance(nav, o.x, o.y - h);
    const g = Math.hypot(gx, gy);
    if (g < 1e-6) {
      snapToRoom(nav, o, r);
      return;
    }
    gx /= g;
    gy /= g;
    o.x += gx * (r - d);
    o.y += gy * (r - d);
  }
}

/** Whether a circle of radius r can slide straight from a to b without touching a wall. */
export function lineClear(
  nav: NavGrid,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number,
): boolean {
  const len = Math.hypot(bx - ax, by - ay);
  // March by the free distance (at least half a cell), like sphere tracing.
  let t = 0;
  while (t < len) {
    const k = t / len;
    const d = clearance(nav, ax + (bx - ax) * k, ay + (by - ay) * k);
    if (d < r) return false;
    t += Math.max(nav.cell * 0.5, d - r);
  }
  return clearance(nav, bx, by) >= r;
}

/**
 * Moves `o` to the nearest cell centre with at least `room` of clearance (or, if no
 * cell has that much, the roomiest one). Breadth-first, so it stays nearby.
 */
export function snapToRoom(nav: NavGrid, o: { x: number; y: number }, room: number): void {
  if (clearance(nav, o.x, o.y) >= room) return;
  const { cols, rows, sdf } = nav;
  const n = cols * rows;
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  const start = cellIndex(nav, o.x, o.y);
  let head = 0;
  let tail = 0;
  seen[start] = 1;
  queue[tail++] = start;
  let best = start;
  while (head < tail) {
    const i = queue[head++];
    if (sdf[i] >= room) {
      o.x = cellX(nav, i);
      o.y = cellY(nav, i);
      return;
    }
    if (sdf[i] > sdf[best]) best = i;
    const c = i % cols;
    const r = (i - c) / cols;
    for (let k = 0; k < 4; k++) {
      const j = neighbour(i, c, r, k, cols, rows);
      if (j >= 0 && !seen[j]) {
        seen[j] = 1;
        queue[tail++] = j;
      }
    }
  }
  o.x = cellX(nav, best);
  o.y = cellY(nav, best);
}
