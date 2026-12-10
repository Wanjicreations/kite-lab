// Walking on maps with walls: straight at the goal when nothing is in the way,
// otherwise along a distance field from the goal (Dijkstra over the nav grid), aiming
// at the farthest point down the field that can be reached in a straight line.
// Without walls this is exactly moveToward, so the classic maps are unchanged.

import { DT } from '../config';
import { cellIndex, cellX, cellY, clearance, lineClear, type NavGrid } from './nav';
import { moveToward, type Pos } from './math';
import type { SimState } from './state';

/** Cells need this much room to be walked through (narrowest corridors stay usable). */
const PASS = 12;
/** How far down the field to look for a shortcut, in cells. */
const LOOKAHEAD = 14;
const DIAG = Math.SQRT2;

interface Field {
  goal: number;
  dist: Float32Array;
}

/** A few recent fields per grid (one goal per unit type at a time is typical). */
const fieldCache = new WeakMap<NavGrid, Field[]>();
const FIELDS_KEPT = 8;

/** Binary heap of cell indices keyed by dist, reused between field builds. */
let heap = new Int32Array(1024);

function fieldFor(nav: NavGrid, goal: number): Field {
  let list = fieldCache.get(nav);
  if (!list) {
    list = [];
    fieldCache.set(nav, list);
  }
  for (let i = 0; i < list.length; i++) {
    const f = list[i];
    if (f.goal === goal) {
      if (i > 0) {
        list.splice(i, 1);
        list.unshift(f);
      }
      return f;
    }
  }
  const f = buildField(nav, goal, list.length >= FIELDS_KEPT ? list.pop()!.dist : null);
  list.unshift(f);
  return f;
}

function buildField(nav: NavGrid, goal: number, reuse: Float32Array | null): Field {
  const { cols, rows, sdf } = nav;
  const n = cols * rows;
  const dist = reuse && reuse.length === n ? reuse : new Float32Array(n);
  dist.fill(Infinity);
  if (heap.length < n * 4) heap = new Int32Array(n * 4);
  let size = 0;
  const push = (i: number): void => {
    let k = size++;
    heap[k] = i;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (dist[heap[p]] <= dist[i]) break;
      heap[k] = heap[p];
      heap[p] = i;
      k = p;
    }
  };
  const pop = (): number => {
    const top = heap[0];
    const last = heap[--size];
    let k = 0;
    for (;;) {
      const l = 2 * k + 1;
      if (l >= size) break;
      const r = l + 1;
      const c = r < size && dist[heap[r]] < dist[heap[l]] ? r : l;
      if (dist[heap[c]] >= dist[last]) break;
      heap[k] = heap[c];
      k = c;
    }
    heap[k] = last;
    return top;
  };
  dist[goal] = 0;
  push(goal);
  while (size > 0) {
    const i = pop();
    const d = dist[i];
    const c = i % cols;
    const r = (i - c) / cols;
    for (let dy = -1; dy <= 1; dy++) {
      const rr = r + dy;
      if (rr < 0 || rr >= rows) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const cc = c + dx;
        if (cc < 0 || cc >= cols) continue;
        const j = rr * cols + cc;
        // Walls are impassable, except right around the goal (a goal against a wall).
        if (sdf[j] < PASS && d >= 3) continue;
        // No cutting corners between two walls.
        if (dx !== 0 && dy !== 0 && (sdf[r * cols + cc] < PASS || sdf[rr * cols + c] < PASS)) {
          continue;
        }
        const nd = d + (dx !== 0 && dy !== 0 ? DIAG : 1);
        if (nd < dist[j]) {
          dist[j] = nd;
          push(j);
        }
      }
    }
  }
  return { goal, dist };
}

/** Scratch waypoint. */
const way = { x: 0, y: 0 };

/**
 * Where a unit at `o` (radius r) should head next to reach (tx, ty): the goal itself if
 * the way is clear, else the farthest reachable point down the distance field.
 */
export function waypoint(nav: NavGrid, o: Pos, r: number, tx: number, ty: number): Pos {
  way.x = tx;
  way.y = ty;
  const room = Math.min(r, PASS);
  if (lineClear(nav, o.x, o.y, tx, ty, room)) return way;
  const { cols, rows } = nav;
  const field = fieldFor(nav, cellIndex(nav, tx, ty));
  const dist = field.dist;
  let i = cellIndex(nav, o.x, o.y);
  // Standing in a cell the field doesn't reach (hugging a wall): start from the best
  // neighbour.
  if (!Number.isFinite(dist[i])) {
    let best = -1;
    const c = i % cols;
    const rr = (i - c) / cols;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const cc = c + dx;
        const r2 = rr + dy;
        if (cc < 0 || r2 < 0 || cc >= cols || r2 >= rows) continue;
        const j = r2 * cols + cc;
        if (Number.isFinite(dist[j]) && (best < 0 || dist[j] < dist[best])) best = j;
      }
    }
    if (best < 0) return way;
    i = best;
  }
  let pick = i;
  for (let step = 0; step < LOOKAHEAD; step++) {
    const c = i % cols;
    const rr = (i - c) / cols;
    let next = i;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cc = c + dx;
        const r2 = rr + dy;
        if (cc < 0 || r2 < 0 || cc >= cols || r2 >= rows) continue;
        const j = r2 * cols + cc;
        if (dist[j] < dist[next]) next = j;
      }
    }
    if (next === i) break;
    i = next;
    if (lineClear(nav, o.x, o.y, cellX(nav, i), cellY(nav, i), room)) pick = i;
  }
  way.x = cellX(nav, pick);
  way.y = cellY(nav, pick);
  return way;
}

/**
 * Moves `o` toward (tx, ty) at `speed`, around walls when the map has them. Returns the
 * straight-line distance to the goal before moving (0 if already there), like
 * moveToward.
 */
export function travel(
  state: SimState,
  o: Pos,
  r: number,
  tx: number,
  ty: number,
  speed: number,
): number {
  const nav = state.map.nav;
  if (!nav) return moveToward(o, tx, ty, speed, DT);
  const d = Math.hypot(tx - o.x, ty - o.y);
  if (d < 0.001) return 0;
  const w = waypoint(nav, o, r, tx, ty);
  moveToward(o, w.x, w.y, speed, DT);
  return d;
}

/** Heading toward (tx, ty) for a unit at `o`, around walls (for facing). */
export function headingTo(state: SimState, o: Pos, r: number, tx: number, ty: number): number {
  const nav = state.map.nav;
  if (!nav) return Math.atan2(ty - o.y, tx - o.x);
  const w = waypoint(nav, o, r, tx, ty);
  return Math.atan2(w.y - o.y, w.x - o.x);
}

/** Room a unit of radius r has at (x, y) on a map with walls (Infinity without). */
export function roomAt(state: SimState, x: number, y: number): number {
  const nav = state.map.nav;
  return nav ? clearance(nav, x, y) : Infinity;
}
