import { RUN, RUN_TICKS, TICK_HZ } from '../config';
import { applyCommand, type Command } from './commands';
import { emit } from './emit';
import { updateEnemies, updateSpawner } from './enemies';
import { compactInPlace } from './math';
import { updatePlayer } from './player';
import { updateProjectiles } from './projectiles';
import type { Enemy, Projectile, SimState } from './state';

const enemyGone = (e: Enemy): boolean => e.dead;
const projectileGone = (p: Projectile): boolean => p.done;

function savePrevious(state: SimState): void {
  const p = state.player;
  p.prevX = p.x;
  p.prevY = p.y;
  for (const e of state.enemies) {
    e.prevX = e.x;
    e.prevY = e.y;
  }
  for (const pr of state.projectiles) {
    pr.prevX = pr.x;
    pr.prevY = pr.y;
  }
}

/**
 * Advances the simulation by exactly one fixed tick (1 / TICK_HZ seconds).
 * Commands queued since the previous tick are applied first, in order.
 * Does nothing once the run has ended.
 */
export function stepSim(state: SimState, commands: readonly Command[] = []): void {
  if (state.status !== 'running') return;

  savePrevious(state);
  for (const cmd of commands) applyCommand(state, cmd);

  state.tick++;
  state.time = state.tick / TICK_HZ;

  updatePlayer(state);
  updateSpawner(state);
  updateEnemies(state);
  updateProjectiles(state);

  compactInPlace(state.projectiles, projectileGone);
  compactInPlace(state.enemies, enemyGone);

  const p = state.player;
  if (p.hp <= 0) {
    p.hp = 0;
    state.status = 'lost';
    emit(state, 'runEnd', p.x, p.y, 0);
  } else if (state.tick >= RUN_TICKS) {
    state.status = 'won';
    state.survivalBonus = RUN.survivalBonusBase + Math.round(p.hp * RUN.survivalBonusPerHp);
    state.score += state.survivalBonus;
    emit(state, 'runEnd', p.x, p.y, 1);
  }
}
