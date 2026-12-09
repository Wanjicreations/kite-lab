import { RUN, RUN_TICKS, TICK_HZ } from '../config';
import { applyCommand, type Command } from './commands';
import { updateBolts } from './bolts';
import { updateDodge } from './dodge';
import { updateLastHit } from './lasthit';
import { updateFocus } from './focus';
import { updateSkirmish } from './skirmish';
import { MODES } from '../modes';
import { emit } from './emit';
import { updateEnemies, updateSpawner } from './enemies';
import { recycleInPlace } from './math';
import { updatePlayer } from './player';
import { updateProjectiles } from './projectiles';
import type { Blast, Bolt, Enemy, Projectile, SimState } from './state';

const enemyGone = (e: Enemy): boolean => e.dead;
const boltGone = (b: Bolt): boolean => b.done;
const blastGone = (b: Blast): boolean => b.done;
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
  for (const b of state.bolts) {
    b.prevX = b.x;
    b.prevY = b.y;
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
  if (state.mode === 'dodge') {
    updateDodge(state);
  } else if (state.mode === 'lasthit') {
    updateLastHit(state);
  } else if (state.mode === 'target') {
    updateFocus(state);
  } else if (state.mode === 'kite') {
    updateSkirmish(state);
  } else {
    updateSpawner(state);
    updateEnemies(state);
  }
  updateProjectiles(state);
  updateBolts(state);

  // Dead enemies go back to the pool and may be reused by next tick's spawner, so
  // drop every reference to them now. (Next tick would do exactly this anyway:
  // a projectile whose target died is discarded, and so is the player's target.)
  const p = state.player;
  for (const pr of state.projectiles) if (pr.target.dead) pr.done = true;
  if (p.target && p.target.dead) p.target = null;
  recycleInPlace(state.projectiles, state.projectilePool, projectileGone);
  recycleInPlace(state.enemies, state.enemyPool, enemyGone);
  recycleInPlace(state.bolts, state.boltPool, boltGone);
  recycleInPlace(state.blasts, state.blastPool, blastGone);

  if (p.hp <= 0) {
    p.hp = 0;
    state.status = 'lost';
    emit(state, 'runEnd', p.x, p.y, 0);
  } else if (state.tick >= RUN_TICKS) {
    state.status = 'won';
    if (MODES[state.mode].hasHp) {
      state.survivalBonus = RUN.survivalBonusBase + Math.round(p.hp * RUN.survivalBonusPerHp);
      state.score += state.survivalBonus;
    }
    emit(state, 'runEnd', p.x, p.y, 1);
  }
}
