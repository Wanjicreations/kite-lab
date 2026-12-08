// Spitter bolts: fly in a straight line from where they were fired. They hit the
// player, stop at pillars and walls, and fade out after SPITTER.boltLife seconds.

import { DT, PLAYER, SPITTER, secondsToTicks } from '../config';
import { emit } from './emit';
import type { Bolt, Enemy, SimState } from './state';

const BOLT_LIFE_TICKS = secondsToTicks(SPITTER.boltLife);

/** Fires a bolt from the enemy's edge along its aim. */
export function fireBolt(state: SimState, e: Enemy): void {
  const speed = SPITTER.boltSpeed * state.difficulty.speed;
  const x = e.x + e.aimX * e.radius;
  const y = e.y + e.aimY * e.radius;
  const b: Bolt = state.boltPool.pop() ?? {
    x,
    y,
    prevX: x,
    prevY: y,
    vx: 0,
    vy: 0,
    lifeTicks: 0,
    done: false,
  };
  b.x = b.prevX = x;
  b.y = b.prevY = y;
  b.vx = e.aimX * speed;
  b.vy = e.aimY * speed;
  b.lifeTicks = BOLT_LIFE_TICKS;
  b.done = false;
  state.bolts.push(b);
}

function blocked(state: SimState, b: Bolt): boolean {
  const r = SPITTER.boltRadius;
  for (const pl of state.map.pillars) {
    if (Math.hypot(b.x - pl.x, b.y - pl.y) < pl.r + r) return true;
  }
  const bd = state.map.bounds;
  return b.x < bd.x || b.y < bd.y || b.x > bd.x + bd.w || b.y > bd.y + bd.h;
}

export function updateBolts(state: SimState): void {
  const p = state.player;
  const st = state.stats;
  for (const b of state.bolts) {
    if (b.done) continue;
    b.x += b.vx * DT;
    b.y += b.vy * DT;
    if (Math.hypot(b.x - p.x, b.y - p.y) <= PLAYER.radius + SPITTER.boltRadius) {
      b.done = true;
      st.dodgeChances++;
      st.dodgeFails++;
      p.hp -= SPITTER.boltDamage;
      st.damageTaken += SPITTER.boltDamage;
      p.hurt = PLAYER.hurtFlash;
      emit(state, 'damage', p.x, p.y - 26, SPITTER.boltDamage);
    } else if (blocked(state, b)) {
      b.done = true;
      st.dodgeChances++;
      emit(state, 'boltBlocked', b.x, b.y);
    } else if (--b.lifeTicks <= 0) {
      b.done = true;
      st.dodgeChances++;
    }
  }
}
