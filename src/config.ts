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

export type EnemyKind =
  | 'grunt'
  | 'runner'
  | 'tank'
  | 'dasher'
  | 'spitter'
  // Kiting (skirmish) mode
  | 'brawler'
  // Last-hitting mode
  | 'melee'
  | 'ranged'
  // Target-focus mode
  | 'decoy'
  | 'priority';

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
  // Extra enemies (setting "Dashers and spitters"). Not in the prototype.
  dasher: { hp: 3, radius: 17, speed: 92, damage: 14, score: 200 },
  spitter: { hp: 2, radius: 16, speed: 88, damage: 6, score: 200 },
  // Kiting: a melee fighter nearly as fast as you. It stops to wind up a swing you can
  // step out of. Divers in kiting are dashers (lunge, then swing like a brawler).
  brawler: { hp: 6, radius: 20, speed: 160, damage: 14, score: 150 },
  // Last-hitting minions: harmless, worth gold (score) only if you land the killing blow.
  melee: { hp: 48, radius: 15, speed: 80, damage: 0, score: 20 },
  ranged: { hp: 32, radius: 13, speed: 80, damage: 0, score: 15 },
  // Target focus: a stack of harmless units; only the marked one (priority) scores.
  decoy: { hp: 3, radius: 18, speed: 120, damage: 0, score: 0 },
  priority: { hp: 3, radius: 18, speed: 120, damage: 0, score: 300 },
};

/**
 * Target-focus mode: a tight, shuffling group drifts around the arena. One unit is
 * marked; kill it, and the mark moves to another. Attacking the wrong unit costs score.
 */
export const TARGET = {
  /** Units in the group. */
  groupSize: { easy: 5, normal: 7, hard: 9 },
  /** How fast the group drifts (px/s), times the difficulty's speed. */
  groupSpeed: 55,
  /** The group starts this far to the right of the player. */
  startOffset: 240,
  /** Keep the group's centre this far inside the playable edge. */
  margin: 170,
  /** The group backs away from the player when its centre gets closer than this. */
  keepAway: 180,
  /** Units sit on two rings around the centre, turning in opposite directions. */
  innerRing: 16,
  outerRing: 36,
  /** Radians per second the rings turn. */
  spin: 0.9,
  /** Score lost for each attack order on an unmarked unit (score never drops below 0). */
  wrongPenalty: 50,
} as const;

/**
 * Kiting (skirmish) mode: a few tough melee enemies at a time, arriving in waves from
 * the far side. They don't hurt on touch: they stop and wind up a swing (a cone in front
 * of them), so the skill is stepping out of it, then punishing the whiff.
 */
export const SKIRMISH = {
  /** Seconds before the first wave. */
  firstWave: 0.8,
  /** Seconds between waves, and the shorter wait once the arena is clear. */
  waveGap: { easy: 12, normal: 10, hard: 8 },
  clearedGap: 1.2,
  /** At most this many enemies alive; a wave only fills up to it. */
  cap: { easy: 3, normal: 4, hard: 5 },
  /** Enemy speed multiplier. Gentler than the other modes' on Hard: a fighter as fast as
   *  you could never be kited, only out-dodged. */
  speed: { easy: 0.8, normal: 1, hard: 1.05 },
  /** Enemies spawn this far inside the far side, spread this far apart. */
  spawnInset: 30,
  spawnSpread: 64,
  /** Chance per enemy (from wave 5) of a diver (dasher), and of a spitter. */
  diverChance: 0.3,
  spitterChance: 0.18,
  /** At most this many spitters alive. */
  maxSpitters: 1,
  swing: {
    /** Starts a swing when its edge is within this of yours. */
    trigger: 16,
    /** The swing hits within this of its edge to yours... */
    reach: 52,
    /** ...and within this many degrees either side of where it aimed. */
    halfAngle: 60,
    /** Seconds standing still with the cone shown (shorter on harder difficulties). */
    windup: { easy: 0.6, normal: 0.48, hard: 0.4 },
    /** Seconds standing still after the swing: the window to punish it. */
    recover: 0.5,
  },
} as const;

/**
 * Last-hitting mode: waves of minions walk in and hold a line while an unseen allied
 * wave chips at them. Your shots deal `playerDamage`; only killing blows earn gold.
 */
export const LASTHIT = {
  playerDamage: 10,
  /** Seconds before the first wave, and between waves. */
  firstWave: 1.5,
  waveInterval: 14,
  meleePerWave: 3,
  rangedPerWave: 3,
  /** Where minions stand: the melee line this far right of the player's start, ranged behind. */
  frontOffset: 190,
  backOffset: 255,
  /** Vertical gap between minions in a line. */
  spacing: 70,
  /** Seconds a minion stands at its spot before the allied wave starts hitting it. */
  engageDelay: 0.4,
  /** Each allied hit deals min..max damage, every gapMin..gapMax seconds (divided by the
   *  difficulty's rate, so minions lose health faster on Hard). */
  ambientMin: 2,
  ambientMax: 6,
  ambientGapMin: 0.45,
  ambientGapMax: 1.05,
} as const;

/** Dasher: walks in, stops to show its lane, then lunges in a straight line. */
export const DASHER = {
  /** Starts a lunge when the player is this close (centre to centre). */
  triggerDistance: 240,
  /** Seconds standing still with the lane shown before the lunge. */
  windup: 0.5,
  /** Lunge speed (px/s), the same on every difficulty. */
  dashSpeed: 640,
  /** Lunge length (px), unless a pillar or wall stops it first. */
  dashDistance: 280,
  /** Seconds standing still after a lunge: the window to punish it. */
  recover: 0.6,
  /** Seconds from the end of the recovery to the next possible lunge. */
  cooldown: 2.4,
} as const;

/** Spitter: keeps its distance and fires slow bolts that fly straight and can be dodged. */
export const SPITTER = {
  /** Tries to stay this far from the player (centre to centre), just outside attack range. */
  preferredDistance: 330,
  /** Holds still while within this many px of the preferred distance. */
  holdBand: 40,
  /** Only shoots when the player is within this distance. */
  fireRange: 520,
  /** Seconds standing still and aiming before the bolt leaves. */
  windup: 0.55,
  /** Seconds between the end of one shot and the start of the next wind-up. */
  cooldown: 2.4,
  /** Seconds after spawning before the first wind-up may start. */
  firstShotDelay: 1.2,
  /** Bolt speed (px/s), scaled by the difficulty's speed multiplier. */
  boltSpeed: 330,
  boltRadius: 7,
  boltDamage: 10,
  /** Seconds before a bolt that hit nothing fades out. */
  boltLife: 2.2,
} as const;

/**
 * Skillshot-dodge mode: casters on the arena edge fire line skillshots, and ground
 * blasts land where you are heading. Not in the prototype.
 */
export const DODGE = {
  /** Seconds before the first cast. */
  firstCast: 1.2,
  /** Seconds between casts at the start, the floor, and the ramp per second of run time. */
  startInterval: 1.5,
  minInterval: 0.5,
  rampPerSecond: 0.017,
  /**
   * How far ahead casters aim, as a share of where your current velocity takes you
   * by the time the shot arrives (0 = at you, 1 = perfect lead).
   */
  lead: { easy: 0, normal: 0.45, hard: 0.75 },
  /** Thin, fast line skillshot. */
  bolt: { windup: 0.45, speed: 560, radius: 9, damage: 10 },
  /** Wide, slow line skillshot (from waveAfter seconds). */
  wave: { windup: 0.65, speed: 300, radius: 28, damage: 15 },
  waveAfter: 15,
  /** Roll above this (after waveAfter) casts a wave instead of a bolt. */
  waveRollAbove: 0.72,
  /** Ground blast: a circle that lands after `delay` seconds (from blastAfter seconds). */
  blast: { radius: 75, delay: 0.85, damage: 18 },
  blastAfter: 8,
  /** Roll below this (after blastAfter) drops a blast. */
  blastRollBelow: 0.3,
  /** Seconds a line skillshot flies before fading (enough to cross the arena). */
  boltLife: 6,
  /** Score for every skillshot or blast that misses you. */
  dodgeScore: 100,
  /** Casters sit this far inside the playable edge. */
  casterInset: 14,
} as const;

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
  // Extra enemies only. They take a share of the grunt rolls, so the classic
  // mix (and every classic run for a given seed) is unchanged.
  dasherAfter: 20,
  /** Roll in [runnerRollBelow, this) (after dasherAfter) spawns a dasher. */
  dasherRollBelow: 0.45,
  spitterAfter: 34,
  /** Roll in [this, tankRollAbove] (after spitterAfter) spawns a spitter. */
  spitterRollFrom: 0.7,
  /** At most this many spitters alive at once; extra rolls become grunts. */
  maxSpitters: 3,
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
