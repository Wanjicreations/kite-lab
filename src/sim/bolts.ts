// Line skillshots: spitter bolts, and the casters' bolts and waves in skillshot-dodge
// mode. They fly in a straight line, hit the player, stop at pillars and walls, and
// fade out when their life runs out.

import { DODGE, DT, PLAYER, SPITTER, secondsToTicks } from '../config';
import { emit } from './emit';
import type { Bolt, Enemy, SimState } from './state';

const SPIT_LIFE_TICKS = secondsToTicks(SPITTER.boltLife);

/** Adds a bolt at (x, y) flying along the unit vector (dx, dy). */
export function spawnBolt(
  state: SimState,
  x: number,
  y: number,
  dx: number,
  dy: number,
  speed: number,
  r: number,
  damage: number,
  lifeTicks: number,
): void {
  const b: Bolt = state.boltPool.pop() ?? {
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    r: 0,
    damage: 0,
    lifeTicks: 0,
    done: false,
  };
  b.x = b.prevX = x;
  b.y = b.prevY = y;
  b.vx = dx * speed;
  b.vy = dy * speed;
  b.r = r;
  b.damage = damage;
  b.lifeTicks = lifeTicks;
  b.done = false;
  state.bolts.push(b);
}

/** Fires a spitter bolt from the enemy's edge along its aim. */
export function fireBolt(state: SimState, e: Enemy): void {
  spawnBolt(
    state,
    e.x + e.aimX * e.radius,
    e.y + e.aimY * e.radius,
    e.aimX,
    e.aimY,
    SPITTER.boltSpeed * state.difficulty.speed,
    SPITTER.boltRadius,
    SPITTER.boltDamage,
    SPIT_LIFE_TICKS,
  );
}

function blocked(state: SimState, b: Bolt): boolean {
  for (const pl of state.map.pillars) {
    if (Math.hypot(b.x - pl.x, b.y - pl.y) < pl.r + b.r) return true;
  }
  const bd = state.map.bounds;
  return b.x < bd.x || b.y < bd.y || b.x > bd.x + bd.w || b.y > bd.y + bd.h;
}

/** A skillshot or blast missed: counts as dodged (and scores in skillshot-dodge mode). */
export function dodged(state: SimState): void {
  state.stats.dodgeChances++;
  if (state.mode === 'dodge') state.score += DODGE.dodgeScore;
}

/** The player was hit by a skillshot or blast. */
export function hitByShot(state: SimState, damage: number): void {
  const p = state.player;
  const st = state.stats;
  st.dodgeChances++;
  st.dodgeFails++;
  p.hp -= damage;
  st.damageTaken += damage;
  p.hurt = PLAYER.hurtFlash;
  emit(state, 'damage', p.x, p.y, damage);
}

export function updateBolts(state: SimState): void {
  const p = state.player;
  for (const b of state.bolts) {
    if (b.done) continue;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    if (Math.hypot(b.x - p.x, b.y - p.y) <= PLAYER.radius + b.r) {
      b.done = true;
      hitByShot(state, b.damage);
    } else if (blocked(state, b)) {
      b.done = true;
      dodged(state);
      emit(state, 'boltBlocked', b.x, b.y);
    } else if (--b.lifeTicks <= 0) {
      b.done = true;
      dodged(state);
    }
  }
}
