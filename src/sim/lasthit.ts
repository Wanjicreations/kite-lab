// Last-hitting mode: every LASTHIT.waveInterval seconds a wave of melee and ranged
// minions walks in from the right and holds a line. An unseen allied wave chips at
// them; your shot has to land the killing blow to earn the gold.

import { DT, LASTHIT, secondsToTicks, type EnemyKind } from '../config';
import { nextFloat, nextInt } from '../core/rng';
import { placeInOpen, resolveCircle } from './collision';
import { emit } from './emit';
import { addEnemy, separate } from './enemies';
import { travel } from './path';
import type { Enemy, SimState } from './state';

const ENGAGE_TICKS = secondsToTicks(LASTHIT.engageDelay);

/** Scratch point for moving a minion's spot out of walls. */
const home = { x: 0, y: 0 };

function spawnWave(state: SimState): void {
  const b = state.map.bounds;
  const start = state.map.playerStart;
  const entryX = b.x + b.w - 20;
  const lines: [EnemyKind, number, number][] = [
    ['melee', LASTHIT.meleePerWave, LASTHIT.frontOffset],
    ['ranged', LASTHIT.rangedPerWave, LASTHIT.backOffset],
  ];
  for (const [kind, count, offset] of lines) {
    for (let i = 0; i < count; i++) {
      const homeY = start.y + (i - (count - 1) / 2) * LASTHIT.spacing;
      const e = addEnemy(state, kind, entryX + (offset - LASTHIT.frontOffset), homeY);
      home.x = start.x + offset;
      home.y = homeY;
      placeInOpen(home, e.radius + 4, state.map);
      e.homeX = home.x;
      e.homeY = home.y;
    }
  }
}

function allyHitGap(state: SimState): number {
  const k = nextFloat(state.rng);
  const seconds = LASTHIT.ambientGapMin + (LASTHIT.ambientGapMax - LASTHIT.ambientGapMin) * k;
  return Math.max(1, secondsToTicks(seconds / state.difficulty.rate));
}

/** You were already committed to this minion: winding up on it or with a shot on the way. */
function shotOnTheWay(state: SimState, e: Enemy): boolean {
  if (state.player.target === e && state.player.windupTicks > 0) return true;
  for (const pr of state.projectiles) if (!pr.done && pr.target === e) return true;
  return false;
}

export function updateLastHit(state: SimState): void {
  state.modeTimer -= DT;
  if (state.modeTimer <= 0) {
    spawnWave(state);
    state.modeTimer = LASTHIT.waveInterval;
  }

  const enemies = state.enemies;
  for (const e of enemies) {
    if (e.dead) continue;
    e.age += DT;
    if (e.flash > 0) e.flash -= DT;

    if (e.mode === 'move') {
      if (travel(state, e, e.radius, e.homeX, e.homeY, e.speed) <= e.speed * DT) {
        e.mode = 'hold';
        e.abilityTicks = ENGAGE_TICKS;
      }
    } else if (--e.abilityTicks <= 0) {
      e.abilityTicks = allyHitGap(state);
      e.hp -= LASTHIT.ambientMin + nextInt(state.rng, LASTHIT.ambientMax - LASTHIT.ambientMin + 1);
      if (e.hp <= 0) {
        const late = shotOnTheWay(state, e);
        e.dead = true;
        state.stats.missed++;
        if (late) state.stats.lateShots++;
        emit(state, 'minionLost', e.x, e.y, late ? 1 : 0);
        continue;
      }
    }
    separate(e, enemies);
    resolveCircle(e, e.radius, state.map);
  }
}
