import {
  DIFFICULTIES,
  DODGE,
  LASTHIT,
  TARGET,
  PLAYER,
  SKIRMISH,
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
import type { SimModeKey } from '../modes';
import { createStats, type Stats } from './stats';

/** Eight casters: three along the top and bottom edges, one on each side. */
function createCasters(map: MapDef): Caster[] {
  const b = map.bounds;
  const i = DODGE.casterInset;
  const spots: [number, number][] = [
    [b.x + b.w * 0.25, b.y + i],
    [b.x + b.w * 0.5, b.y + i],
    [b.x + b.w * 0.75, b.y + i],
    [b.x + b.w * 0.25, b.y + b.h - i],
    [b.x + b.w * 0.5, b.y + b.h - i],
    [b.x + b.w * 0.75, b.y + b.h - i],
    [b.x + i, b.y + b.h * 0.5],
    [b.x + b.w - i, b.y + b.h * 0.5],
  ];
  return spots.map(([x, y]) => ({
    x,
    y,
    windupTicks: 0,
    windupTotal: 1,
    skill: 'bolt',
    aimX: 1,
    aimY: 0,
  }));
}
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
 * What an enemy with a special move is doing. Plain chasers stay in 'move'.
 * - move: walking (dasher: toward the player; spitter: to its preferred distance)
 * - windup: standing still before a lunge or shot (the telegraph)
 * - dash: lunging (dasher only)
 * - swing: standing still winding up a melee swing (kiting mode)
 * - recover: standing still after a lunge or swing: free hits
 * - hold: standing at its spot (last-hitting minions)
 */
export type EnemyMode = 'move' | 'windup' | 'dash' | 'swing' | 'recover' | 'hold';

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
  /** Where a last-hitting minion walks to and stands. */
  homeX: number;
  homeY: number;
  /** Target focus: the unit's place in the group (picks its ring and angle). */
  slot: number;
}

/** A line skillshot (spitter bolt, or a caster's bolt or wave): flies straight, hits
 *  the player, stops at pillars and walls. */
export interface Bolt {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  /** Collision radius. */
  r: number;
  damage: number;
  lifeTicks: number;
  done: boolean;
}

/** Skillshot-dodge caster: a fixed spot on the arena edge. */
export type CasterSkill = 'bolt' | 'wave';

export interface Caster {
  readonly x: number;
  readonly y: number;
  /** Ticks left in the wind-up (0 = idle). */
  windupTicks: number;
  /** Wind-up length, for drawing the progress. */
  windupTotal: number;
  skill: CasterSkill;
  /** Unit direction, locked when the wind-up starts. */
  aimX: number;
  aimY: number;
}

/** Ground blast: lands after a delay and hurts the player if inside. */
export interface Blast {
  x: number;
  y: number;
  r: number;
  delayTicks: number;
  totalTicks: number;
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
  readonly mode: SimModeKey;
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
  /** Line skillshots (spitters, dodge casters). */
  bolts: Bolt[];
  /** Skillshot-dodge casters (empty in other modes). */
  casters: Caster[];
  /** Skillshot-dodge ground blasts. */
  blasts: Blast[];
  /** Seconds until the next cast (skillshot dodge) or wave (last-hitting, kiting). */
  modeTimer: number;
  /** Kiting: waves sent so far. */
  wave: number;
  /** Target focus: the group's centre and where it is drifting to. */
  group: { x: number; y: number; destX: number; destY: number };
  /** Target focus: tick the current mark appeared (-1 before the first). */
  markTick: number;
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
  blastPool: Blast[];
}

export interface CreateStateOptions {
  seed: number;
  /** Training mode; defaults to survival (the original horde). */
  mode?: SimModeKey;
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
  const mode = opts.mode ?? 'survival';
  return {
    seed: opts.seed,
    mode,
    difficultyKey,
    difficulty: DIFFICULTIES[difficultyKey],
    attack: attackTiming(opts.attackSpeed ?? PLAYER.attackSpeed),
    extraEnemies: opts.extraEnemies ?? false,
    map,
    playerDamage: mode === 'lasthit' ? LASTHIT.playerDamage : PLAYER.damagePerHit,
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
    casters: mode === 'dodge' ? createCasters(map) : [],
    blasts: [],
    modeTimer:
      mode === 'lasthit'
        ? LASTHIT.firstWave
        : mode === 'kite'
          ? SKIRMISH.firstWave
          : DODGE.firstCast,
    wave: 0,
    group: { x: x + TARGET.startOffset, y, destX: x + TARGET.startOffset, destY: y },
    markTick: -1,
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
    blastPool: [],
  };
}
