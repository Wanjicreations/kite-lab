import {
  CONTACT_COOLDOWN_TICKS,
  DASHER,
  DT,
  ENEMY,
  ENEMY_TYPES,
  PLAYER,
  SPAWN,
  SPITTER,
  secondsToTicks,
  type EnemyKind,
} from '../config';
import { nextFloat, nextInt } from '../core/rng';
import { fireBolt } from './bolts';
import { placeInOpen, resolveCircle } from './collision';
import { emit } from './emit';
import { moveToward } from './math';
import { travel } from './path';
import type { Enemy, Player, SimState } from './state';

const DASH_WINDUP_TICKS = secondsToTicks(DASHER.windup);
const DASH_TICKS = secondsToTicks(DASHER.dashDistance / DASHER.dashSpeed);
const DASH_RECOVER_TICKS = secondsToTicks(DASHER.recover);
const DASH_COOLDOWN_TICKS = secondsToTicks(DASHER.cooldown);
const SPIT_WINDUP_TICKS = secondsToTicks(SPITTER.windup);
const SPIT_COOLDOWN_TICKS = secondsToTicks(SPITTER.cooldown);
const SPIT_FIRST_TICKS = secondsToTicks(SPITTER.firstShotDelay);

/** Attack range is measured from the player's centre to the enemy's edge. */
export function inAttackRange(p: Player, e: Enemy): boolean {
  return Math.hypot(p.x - e.x, p.y - e.y) <= PLAYER.range + e.radius;
}

/**
 * Closest live enemy whose hitbox (radius + tol) contains the point, or null. The
 * marked unit in target focus is drawn on top of the stack, so it wins any overlap.
 */
/**
 * The enemy under (x, y) within its radius + `tol`, or null. With an angled camera a
 * body is drawn standing up off its foot point, so `lift` (body-centre height on the
 * ground per unit of radius) stretches each target from its foot up to its centre.
 */
export function enemyAt(
  state: SimState,
  x: number,
  y: number,
  tol: number,
  lift = 0,
): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const top = e.y - e.radius * lift;
    const dy = y > e.y ? y - e.y : y < top ? top - y : 0;
    const d = Math.hypot(x - e.x, dy);
    if (d <= e.radius + tol) {
      if (e.kind === 'priority') return e;
      if (d < bestD) {
        best = e;
        bestD = d;
      }
    }
  }
  return best;
}

export function findAlive(state: SimState, id: number): Enemy | null {
  for (const e of state.enemies) if (e.id === id && !e.dead) return e;
  return null;
}

export function aliveCount(state: SimState): number {
  let n = 0;
  for (const e of state.enemies) if (!e.dead) n++;
  return n;
}

/** Adds an enemy at a position (pushed out of pillars / bounds). Used by the spawner and tests. */
export function addEnemy(state: SimState, kind: EnemyKind, x: number, y: number): Enemy {
  const T = ENEMY_TYPES[kind];
  const e: Enemy = state.enemyPool.pop() ?? {
    id: 0,
    kind,
    x,
    y,
    prevX: x,
    prevY: y,
    hp: 0,
    maxHp: 0,
    radius: 0,
    speed: 0,
    damage: 0,
    score: 0,
    contactCooldownTicks: 0,
    flash: 0,
    age: 0,
    dead: false,
    mode: 'move',
    modeTicks: 0,
    abilityTicks: 0,
    aimX: 1,
    aimY: 0,
    homeX: x,
    homeY: y,
    slot: 0,
  };
  e.id = state.nextEnemyId++;
  e.kind = kind;
  e.x = x;
  e.y = y;
  e.hp = e.maxHp = T.hp;
  e.radius = T.radius;
  e.speed = T.speed * state.difficulty.speed;
  e.damage = T.damage;
  e.score = T.score;
  e.contactCooldownTicks = 0;
  e.flash = 0;
  e.age = 0;
  e.dead = false;
  e.mode = 'move';
  e.modeTicks = 0;
  e.abilityTicks = kind === 'spitter' ? SPIT_FIRST_TICKS : 0;
  e.aimX = 1;
  e.aimY = 0;
  e.homeX = x;
  e.homeY = y;
  e.slot = 0;
  placeInOpen(e, e.radius + 2, state.map);
  resolveCircle(e, e.radius, state.map);
  e.prevX = e.x;
  e.prevY = e.y;
  state.enemies.push(e);
  return e;
}

export function aliveOfKind(state: SimState, kind: EnemyKind): number {
  let n = 0;
  for (const e of state.enemies) if (!e.dead && e.kind === kind) n++;
  return n;
}

function rollKind(state: SimState): EnemyKind {
  const r = nextFloat(state.rng);
  const t = state.time;
  let kind: EnemyKind = 'grunt';
  if (t > SPAWN.runnerAfter && r < SPAWN.runnerRollBelow) kind = 'runner';
  if (t > SPAWN.tankAfter && r > SPAWN.tankRollAbove) kind = 'tank';
  if (state.extraEnemies && kind === 'grunt') {
    if (t > SPAWN.dasherAfter && r >= SPAWN.runnerRollBelow && r < SPAWN.dasherRollBelow) {
      kind = 'dasher';
    } else if (
      t > SPAWN.spitterAfter &&
      r >= SPAWN.spitterRollFrom &&
      aliveOfKind(state, 'spitter') < SPAWN.maxSpitters
    ) {
      kind = 'spitter';
    }
  }
  return kind;
}

/** One spawn attempt: random type, random edge point at least minDistance from the player. */
export function spawnEnemy(state: SimState): Enemy | null {
  if (aliveCount(state) >= state.difficulty.cap) return null;
  const kind = rollKind(state);
  const edges = state.map.spawnEdges;
  const p = state.player;
  let x: number;
  let y: number;
  let tries = 0;
  do {
    const edge = edges[nextInt(state.rng, edges.length)];
    const k = nextFloat(state.rng);
    x = edge.from.x + (edge.to.x - edge.from.x) * k;
    y = edge.from.y + (edge.to.y - edge.from.y) * k;
  } while (
    Math.hypot(x - p.x, y - p.y) < SPAWN.minDistanceFromPlayer &&
    ++tries < SPAWN.maxPlacementTries
  );
  return addEnemy(state, kind, x, y);
}

export function updateSpawner(state: SimState): void {
  state.spawnTimer -= DT;
  if (state.spawnTimer <= 0) {
    spawnEnemy(state);
    const interval = Math.max(
      SPAWN.minInterval,
      SPAWN.startInterval - state.time * SPAWN.rampPerSecond,
    );
    state.spawnTimer = interval / state.difficulty.rate;
  }
}

/** Pushes `e` out of every other live unit it overlaps (part of the overlap per tick). */
export function separate(e: Enemy, enemies: readonly Enemy[]): void {
  for (const o of enemies) {
    if (o === e || o.dead) continue;
    const dx = e.x - o.x;
    const dy = e.y - o.y;
    const dd = Math.hypot(dx, dy);
    const min = e.radius + o.radius;
    if (dd < min && dd > 0.001) {
      const push = (min - dd) * ENEMY.separation;
      e.x += (dx / dd) * push;
      e.y += (dy / dd) * push;
    }
  }
}

/** Chase, separation, world collision and contact damage. Sequential, like the prototype. */
export function updateEnemies(state: SimState): void {
  const p = state.player;
  const enemies = state.enemies;
  for (const e of enemies) {
    if (e.dead) continue;
    e.age += DT;
    if (e.flash > 0) e.flash -= DT;
    if (e.contactCooldownTicks > 0) e.contactCooldownTicks--;

    if (e.kind === 'dasher') updateDasher(state, e);
    else if (e.kind === 'spitter') updateSpitter(state, e);
    else chase(state, e);

    separate(e, enemies);
    resolveCircle(e, e.radius, state.map);

    const contact =
      Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + PLAYER.radius + ENEMY.contactSlack;
    if (contact && e.contactCooldownTicks <= 0) {
      e.contactCooldownTicks = CONTACT_COOLDOWN_TICKS;
      p.hp -= e.damage;
      state.stats.damageTaken += e.damage;
      // A lunge can land at most once: the contact cooldown outlasts it.
      if (e.mode === 'dash') state.stats.dodgeFails++;
      p.hurt = PLAYER.hurtFlash;
      emit(state, 'damage', p.x, p.y, e.damage);
    }
  }
}

/** Walks at the player (around walls), stopping when touching. */
export function chase(state: SimState, e: Enemy): void {
  const p = state.player;
  const d = Math.hypot(e.x - p.x, e.y - p.y);
  if (d > e.radius + PLAYER.radius - ENEMY.chaseStopOverlap) {
    travel(state, e, e.radius, p.x, p.y, e.speed);
  }
}

/** Points the enemy's aim at the player (keeps the old aim if they overlap exactly). */
export function aimAtPlayer(e: Enemy, p: Player): number {
  const dx = p.x - e.x;
  const dy = p.y - e.y;
  const d = Math.hypot(dx, dy);
  if (d > 0.001) {
    e.aimX = dx / d;
    e.aimY = dy / d;
  }
  return d;
}

/** Chase, then: wind-up (lane locked) -> lunge -> recover -> cooldown. */
export function updateDasher(state: SimState, e: Enemy): void {
  const p = state.player;
  if (e.abilityTicks > 0) e.abilityTicks--;
  switch (e.mode) {
    case 'move': {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (e.abilityTicks <= 0 && d <= DASHER.triggerDistance) {
        aimAtPlayer(e, p);
        e.mode = 'windup';
        e.modeTicks = DASH_WINDUP_TICKS;
        emit(state, 'dashWindup', e.x, e.y);
      } else {
        aimAtPlayer(e, p);
        chase(state, e);
      }
      break;
    }
    case 'windup':
      if (--e.modeTicks <= 0) {
        e.mode = 'dash';
        e.modeTicks = DASH_TICKS;
        state.stats.dodgeChances++;
      }
      break;
    case 'dash':
      e.x += e.aimX * DASHER.dashSpeed * DT;
      e.y += e.aimY * DASHER.dashSpeed * DT;
      if (--e.modeTicks <= 0) {
        e.mode = 'recover';
        e.modeTicks = DASH_RECOVER_TICKS;
      }
      break;
    case 'recover':
      if (--e.modeTicks <= 0) {
        e.mode = 'move';
        e.abilityTicks = DASH_COOLDOWN_TICKS;
      }
      break;
  }
}

/** Keeps just outside attack range; stands still to aim, then fires a bolt. */
export function updateSpitter(state: SimState, e: Enemy): void {
  const p = state.player;
  if (e.abilityTicks > 0) e.abilityTicks--;
  const d = aimAtPlayer(e, p);
  if (e.mode === 'windup') {
    if (--e.modeTicks <= 0) {
      fireBolt(state, e);
      emit(state, 'enemyShot', e.x, e.y);
      e.mode = 'move';
      e.abilityTicks = SPIT_COOLDOWN_TICKS;
    }
    return;
  }
  if (e.abilityTicks <= 0 && d <= SPITTER.fireRange) {
    e.mode = 'windup';
    e.modeTicks = SPIT_WINDUP_TICKS;
    return;
  }
  if (d > SPITTER.preferredDistance + SPITTER.holdBand) {
    travel(state, e, e.radius, p.x, p.y, e.speed);
  } else if (d < SPITTER.preferredDistance - SPITTER.holdBand) {
    // Back straight away from the player (walls and pillars stop it).
    moveToward(e, e.x - e.aimX * 100, e.y - e.aimY * 100, e.speed, DT);
  }
}
