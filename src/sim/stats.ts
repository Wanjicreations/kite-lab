import { ATTACK_INTERVAL, RUN, TICK_HZ } from '../config';

/** Raw counters, updated by the sim as the run plays. */
export interface Stats {
  kills: number;
  /** Right-clicks that landed on an enemy. */
  clean: number;
  /** Ground right-clicks within the near-miss radius of an enemy. */
  nearMiss: number;
  shots: number;
  hits: number;
  cancels: number;
  damageTaken: number;
  /** Ticks after a shot fired while the attack timer was still running. */
  betweenAutoTicks: number;
  /** Of those, ticks the player was moving. */
  betweenAutoMovingTicks: number;
  /** Right-clicks, attack-moves and stops. */
  actions: number;
  /** Lunges started plus bolts that finished (hit you, hit a pillar or faded). */
  dodgeChances: number;
  /** Of those, lunges and bolts that hit you. */
  dodgeFails: number;
  /** Last-hitting: minions that died to the allied wave instead of your shot. */
  missed: number;
  /** Of those, ones that died while you were winding up on them or your shot was in flight. */
  lateShots: number;
  /** Target focus: marked units killed, and the ticks it took in total. */
  marks: number;
  markTicks: number;
  /** Target focus: attack orders that switched to the marked unit, or to another one. */
  rightTargets: number;
  wrongTargets: number;
}

export function createStats(): Stats {
  return {
    kills: 0,
    clean: 0,
    nearMiss: 0,
    shots: 0,
    hits: 0,
    cancels: 0,
    damageTaken: 0,
    betweenAutoTicks: 0,
    betweenAutoMovingTicks: 0,
    actions: 0,
    dodgeChances: 0,
    dodgeFails: 0,
    missed: 0,
    lateShots: 0,
    marks: 0,
    markTicks: 0,
    rightTargets: 0,
    wrongTargets: 0,
  };
}

/** Results-screen numbers. Percentages are whole numbers, rounded like the prototype. */
export interface StatsSummary {
  /** Seconds survived, capped at the run length. */
  timeSurvived: number;
  kills: number;
  shots: number;
  /** Clean enemy right-clicks plus near-misses: the clicks accuracy is measured on. */
  targetClicks: number;
  /** Clean enemy right-clicks / (clean + near-misses), %. */
  accuracy: number;
  /** Share of between-autos time spent moving, %. */
  kiteEfficiency: number;
  /** shots × attack interval / time survived, % (capped at 100). */
  uptime: number;
  cancels: number;
  damageTaken: number;
  apm: number;
  /** Lunges and bolts you could have been hit by (0 without dashers / spitters). */
  dodgeChances: number;
  /** Share of those that missed you, %. */
  dodged: number;
  /** Of those, the ones that hit you. */
  dodgeHits: number;
  /** Last-hitting: minions you killed / minions that died, %. */
  csPercent: number;
  missed: number;
  lateShots: number;
  /** Target focus: marked units killed. */
  marks: number;
  /** Target focus: average seconds from a mark appearing to its death (0 if none). */
  markTime: number;
  wrongTargets: number;
  /** Target focus: attack orders on the marked unit / all attack orders, %. */
  rightTarget: number;
}

export const pct = (a: number, b: number): number => (b > 0 ? Math.round((a / b) * 100) : 0);

/** `attackInterval` is the run's seconds between attacks (for uptime). */
export function summarize(
  stats: Stats,
  tick: number,
  attackInterval: number = ATTACK_INTERVAL,
): StatsSummary {
  const t = Math.min(tick / TICK_HZ, RUN.duration);
  return {
    timeSurvived: t,
    kills: stats.kills,
    shots: stats.shots,
    targetClicks: stats.clean + stats.nearMiss,
    accuracy: pct(stats.clean, stats.clean + stats.nearMiss),
    kiteEfficiency: pct(stats.betweenAutoMovingTicks, stats.betweenAutoTicks),
    uptime: Math.min(100, pct(stats.shots * attackInterval, t)),
    cancels: stats.cancels,
    damageTaken: stats.damageTaken,
    apm: t > 0 ? Math.round(stats.actions / (t / 60)) : 0,
    dodgeChances: stats.dodgeChances,
    dodged: pct(Math.max(0, stats.dodgeChances - stats.dodgeFails), stats.dodgeChances),
    dodgeHits: stats.dodgeFails,
    csPercent: pct(stats.kills, stats.kills + stats.missed),
    missed: stats.missed,
    lateShots: stats.lateShots,
    marks: stats.marks,
    markTime: stats.marks > 0 ? Math.round((stats.markTicks / stats.marks / TICK_HZ) * 10) / 10 : 0,
    wrongTargets: stats.wrongTargets,
    rightTarget: pct(stats.rightTargets, stats.rightTargets + stats.wrongTargets),
  };
}
