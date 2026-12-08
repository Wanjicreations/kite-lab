// Skillshot-dodge mode: casters on the arena edge wind up (showing their lane) and
// fire line skillshots; ground blasts mark a circle and land after a delay. Casters
// aim where your current movement will take you, more so on harder difficulties.

import { DODGE, DT, PLAYER, TICK_HZ, secondsToTicks } from '../config';
import { nextFloat, nextInt } from '../core/rng';
import { dodged, hitByShot, spawnBolt } from './bolts';
import { clampXToBounds, clampYToBounds } from './collision';
import { emit } from './emit';
import type { Blast, Caster, SimState } from './state';

const BOLT_WINDUP = secondsToTicks(DODGE.bolt.windup);
const WAVE_WINDUP = secondsToTicks(DODGE.wave.windup);
const BLAST_DELAY = secondsToTicks(DODGE.blast.delay);
const LIFE_TICKS = secondsToTicks(DODGE.boltLife);

/** Where the player will be in `seconds`, scaled by the difficulty's lead. */
function leadX(state: SimState, seconds: number): number {
  const p = state.player;
  return p.x + (p.x - p.prevX) * TICK_HZ * seconds * DODGE.lead[state.difficultyKey];
}

function leadY(state: SimState, seconds: number): number {
  const p = state.player;
  return p.y + (p.y - p.prevY) * TICK_HZ * seconds * DODGE.lead[state.difficultyKey];
}

function startCast(state: SimState, c: Caster, wave: boolean): void {
  const spec = wave ? DODGE.wave : DODGE.bolt;
  const windup = wave ? WAVE_WINDUP : BOLT_WINDUP;
  const p = state.player;
  const speed = spec.speed * state.difficulty.speed;
  const travel = windup / TICK_HZ + Math.hypot(p.x - c.x, p.y - c.y) / speed;
  const dx = leadX(state, travel) - c.x;
  const dy = leadY(state, travel) - c.y;
  const d = Math.hypot(dx, dy);
  c.aimX = d > 0.001 ? dx / d : 0;
  c.aimY = d > 0.001 ? dy / d : 1;
  c.skill = wave ? 'wave' : 'bolt';
  c.windupTicks = c.windupTotal = windup;
}

function dropBlast(state: SimState): void {
  const seconds = BLAST_DELAY / TICK_HZ;
  const x = clampXToBounds(leadX(state, seconds), state.map);
  const y = clampYToBounds(leadY(state, seconds), state.map);
  const b: Blast = state.blastPool.pop() ?? {
    x,
    y,
    r: 0,
    delayTicks: 0,
    totalTicks: 0,
    done: false,
  };
  b.x = x;
  b.y = y;
  b.r = DODGE.blast.radius;
  b.delayTicks = b.totalTicks = BLAST_DELAY;
  b.done = false;
  state.blasts.push(b);
  emit(state, 'blastWarn', x, y);
}

/** A random idle caster, or null if all are busy. */
function idleCaster(state: SimState): Caster | null {
  const list = state.casters;
  const start = nextInt(state.rng, list.length);
  for (let i = 0; i < list.length; i++) {
    const c = list[(start + i) % list.length];
    if (c.windupTicks === 0) return c;
  }
  return null;
}

export function updateDodge(state: SimState): void {
  state.modeTimer -= DT;
  if (state.modeTimer <= 0) {
    const r = nextFloat(state.rng);
    const t = state.time;
    if (t > DODGE.blastAfter && r < DODGE.blastRollBelow) {
      dropBlast(state);
    } else {
      const c = idleCaster(state);
      if (c) startCast(state, c, t > DODGE.waveAfter && r > DODGE.waveRollAbove);
    }
    const interval = Math.max(DODGE.minInterval, DODGE.startInterval - t * DODGE.rampPerSecond);
    state.modeTimer = interval / state.difficulty.rate;
  }

  for (const c of state.casters) {
    if (c.windupTicks > 0 && --c.windupTicks === 0) {
      const spec = c.skill === 'wave' ? DODGE.wave : DODGE.bolt;
      spawnBolt(
        state,
        c.x,
        c.y,
        c.aimX,
        c.aimY,
        spec.speed * state.difficulty.speed,
        spec.radius,
        spec.damage,
        LIFE_TICKS,
      );
      emit(state, 'enemyShot', c.x, c.y);
    }
  }

  const p = state.player;
  for (const b of state.blasts) {
    if (b.done || --b.delayTicks > 0) continue;
    b.done = true;
    const hit = Math.hypot(p.x - b.x, p.y - b.y) <= b.r + PLAYER.radius * 0.5;
    if (hit) hitByShot(state, DODGE.blast.damage);
    else dodged(state);
    emit(state, 'blastLanded', b.x, b.y, hit ? 1 : 0);
  }
}
