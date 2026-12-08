// All tunable numbers live here. Values match prototype/index.html unless noted.

/** Simulation rate. 180 Hz makes the 0.9/s attack interval exactly 200 ticks and the
 *  22% wind-up exactly 44 ticks, so attack timing has no rounding drift. */
export const TICK_HZ = 180;
export const DT = 1 / TICK_HZ;

/** Converts seconds to whole simulation ticks. */
export const secondsToTicks = (s: number): number => Math.round(s * TICK_HZ);

export const PLAYER = {
  radius: 16,
  speed: 195,
  /** Measured from the player's centre to the enemy's edge. */
  range: 260,
  attackSpeed: 0.9,
  windupFraction: 0.22,
  projectileSpeed: 950,
  maxHp: 100,
  damagePerHit: 1,
  /** Seconds the player flashes red after being hit. */
  hurtFlash: 0.18,
  /** A move destination closer than this counts as "arrived". */
  arriveDistance: 2,
} as const;

/** Attack-speed setting (attacks per second). The default is the prototype's. */
export const ATTACK_SPEED = {
  min: 0.6,
  max: 2.5,
  step: 0.05,
  default: PLAYER.attackSpeed,
} as const;

/** Attack timing in whole ticks for one attack speed. Wind-up stays 22% of the interval. */
export interface AttackTiming {
  readonly attackSpeed: number;
  readonly intervalTicks: number;
  readonly windupTicks: number;
  /** Seconds between attacks (intervalTicks / TICK_HZ). */
  readonly interval: number;
}

export function attackTiming(attackSpeed: number): AttackTiming {
  const intervalTicks = Math.round(TICK_HZ / attackSpeed);
  return {
    attackSpeed,
    intervalTicks,
    windupTicks: Math.max(1, Math.round(intervalTicks * PLAYER.windupFraction)),
    interval: intervalTicks / TICK_HZ,
  };
}

export const DEFAULT_ATTACK = attackTiming(PLAYER.attackSpeed);
export const ATTACK_INTERVAL_TICKS = DEFAULT_ATTACK.intervalTicks;
export const WINDUP_TICKS = DEFAULT_ATTACK.windupTicks;
export const ATTACK_INTERVAL = DEFAULT_ATTACK.interval;

export const RUN = {
  duration: 60,
  survivalBonusBase: 500,
  survivalBonusPerHp: 5,
} as const;

export const RUN_TICKS = secondsToTicks(RUN.duration);

export const CLICK = {
  /** Right-click within enemy radius + this counts as clicking the enemy. */
  targetTolerance: 4,
  /** A ground right-click within enemy radius + this is a near-miss. */
  nearMissTolerance: 34,
} as const;

export type EnemyKind = 'grunt' | 'runner' | 'tank';

export interface EnemyType {
  readonly hp: number;
  readonly radius: number;
  readonly speed: number;
  readonly damage: number;
  readonly score: number;
}

export const ENEMY_TYPES: Readonly<Record<EnemyKind, EnemyType>> = {
  grunt: { hp: 3, radius: 18, speed: 105, damage: 12, score: 100 },
  runner: { hp: 2, radius: 14, speed: 150, damage: 8, score: 150 },
  tank: { hp: 6, radius: 26, speed: 78, damage: 20, score: 250 },
};

export const ENEMY = {
  /** Per-enemy cooldown between contact hits, in seconds. */
  contactCooldown: 0.8,
  /** Contact registers within radius sum + this. */
  contactSlack: 2,
  /** Enemies stop advancing within radius sum - this. */
  chaseStopOverlap: 2,
  /** Fraction of overlap pushed out per tick when enemies overlap. */
  separation: 0.5,
  /** Seconds a hit enemy flashes white. */
  hitFlash: 0.1,
} as const;

export const CONTACT_COOLDOWN_TICKS = secondsToTicks(ENEMY.contactCooldown);

export const SPAWN = {
  firstDelay: 0.6,
  startInterval: 1.7,
  minInterval: 0.5,
  /** Seconds removed from the interval per second of run time. */
  rampPerSecond: 0.019,
  minDistanceFromPlayer: 420,
  maxPlacementTries: 25,
  runnerAfter: 12,
  /** Roll below this (after runnerAfter) spawns a runner. */
  runnerRollBelow: 0.3,
  tankAfter: 28,
  /** Roll above this (after tankAfter) spawns a tank. */
  tankRollAbove: 0.83,
} as const;

/** Rebindable keys, stored as lower-case `KeyboardEvent.key` values. */
export interface KeyBindings {
  attackMove: string;
  stop: string;
  toggleRange: string;
}

export const DEFAULT_KEYS: Readonly<KeyBindings> = {
  attackMove: 'a',
  stop: 's',
  toggleRange: 'c',
};

/** Seconds each click / damage / score effect stays on screen. */
export const FX_LIFETIME = 0.8;

export type DifficultyKey = 'easy' | 'normal' | 'hard';

export interface Difficulty {
  /** Enemy speed multiplier. */
  readonly speed: number;
  /** Spawn-rate multiplier (interval is divided by this). */
  readonly rate: number;
  /** Max enemies alive at once. */
  readonly cap: number;
}

export const DIFFICULTIES: Readonly<Record<DifficultyKey, Difficulty>> = {
  easy: { speed: 0.8, rate: 0.75, cap: 9 },
  normal: { speed: 1.0, rate: 1.0, cap: 13 },
  hard: { speed: 1.18, rate: 1.3, cap: 17 },
};
