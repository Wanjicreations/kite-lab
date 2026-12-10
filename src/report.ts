// What the results screen shows for each mode: the stat tiles, the headline
// percentage tracked in the history, and the coaching tip. Pure (no DOM).

import { coachingTip, dodgeTip, focusTip, lastHitTip, type CoachTip } from './coach';
import type { SimModeKey } from './modes';
import type { StatsSummary } from './sim';

export interface Tile {
  value: string | number;
  label: string;
  hint?: string;
}

/** The mode's headline percentage, stored with each run for the trend chart. */
export function focusOf(mode: SimModeKey, s: StatsSummary): number {
  switch (mode) {
    case 'kite':
    case 'survival':
      return s.kiteEfficiency;
    case 'lasthit':
      return s.csPercent;
    case 'dodge':
      return s.dodged;
    case 'target':
      return s.rightTarget;
  }
}

/** Stat tiles below the score, in display order. */
export function resultTiles(mode: SimModeKey, s: StatsSummary): Tile[] {
  switch (mode) {
    case 'kite':
      return [
        { value: s.kills, label: 'Kills' },
        { value: `${s.timeSurvived.toFixed(1)}s`, label: 'Survived' },
        {
          value: s.dodgeChances > 0 ? `${s.dodged}%` : '-',
          label: 'Dodged',
          hint: `Swings, lunges and bolts that missed you (${s.dodgeChances})`,
        },
        {
          value: `${s.kiteEfficiency}%`,
          label: 'Kite efficiency',
          hint: 'Time spent moving between autos',
        },
        { value: `${s.uptime}%`, label: 'Attack uptime', hint: 'How close you got to max DPS' },
        { value: s.damageTaken, label: 'Damage taken' },
        { value: s.cancels, label: 'Cancelled autos', hint: 'Moved during wind-up' },
        {
          value: `${s.accuracy}%`,
          label: 'Target-click accuracy',
          hint: 'Right-clicks on enemies vs. near-misses',
        },
      ];
    case 'survival':
      return [
        { value: s.kills, label: 'Kills' },
        { value: `${s.timeSurvived.toFixed(1)}s`, label: 'Survived' },
        {
          value: `${s.accuracy}%`,
          label: 'Target-click accuracy',
          hint: 'Right-clicks on enemies vs. near-misses',
        },
        {
          value: `${s.kiteEfficiency}%`,
          label: 'Kite efficiency',
          hint: 'Time spent moving between autos',
        },
        { value: `${s.uptime}%`, label: 'Attack uptime', hint: 'How close you got to max DPS' },
        { value: s.cancels, label: 'Cancelled autos', hint: 'Moved during wind-up' },
        { value: s.damageTaken, label: 'Damage taken' },
        { value: s.apm, label: 'APM' },
        ...(s.dodgeChances > 0
          ? [
              {
                value: `${s.dodged}%`,
                label: 'Dodged',
                hint: `Lunges and bolts that missed you (${s.dodgeChances})`,
              },
            ]
          : []),
      ];
    case 'lasthit':
      return [
        { value: `${s.csPercent}%`, label: 'CS', hint: 'Last hits out of minions that died' },
        { value: s.kills, label: 'Last hits' },
        { value: s.missed, label: 'Missed', hint: 'Died to the allied wave' },
        {
          value: s.lateShots,
          label: 'Too late',
          hint: 'Missed with your shot already on the way',
        },
        {
          value: `${s.accuracy}%`,
          label: 'Target-click accuracy',
          hint: 'Right-clicks on minions vs. near-misses',
        },
        { value: s.cancels, label: 'Cancelled autos', hint: 'Moved or re-targeted during wind-up' },
      ];
    case 'dodge':
      return [
        {
          value: `${s.dodged}%`,
          label: 'Dodged',
          hint: 'Skillshots and blasts that missed you',
        },
        { value: `${s.timeSurvived.toFixed(1)}s`, label: 'Survived' },
        { value: s.dodgeChances - s.dodgeHits, label: 'Shots dodged' },
        { value: s.dodgeHits, label: 'Hits taken' },
        { value: s.damageTaken, label: 'Damage taken' },
        { value: s.apm, label: 'APM', hint: 'Move clicks per minute' },
      ];
    case 'target':
      return [
        {
          value: `${s.rightTarget}%`,
          label: 'Right target',
          hint: 'Attack orders on the marked unit',
        },
        { value: s.marks, label: 'Marks killed' },
        { value: s.wrongTargets, label: 'Wrong targets', hint: '-50 each' },
        {
          value: s.marks > 0 ? `${s.markTime.toFixed(1)}s` : '-',
          label: 'Time per mark',
          hint: 'From the mark appearing to its death',
        },
        {
          value: `${s.accuracy}%`,
          label: 'Target-click accuracy',
          hint: 'Right-clicks on units vs. near-misses',
        },
        { value: s.cancels, label: 'Cancelled autos', hint: 'Moved or re-targeted during wind-up' },
      ];
  }
}

/** `attackInterval` is the run's seconds between attacks (target focus judges kill times by it). */
export function modeTip(
  mode: SimModeKey,
  s: StatsSummary,
  survived: boolean,
  attackInterval: number,
): CoachTip {
  switch (mode) {
    case 'kite':
      return coachingTip(s, survived, true);
    case 'survival':
      return coachingTip(s, survived);
    case 'lasthit':
      return lastHitTip(s);
    case 'dodge':
      return dodgeTip(s, survived);
    case 'target':
      return focusTip(s, attackInterval);
  }
}
