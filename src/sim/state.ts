import {
  DIFFICULTIES,
  PLAYER,
  SPAWN,
  attackTiming,
  type AttackTiming,
  type Difficulty,
  type DifficultyKey,
} from '../config';
import type { EnemyKind } from '../config';
import { createRng, type Rng } from '../core/rng';
import { ARENA } from '../maps/arena';
import type { MapDef } from '../maps/types';
import type { ModeKey } from '../modes';
import { createStats, type Stats } from './stats';
import type { SimEvent } from './events';

export interface Player {
  x: number;
  y: number;
  /** Position at the start of the last tick, for render interpolation. */
  prevX: number;
  prevY: number;
  hp: number;
  target: Enemy | null;
  hasDest: boolean;
  destX: number;
  destY: number;
  /** Walking with attack-move: acquire the first enemy that comes into range. */
  attackMove: boolean;
  /** Ticks until the next auto may start. Set to the full interval when a wind-up starts. */
  cooldownTicks: number;
  /** Ticks left in the current wind-up; 0 when not winding up. */
  windupTicks: number;
  /** Radians, for drawing the facing line. */
  facing: number;
  /** Seconds left on the red hurt flash. */
  hurt: number;
}

/**
 * What a dasher or spitter is doing. Other kinds stay in 'move'.
 * - move: walking (dasher: toward the player; spitter: to its preferred distance)
 * - windup: standing still before a lunge or shot (the telegraph)
 * - dash: lunging (dasher only)
 * - recover: standing still after a lunge (dasher only)
 */
export type EnemyMode = 'move' | 'windup' | 'dash' | 'recover';

export interface Enemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  damage: number;
  score: number;
  contactCooldownTicks: number;
  /** Seconds left on the white hit flash. */
  flash: number;
  /** Seconds since spawn (drives the pop-in). */
  age: number;
  dead: boolean;
  mode: EnemyMode;
  /** Ticks left in the current wind-up, lunge or recovery. */
  modeTicks: number;
  /** Ticks until the next lunge or shot may start. */
  abilityTicks: number;
  /** Unit direction of the lunge (fixed when the wind-up starts) or of the aim. */
  aimX: number;
  aimY: number;
}

/** A spitter's bolt: flies straight, hits the player, stops at pillars and walls. */
export interface Bolt {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  lifeTicks: number;
  done: boolean;
}

export interface Projectile {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  target: Enemy;
  done: boolean;
}

export type RunStatus = 'running' | 'won' | 'lost';

export interface SimState {
  readonly seed: number;
  readonly mode: ModeKey;
  readonly difficultyKey: DifficultyKey;
  readonly difficulty: Difficulty;
  /** Attack speed and timing for this run (fixed once the run starts). */
  readonly attack: AttackTiming;
  /** Dashers and spitters can spawn. */
  readonly extraEnemies: boolean;
  readonly map: MapDef;
  /** Damage one of the player's shots deals. */
  readonly playerDamage: number;
  rng: Rng;
  tick: number;
  /** tick / TICK_HZ, kept for readability. */
  time: number;
  status: RunStatus;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  /** Enemy bolts (spitters). */
  bolts: Bolt[];
  /** Seconds until the next spawn attempt. */
  spawnTimer: number;
  nextEnemyId: number;
  score: number;
  /** Score added at the end for surviving (0 until then). */
  survivalBonus: number;
  stats: Stats;
  /** Right mouse held: the move destination follows the cursor. */
  holdMove: boolean;
  cursorX: number;
  cursorY: number;
  /**
   * Event storage. Only the first `eventCount` entries are live; the objects are
   * reused, so read them before the next clearEvents() and don't keep references.
   */
  events: SimEvent[];
  eventCount: number;
  /** Recycled objects, so steady-state ticks allocate nothing. */
  enemyPool: Enemy[];
  projectilePool: Projectile[];
  boltPool: Bolt[];
}

export interface CreateStateOptions {
  seed: number;
  /** Training mode; defaults to kiting. */
  mode?: ModeKey;
  difficulty?: DifficultyKey;
  /** Attacks per second; defaults to the prototype's 0.9. */
  attackSpeed?: number;
  /** Allow dashers and spitters. Off by default, so the classic mix is the baseline. */
  extraEnemies?: boolean;
  map?: MapDef;
}

export function createState(opts: CreateStateOptions): SimState {
  const map = opts.map ?? ARENA;
  const difficultyKey = opts.difficulty ?? 'normal';
  const { x, y } = map.playerStart;
  const mode = opts.mode ?? 'kite';
  return {
    seed: opts.seed,
    mode,
    difficultyKey,
    difficulty: DIFFICULTIES[difficultyKey],
    attack: attackTiming(opts.attackSpeed ?? PLAYER.attackSpeed),
    extraEnemies: opts.extraEnemies ?? false,
    map,
    playerDamage: PLAYER.damagePerHit,
    rng: createRng(opts.seed),
    tick: 0,
    time: 0,
    status: 'running',
    player: {
      x,
      y,
      prevX: x,
      prevY: y,
      hp: PLAYER.maxHp,
      target: null,
      hasDest: false,
      destX: x,
      destY: y,
      attackMove: false,
      cooldownTicks: 0,
      windupTicks: 0,
      facing: 0,
      hurt: 0,
    },
    enemies: [],
    projectiles: [],
    bolts: [],
    spawnTimer: SPAWN.firstDelay,
    nextEnemyId: 1,
    score: 0,
    survivalBonus: 0,
    stats: createStats(),
    holdMove: false,
    cursorX: x,
    cursorY: y,
    events: [],
    eventCount: 0,
    enemyPool: [],
    projectilePool: [],
    boltPool: [],
  };
}
