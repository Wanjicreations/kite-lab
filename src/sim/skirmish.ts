// Kiting (skirmish) mode: a few tough melee fighters at a time, in waves from the far
// side. They never hurt on touch. A fighter that reaches you stops and winds up a swing
// (a cone in front of it, aim locked), so you can step out of it and punish the miss.
// Divers (dashers) lunge in first, then fight the same way; a spitter pokes from range.

import {
  CONTACT_COOLDOWN_TICKS,
  DT,
  ENEMY_TYPES,
  PLAYER,
  SKIRMISH,
  secondsToTicks,
  type EnemyKind,
} from '../config';
import { nextFloat, nextInt } from '../core/rng';
import { resolveCircle } from './collision';
import { emit } from './emit';
import {
  addEnemy,
  aimAtPlayer,
  aliveCount,
  aliveOfKind,
  chase,
  separate,
  updateDasher,
  updateSpitter,
} from './enemies';
import type { Enemy, SimState } from './state';

const SW = SKIRMISH.swing;
const SWING_COS = Math.cos((SW.halfAngle * Math.PI) / 180);
const SWING_RECOVER_TICKS = secondsToTicks(SW.recover);

/** The first waves are fixed, so every run teaches the same things in the same order. */
const OPENING: readonly (readonly EnemyKind[])[] = [
  ['brawler'],
  ['brawler', 'brawler'],
  ['dasher', 'brawler'],
  ['brawler', 'brawler', 'spitter'],
];

/** Ticks a fighter stands winding up its swing on this run's difficulty. */
export function swingWindupTicks(state: SimState): number {
  return secondsToTicks(SW.windup[state.difficultyKey]);
}

/** True if a swing from `e` (aimed along its aim) would hit the player where they stand now. */
export function swingHits(state: SimState, e: Enemy): boolean {
  const p = state.player;
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy);
  if (d > e.radius + PLAYER.radius + SW.reach) return false;
  return d < 0.001 || (dx * e.aimX + dy * e.aimY) / d >= SWING_COS;
}

function waveSize(n: number): number {
  return n < OPENING.length ? OPENING[n].length : Math.min(4, 2 + ((n - OPENING.length) >> 1));
}

function waveKind(state: SimState, n: number, i: number, spitters: number): EnemyKind {
  if (n < OPENING.length) return OPENING[n][i];
  const r = nextFloat(state.rng);
  if (r < SKIRMISH.diverChance) return 'dasher';
  if (r < SKIRMISH.diverChance + SKIRMISH.spitterChance && spitters < SKIRMISH.maxSpitters) {
    return 'spitter';
  }
  return 'brawler';
}

/** Sends the next wave from the side of the arena farthest from the player. */
function sendWave(state: SimState, alive: number): void {
  const n = state.wave++;
  const count = Math.min(waveSize(n), SKIRMISH.cap[state.difficultyKey] - alive);
  if (count <= 0) return;
  const b = state.map.bounds;
  const p = state.player;
  let x: number;
  let cy: number;
  if (state.map.nav) {
    // Walls: the farthest of a few points on the open stretches of the edge.
    const edges = state.map.spawnEdges;
    x = p.x;
    cy = p.y;
    let best = -1;
    for (let i = 0; i < 8; i++) {
      const e = edges[nextInt(state.rng, edges.length)];
      const k = nextFloat(state.rng);
      const ex = e.from.x + (e.to.x - e.from.x) * k;
      const ey = e.from.y + (e.to.y - e.from.y) * k;
      const d = Math.hypot(ex - p.x, ey - p.y);
      if (d > best) {
        best = d;
        x = ex;
        cy = ey;
      }
    }
  } else {
    const leftX = b.x + SKIRMISH.spawnInset;
    const rightX = b.x + b.w - SKIRMISH.spawnInset;
    x = Math.abs(p.x - leftX) > Math.abs(p.x - rightX) ? leftX : rightX;
    const margin = 100;
    cy = Math.max(
      b.y + margin,
      Math.min(b.y + b.h - margin, p.y + (nextFloat(state.rng) - 0.5) * 300),
    );
  }
  let spitters = aliveOfKind(state, 'spitter');
  for (let i = 0; i < count; i++) {
    const kind = waveKind(state, n, i, spitters);
    if (kind === 'spitter') spitters++;
    const y = cy + (i - (count - 1) / 2) * SKIRMISH.spawnSpread;
    const e = addEnemy(state, kind, x + (nextFloat(state.rng) - 0.5) * 24, y);
    e.speed = ENEMY_TYPES[kind].speed * SKIRMISH.speed[state.difficultyKey];
  }
}

function hurtPlayer(state: SimState, amount: number): void {
  const p = state.player;
  p.hp -= amount;
  p.hurt = PLAYER.hurtFlash;
  state.stats.damageTaken += amount;
  state.stats.dodgeFails++;
  emit(state, 'damage', p.x, p.y, amount);
}

/** The swing lands: hit if the player is still inside the cone, then stand still. */
function strike(state: SimState, e: Enemy): void {
  state.stats.dodgeChances++;
  if (swingHits(state, e)) hurtPlayer(state, e.damage);
  else emit(state, 'whiff', e.x, e.y);
  e.mode = 'recover';
  e.modeTicks = SWING_RECOVER_TICKS;
}

/** Brawlers and divers: chase (divers may lunge), swing when close, recover. */
function updateFighter(state: SimState, e: Enemy): void {
  const p = state.player;
  if (e.mode === 'swing') {
    if (--e.modeTicks <= 0) strike(state, e);
    return;
  }
  if (e.mode === 'move') {
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (d <= e.radius + PLAYER.radius + SW.trigger) {
      aimAtPlayer(e, p);
      e.mode = 'swing';
      e.modeTicks = swingWindupTicks(state);
      emit(state, 'swingWindup', e.x, e.y);
      return;
    }
  }
  if (e.kind === 'dasher') {
    // Its own lunge, plus the recovery after a swing (which also restarts the lunge timer).
    updateDasher(state, e);
  } else if (e.mode === 'recover') {
    if (--e.modeTicks <= 0) e.mode = 'move';
  } else {
    aimAtPlayer(e, p);
    chase(state, e);
  }
}

export function updateSkirmish(state: SimState): void {
  const alive = aliveCount(state);
  state.modeTimer -= DT;
  // Cleared the arena: the next wave comes soon, not on the timer.
  if (alive === 0 && state.wave > 0 && state.modeTimer > SKIRMISH.clearedGap) {
    state.modeTimer = SKIRMISH.clearedGap;
  }
  if (state.modeTimer <= 0) {
    sendWave(state, alive);
    state.modeTimer = SKIRMISH.waveGap[state.difficultyKey];
  }

  const p = state.player;
  const enemies = state.enemies;
  for (const e of enemies) {
    if (e.dead) continue;
    e.age += DT;
    if (e.flash > 0) e.flash -= DT;
    if (e.contactCooldownTicks > 0) e.contactCooldownTicks--;

    if (e.kind === 'spitter') updateSpitter(state, e);
    else updateFighter(state, e);

    separate(e, enemies);
    resolveCircle(e, e.radius, state.map);

    // Only a lunge hurts on contact, and at most once (the cooldown outlasts it).
    if (
      e.mode === 'dash' &&
      e.contactCooldownTicks <= 0 &&
      Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + PLAYER.radius + 2
    ) {
      e.contactCooldownTicks = CONTACT_COOLDOWN_TICKS;
      hurtPlayer(state, e.damage);
    }
  }
}
