import { ATTACK_INTERVAL_TICKS, DT, PLAYER, WINDUP_TICKS } from '../config';
import { clampXToBounds, clampYToBounds, resolveCircle } from './collision';
import { emit } from './emit';
import { inAttackRange } from './enemies';
import { moveToward } from './math';
import { fireProjectile } from './projectiles';
import type { Enemy, SimState } from './state';

/** Moving or re-targeting during the wind-up cancels the auto and resets the attack timer. */
export function cancelWindup(state: SimState): void {
  const p = state.player;
  if (p.windupTicks > 0) {
    p.windupTicks = 0;
    p.cooldownTicks = 0;
    state.stats.cancels++;
    emit(state, 'cancel', p.x, p.y - 30);
  }
}

export function issueMove(state: SimState, x: number, y: number, attackMove: boolean): void {
  const p = state.player;
  cancelWindup(state);
  p.hasDest = true;
  p.destX = clampXToBounds(x, state.map);
  p.destY = clampYToBounds(y, state.map);
  p.target = null;
  p.attackMove = attackMove;
}

/** Re-issuing an attack on the current target keeps the wind-up; a new target cancels it. */
export function issueAttack(state: SimState, e: Enemy): void {
  const p = state.player;
  if (p.target !== e) cancelWindup(state);
  p.target = e;
  p.hasDest = false;
  p.attackMove = false;
}

/** Nearest in-range enemy to the player (attack-move auto-acquire), or null. */
function nearestInRange(state: SimState): Enemy | null {
  const p = state.player;
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d <= PLAYER.range + e.radius && d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

/** One tick of player logic. Order matches the prototype's update(). */
export function updatePlayer(state: SimState): void {
  const p = state.player;
  const st = state.stats;

  if (p.cooldownTicks > 0) p.cooldownTicks--;
  if (p.hurt > 0) p.hurt -= DT;
  if (p.target && p.target.dead) p.target = null;
  if (state.holdMove && !p.target) {
    p.hasDest = true;
    p.destX = clampXToBounds(state.cursorX, state.map);
    p.destY = clampYToBounds(state.cursorY, state.map);
  }

  if (p.attackMove && !p.target) {
    const e = nearestInRange(state);
    if (e) {
      p.target = e;
      p.hasDest = false;
      p.attackMove = false;
    }
  }

  let moving = false;
  if (p.windupTicks > 0) {
    if (p.target) p.facing = Math.atan2(p.target.y - p.y, p.target.x - p.x);
    p.windupTicks--;
    if (p.windupTicks === 0 && p.target) {
      fireProjectile(state, p.target);
      st.shots++;
      emit(state, 'fire', p.x, p.y);
    }
  } else if (p.target) {
    const t = p.target;
    if (inAttackRange(p, t)) {
      if (p.cooldownTicks <= 0) {
        // The attack timer starts with the wind-up.
        p.windupTicks = WINDUP_TICKS;
        p.cooldownTicks = ATTACK_INTERVAL_TICKS;
        p.facing = Math.atan2(t.y - p.y, t.x - p.x);
      }
    } else {
      p.facing = Math.atan2(t.y - p.y, t.x - p.x);
      moveToward(p, t.x, t.y, PLAYER.speed, DT);
      moving = true;
    }
  } else if (p.hasDest) {
    const d = Math.hypot(p.destX - p.x, p.destY - p.y);
    if (d > PLAYER.arriveDistance) {
      p.facing = Math.atan2(p.destY - p.y, p.destX - p.x);
      moveToward(p, p.destX, p.destY, PLAYER.speed, DT);
      moving = true;
    } else if (!state.holdMove) {
      p.hasDest = false;
      p.attackMove = false;
    }
  }
  resolveCircle(p, PLAYER.radius, state.map);

  // Kite-efficiency bookkeeping: time between autos (after the shot, before the
  // next wind-up may start) and how much of it was spent moving.
  if (p.cooldownTicks > 0 && p.windupTicks <= 0 && st.shots > 0) {
    st.betweenAutoTicks++;
    if (moving) st.betweenAutoMovingTicks++;
  }
}
