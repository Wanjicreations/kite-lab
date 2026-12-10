// Run log for the results screen's click map: where you clicked, where you cancelled
// autos or got hit, and the path you walked. Built from sim events, so the sim itself
// doesn't change. Pure data (no DOM), so it's unit-tested.

import { TICK_HZ } from './config';
import type { SimEvent } from './sim';

export type MarkKind = 'target' | 'move' | 'nearMiss' | 'cancel' | 'hit';

export interface Mark {
  kind: MarkKind;
  x: number;
  y: number;
  tick: number;
  /** Damage for 'hit', otherwise 0. */
  value: number;
}

export interface RunLog {
  marks: Mark[];
  /** Player path, flat: tick, x, y, tick, x, y, ... */
  path: number[];
}

/** Ticks between path samples (0.1 s). */
export const PATH_STEP = TICK_HZ / 10;

export function createRunLog(): RunLog {
  return { marks: [], path: [] };
}

function kindOf(ev: SimEvent): MarkKind | null {
  switch (ev.type) {
    case 'targetClick':
      return 'target';
    case 'moveOrder':
      // Near-miss clicks are also moves; they're logged once, as near-misses.
      return ev.value === 1 ? null : 'move';
    case 'nearMiss':
      return 'nearMiss';
    case 'cancel':
      return 'cancel';
    case 'damage':
      return 'hit';
    default:
      return null;
  }
}

/** Adds this frame's events to the log. */
export function recordEvents(log: RunLog, events: readonly SimEvent[], count: number): void {
  for (let i = 0; i < count; i++) {
    const ev = events[i];
    const kind = kindOf(ev);
    if (kind) {
      log.marks.push({
        kind,
        x: ev.x,
        y: ev.y,
        tick: ev.tick,
        value: kind === 'hit' ? ev.value : 0,
      });
    }
  }
}

/** Records the player's position if at least PATH_STEP ticks passed since the last sample. */
export function recordPath(log: RunLog, tick: number, x: number, y: number): void {
  const p = log.path;
  const last = p.length >= 3 ? p[p.length - 3] : -Infinity;
  if (tick - last >= PATH_STEP) p.push(tick, x, y);
}

/** The player's position at `tick`, interpolated between samples; null if nothing was recorded. */
export function positionAt(log: RunLog, tick: number): { x: number; y: number } | null {
  const p = log.path;
  const n = p.length / 3;
  if (n === 0) return null;
  if (tick <= p[0]) return { x: p[1], y: p[2] };
  for (let i = 1; i < n; i++) {
    const t1 = p[i * 3];
    if (tick <= t1) {
      const t0 = p[i * 3 - 3];
      const k = t1 > t0 ? (tick - t0) / (t1 - t0) : 1;
      return {
        x: p[i * 3 - 2] + (p[i * 3 + 1] - p[i * 3 - 2]) * k,
        y: p[i * 3 - 1] + (p[i * 3 + 2] - p[i * 3 - 1]) * k,
      };
    }
  }
  return { x: p[n * 3 - 2], y: p[n * 3 - 1] };
}

export function countMarks(log: RunLog): Record<MarkKind, number> {
  const c: Record<MarkKind, number> = { target: 0, move: 0, nearMiss: 0, cancel: 0, hit: 0 };
  for (const m of log.marks) c[m.kind]++;
  return c;
}
