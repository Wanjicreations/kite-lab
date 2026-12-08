import type { EnemyKind } from '../src/config';
import {
  addEnemy,
  createState,
  stepSim,
  type Command,
  type Enemy,
  type SimEvent,
  type SimState,
} from '../src/sim';

/** A state with the spawner switched off, so tests place enemies by hand. */
export function quietState(seed = 1, attackSpeed?: number): SimState {
  const s = createState({ seed, difficulty: 'normal', attackSpeed });
  s.spawnTimer = Infinity;
  return s;
}

/** A stationary enemy (speed 0) with lots of HP, so it neither chases nor dies. */
export function dummy(s: SimState, x: number, y: number, kind: EnemyKind = 'grunt'): Enemy {
  const e = addEnemy(s, kind, x, y);
  e.speed = 0;
  e.hp = e.maxHp = 999;
  return e;
}

export function runTicks(s: SimState, n: number): void {
  for (let i = 0; i < n; i++) stepSim(s);
}

/** Runs ticks 1..lastTick, applying script[tick] at the start of that tick. */
export function runScript(s: SimState, lastTick: number, script: Record<number, Command[]>): void {
  while (s.tick < lastTick) stepSim(s, script[s.tick + 1] ?? []);
}

export const attack = (e: Enemy): Command => ({
  type: 'attackTarget',
  targetId: e.id,
  x: e.x,
  y: e.y,
  time: 0,
});

export const move = (x: number, y: number): Command => ({
  type: 'move',
  x,
  y,
  hold: false,
  nearMiss: false,
  time: 0,
});

export const attackMove = (x: number, y: number): Command => ({
  type: 'attackMove',
  x,
  y,
  time: 0,
});

/** Copy of the live events (the sim reuses event objects, so only for tests). */
export const events = (s: SimState): SimEvent[] => s.events.slice(0, s.eventCount);

export const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);
