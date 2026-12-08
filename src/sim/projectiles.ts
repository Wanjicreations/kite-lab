import { DT, ENEMY, PLAYER } from '../config';
import { emit } from './emit';
import { moveToward } from './math';
import type { Enemy, SimState } from './state';

export function fireProjectile(state: SimState, target: Enemy): void {
  const p = state.player;
  const pr = state.projectilePool.pop();
  if (pr === undefined) {
    state.projectiles.push({ x: p.x, y: p.y, prevX: p.x, prevY: p.y, target, done: false });
    return;
  }
  pr.x = pr.prevX = p.x;
  pr.y = pr.prevY = p.y;
  pr.target = target;
  pr.done = false;
  state.projectiles.push(pr);
}

/** Homing projectiles: always hit unless the target dies first. */
export function updateProjectiles(state: SimState): void {
  const st = state.stats;
  for (const pr of state.projectiles) {
    if (pr.done) continue;
    const t = pr.target;
    if (t.dead) {
      pr.done = true;
      continue;
    }
    const d = moveToward(pr, t.x, t.y, PLAYER.projectileSpeed, DT);
    if (d <= PLAYER.projectileSpeed * DT + t.radius * 0.5) {
      pr.done = true;
      st.hits++;
      t.hp -= PLAYER.damagePerHit;
      t.flash = ENEMY.hitFlash;
      emit(state, 'hit', t.x, t.y);
      if (t.hp <= 0) {
        t.dead = true;
        st.kills++;
        state.score += t.score;
        emit(state, 'kill', t.x, t.y, t.score);
      }
    }
  }
}
