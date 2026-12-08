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
  readonly difficultyKey: DifficultyKey;
  readonly difficulty: Difficulty;
  /** Attack speed and timing for this run (fixed once the run starts). */
  readonly attack: AttackTiming;
  readonly map: MapDef;
  rng: Rng;
  tick: number;
  /** tick / TICK_HZ, kept for readability. */
  time: number;
  status: RunStatus;
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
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
}

export interface CreateStateOptions {
  seed: number;
  difficulty?: DifficultyKey;
  /** Attacks per second; defaults to the prototype's 0.9. */
  attackSpeed?: number;
  map?: MapDef;
}

export function createState(opts: CreateStateOptions): SimState {
  const map = opts.map ?? ARENA;
  const difficultyKey = opts.difficulty ?? 'normal';
  const { x, y } = map.playerStart;
  return {
    seed: opts.seed,
    difficultyKey,
    difficulty: DIFFICULTIES[difficultyKey],
    attack: attackTiming(opts.attackSpeed ?? PLAYER.attackSpeed),
    map,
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
  };
}
