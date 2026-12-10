// First-person aim mode: pure state and rules (no DOM), so it is unit-tested.
// The player stands still and turns with the mouse; three targets sit on a grid on
// the far wall. Hitting one replaces it with a new one in a free slot.

import type { DifficultyKey } from '../config';
import { createRng, nextInt, type Rng } from '../core/rng';
import { AIM } from './config';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface AimTarget extends Vec3 {
  /** Grid slot (row * cols + col). */
  slot: number;
  /** Run time (s) when it appeared. */
  bornAt: number;
}

export type AimEvent =
  | { type: 'shot'; time: number }
  | { type: 'hit'; time: number; x: number; y: number; z: number; radius: number }
  | { type: 'miss'; time: number; x: number; y: number; z: number };

export interface AimState {
  readonly difficulty: DifficultyKey;
  readonly radius: number;
  readonly rng: Rng;
  status: 'running' | 'done';
  /** Seconds of play so far. */
  time: number;
  /** Radians. 0 looks down -z; positive turns right. */
  yaw: number;
  /** Radians. Positive looks up. */
  pitch: number;
  targets: AimTarget[];
  score: number;
  shots: number;
  hits: number;
  streak: number;
  bestStreak: number;
  /** Run time of the last hit (or 0), for the time between hits. */
  lastHitAt: number;
  /** Sum of the gaps between hits (the first measured from the start). */
  hitGapTotal: number;
  /** Things that happened since the last `takeAimEvents`, for sound and effects. */
  events: AimEvent[];
}

export interface AimOptions {
  seed: number;
  difficulty: DifficultyKey;
}

const DEG = Math.PI / 180;
const SLOTS = AIM.grid.cols * AIM.grid.rows;
/** Height of the grid's centre: a little above eye level so the lowest row clears the floor. */
const GRID_CENTER_Y = AIM.eyeHeight + 1;

/** World position of a grid slot. */
export function slotPosition(slot: number): Vec3 {
  const { cols, rows, spacingX, spacingY } = AIM.grid;
  const col = slot % cols;
  const row = Math.floor(slot / cols);
  return {
    x: (col - (cols - 1) / 2) * spacingX,
    y: GRID_CENTER_Y + ((rows - 1) / 2 - row) * spacingY,
    z: -AIM.targetDistance,
  };
}

/** Eye position. */
export const EYE: Readonly<Vec3> = { x: 0, y: AIM.eyeHeight, z: 0 };

/** Unit view direction for a yaw and pitch. */
export function viewDir(yaw: number, pitch: number): Vec3 {
  const cp = Math.cos(pitch);
  return { x: Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
}

/**
 * Distance along a ray (unit `dir`) to where it first meets a sphere, or null if it
 * misses. Only hits in front of the origin count.
 */
export function raySphere(origin: Vec3, dir: Vec3, c: Vec3, r: number): number | null {
  const ox = c.x - origin.x;
  const oy = c.y - origin.y;
  const oz = c.z - origin.z;
  const along = ox * dir.x + oy * dir.y + oz * dir.z;
  if (along <= 0) return null;
  const d2 = ox * ox + oy * oy + oz * oz - along * along;
  if (d2 > r * r) return null;
  return along - Math.sqrt(r * r - d2);
}

/** Where a ray from inside the room meets a wall, floor or ceiling. */
export function rayRoom(origin: Vec3, dir: Vec3): Vec3 {
  const { halfWidth, height, depth, back } = AIM.room;
  let t = Infinity;
  if (dir.x > 0) t = Math.min(t, (halfWidth - origin.x) / dir.x);
  if (dir.x < 0) t = Math.min(t, (-halfWidth - origin.x) / dir.x);
  if (dir.y > 0) t = Math.min(t, (height - origin.y) / dir.y);
  if (dir.y < 0) t = Math.min(t, (0 - origin.y) / dir.y);
  if (dir.z > 0) t = Math.min(t, (back - origin.z) / dir.z);
  if (dir.z < 0) t = Math.min(t, (-depth - origin.z) / dir.z);
  return { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t };
}

function freeSlot(s: AimState, avoid: number): number {
  const taken = new Set(s.targets.map((t) => t.slot));
  taken.add(avoid);
  const free: number[] = [];
  for (let i = 0; i < SLOTS; i++) if (!taken.has(i)) free.push(i);
  return free[nextInt(s.rng, free.length)];
}

function spawn(s: AimState, avoid: number): AimTarget {
  const slot = freeSlot(s, avoid);
  return { ...slotPosition(slot), slot, bornAt: s.time };
}

export function createAimState(opts: AimOptions): AimState {
  const s: AimState = {
    difficulty: opts.difficulty,
    radius: AIM.radius[opts.difficulty],
    rng: createRng(opts.seed),
    status: 'running',
    time: 0,
    yaw: 0,
    pitch: 0,
    targets: [],
    score: 0,
    shots: 0,
    hits: 0,
    streak: 0,
    bestStreak: 0,
    lastHitAt: 0,
    hitGapTotal: 0,
    events: [],
  };
  for (let i = 0; i < AIM.targets; i++) s.targets.push(spawn(s, -1));
  // The first three are there from the start, at full size.
  for (const t of s.targets) t.bornAt = -AIM.spawnGrow;
  return s;
}

/** Advances the run clock. */
export function aimTick(s: AimState, dt: number): void {
  if (s.status !== 'running') return;
  s.time += dt;
  if (s.time >= AIM.duration) {
    s.time = AIM.duration;
    s.status = 'done';
  }
}

/**
 * Turns the view by a mouse movement in counts. `multiplier` (from turnMultiplier)
 * scales the AIM.yawPerCount degrees per count; moving the mouse down (positive dy)
 * looks down.
 */
export function aimLook(s: AimState, dx: number, dy: number, multiplier: number): void {
  const k = AIM.yawPerCount * multiplier * DEG;
  s.yaw += dx * k;
  // Keep yaw in (-PI, PI] so it never grows without bound.
  if (s.yaw > Math.PI) s.yaw -= 2 * Math.PI;
  else if (s.yaw <= -Math.PI) s.yaw += 2 * Math.PI;
  const max = AIM.maxPitch * DEG;
  s.pitch = Math.max(-max, Math.min(max, s.pitch - dy * k));
}

/** Fires along the current view. Returns whether it hit a target. */
export function aimShoot(s: AimState): boolean {
  if (s.status !== 'running') return false;
  const dir = viewDir(s.yaw, s.pitch);
  s.shots++;
  s.events.push({ type: 'shot', time: s.time });

  let best = -1;
  let bestT = Infinity;
  for (let i = 0; i < s.targets.length; i++) {
    const t = raySphere(EYE, dir, s.targets[i], s.radius);
    if (t !== null && t < bestT) {
      bestT = t;
      best = i;
    }
  }

  if (best < 0) {
    s.score = Math.max(0, s.score - AIM.missPenalty);
    s.streak = 0;
    const p = rayRoom(EYE, dir);
    s.events.push({ type: 'miss', time: s.time, x: p.x, y: p.y, z: p.z });
    return false;
  }

  const hit = s.targets[best];
  s.hits++;
  s.score += AIM.hitPoints;
  s.streak++;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  s.hitGapTotal += s.time - s.lastHitAt;
  s.lastHitAt = s.time;
  s.events.push({ type: 'hit', time: s.time, x: hit.x, y: hit.y, z: hit.z, radius: s.radius });
  s.targets.splice(best, 1);
  s.targets.push(spawn(s, hit.slot));
  return true;
}

/** Returns the events since the last call and starts a fresh list. */
export function takeAimEvents(s: AimState): AimEvent[] {
  const out = s.events;
  s.events = [];
  return out;
}

export interface AimSummary {
  score: number;
  hits: number;
  shots: number;
  misses: number;
  /** Percent of shots that hit (0 with no shots). */
  accuracy: number;
  /** Targets hit per second of play. */
  perSecond: number;
  /** Mean milliseconds between hits (0 with no hits). */
  msPerHit: number;
  bestStreak: number;
  /** Seconds played. */
  time: number;
}

export function aimSummary(s: AimState): AimSummary {
  const time = s.time;
  return {
    score: s.score,
    hits: s.hits,
    shots: s.shots,
    misses: s.shots - s.hits,
    accuracy: s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0,
    perSecond: time > 0 ? Math.round((s.hits / time) * 100) / 100 : 0,
    msPerHit: s.hits > 0 ? Math.round((s.hitGapTotal / s.hits) * 1000) : 0,
    bestStreak: s.bestStreak,
    time,
  };
}
