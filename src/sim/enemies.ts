import {
  CONTACT_COOLDOWN_TICKS,
  DT,
  ENEMY,
  ENEMY_TYPES,
  PLAYER,
  SPAWN,
  type EnemyKind,
} from '../config';
import { nextFloat, nextInt } from '../core/rng';
import { resolveCircle } from './collision';
import { emit } from './emit';
import { moveToward } from './math';
import type { Enemy, Player, SimState } from './state';

/** Attack range is measured from the player's centre to the enemy's edge. */
export function inAttackRange(p: Player, e: Enemy): boolean {
  return Math.hypot(p.x - e.x, p.y - e.y) <= PLAYER.range + e.radius;
}

/** Closest live enemy whose hitbox (radius + tol) contains the point, or null. */
export function enemyAt(state: SimState, x: number, y: number, tol: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (e.dead) continue;
    const d = Math.hypot(x - e.x, y - e.y);
    if (d <= e.radius + tol && d < bestD) {
      best = e;
      bestD = d;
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
  resolveCircle(e, e.radius, state.map);
  e.prevX = e.x;
  e.prevY = e.y;
  state.enemies.push(e);
  return e;
}

function rollKind(state: SimState): EnemyKind {
  const r = nextFloat(state.rng);
  let kind: EnemyKind = 'grunt';
  if (state.time > SPAWN.runnerAfter && r < SPAWN.runnerRollBelow) kind = 'runner';
  if (state.time > SPAWN.tankAfter && r > SPAWN.tankRollAbove) kind = 'tank';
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

/** Chase, separation, world collision and contact damage. Sequential, like the prototype. */
export function updateEnemies(state: SimState): void {
  const p = state.player;
  const enemies = state.enemies;
  for (const e of enemies) {
    if (e.dead) continue;
    e.age += DT;
    if (e.flash > 0) e.flash -= DT;
    if (e.contactCooldownTicks > 0) e.contactCooldownTicks--;

    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d > e.radius + PLAYER.radius - ENEMY.chaseStopOverlap) {
      moveToward(e, p.x, p.y, e.speed, DT);
    }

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
    resolveCircle(e, e.radius, state.map);

    const contact =
      Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + PLAYER.radius + ENEMY.contactSlack;
    if (contact && e.contactCooldownTicks <= 0) {
      e.contactCooldownTicks = CONTACT_COOLDOWN_TICKS;
      p.hp -= e.damage;
      state.stats.damageTaken += e.damage;
      p.hurt = PLAYER.hurtFlash;
      emit(state, 'damage', p.x, p.y - 26, e.damage);
    }
  }
}
