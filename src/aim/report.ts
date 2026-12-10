// What the results screen shows for an aim run: stat tiles, the coaching tip and the
// history record. Pure (no DOM).

import { ATTACK_SPEED } from '../config';
import type { CoachTip } from '../coach';
import type { RunRecord } from '../history';
import { DEFAULT_MAP_ID } from '../maps';
import type { Tile } from '../report';
import type { AimSummary } from './sim';

export function aimTiles(s: AimSummary): Tile[] {
  return [
    { value: `${s.accuracy}%`, label: 'Accuracy', hint: `${s.hits} of ${s.shots} shots hit` },
    { value: s.hits, label: 'Targets hit' },
    { value: s.perSecond.toFixed(2), label: 'Targets per second' },
    {
      value: s.hits > 0 ? `${s.msPerHit} ms` : '-',
      label: 'Time per target',
      hint: 'Average time between hits',
    },
    { value: s.misses, label: 'Misses', hint: '-50 each' },
    { value: s.bestStreak, label: 'Best streak', hint: 'Hits in a row without a miss' },
  ];
}

/** One tip from the run's weakest side: precision or pace. */
export function aimTip(s: AimSummary): CoachTip {
  if (s.shots === 0) {
    return {
      area: 'aiming',
      text: 'No shots fired. Put the crosshair on a sphere and left-click to shoot it.',
    };
  }
  if (s.accuracy < 75) {
    return {
      area: 'aiming',
      text:
        `${s.misses} of ${s.shots} shots missed (${s.accuracy}% accuracy), and each miss cost ` +
        '50 points. Slow down a touch: land the crosshair on the target, then click. ' +
        'Speed comes once the clicks are clean.',
    };
  }
  if (s.accuracy >= 90 && s.perSecond < 1.6) {
    return {
      area: 'aiming',
      text:
        `Clean shooting (${s.accuracy}%), but ${s.perSecond.toFixed(2)} targets a second ` +
        'leaves points on the table. Push the pace: start moving to the next target the ' +
        'moment you click, and pick the closest one.',
    };
  }
  return {
    area: 'none',
    text:
      `${s.accuracy}% at ${s.perSecond.toFixed(2)} targets a second. Keep that balance; when ` +
      'it feels easy, try a harder difficulty for smaller targets.',
  };
}

/** A history record. Fields that only mean something in the top-down modes are zero. */
export function aimRecord(at: number, s: AimSummary): RunRecord {
  return {
    at,
    score: s.score,
    survived: true,
    attackSpeed: ATTACK_SPEED.default,
    extraEnemies: false,
    mode: 'aim',
    map: DEFAULT_MAP_ID,
    focus: s.accuracy,
    timeSurvived: s.time,
    kills: s.hits,
    accuracy: s.accuracy,
    kiteEfficiency: 0,
    uptime: 0,
    cancels: 0,
    damageTaken: 0,
    apm: 0,
  };
}
