// Picks one coaching tip for the results screen from the run's weakest area.
// Pure (no DOM), so the choice is unit-tested.

import { RUN } from './config';
import type { StatsSummary } from './sim';

export type CoachArea =
  | 'cancels'
  | 'accuracy'
  | 'kiting'
  | 'uptime'
  | 'dodging'
  | 'survival'
  | 'lasthit'
  | 'targeting'
  | 'aiming'
  | 'none';

export interface CoachTip {
  area: CoachArea;
  text: string;
}

/** Below this, nothing is weak enough to single out. */
const MIN_SEVERITY = 0.15;

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

interface Candidate {
  area: CoachArea;
  /** 0 = fine, 1 = the main thing to fix. */
  severity: number;
  text: string;
}

/**
 * Kiting and survival tip. `skirmish` (kiting mode) talks about swings instead of the
 * horde's lunges and bolts.
 */
export function coachingTip(s: StatsSummary, survived: boolean, skirmish = false): CoachTip {
  const candidates: Candidate[] = [];

  // Cancelled autos: share of attacks started that were thrown away.
  const started = s.shots + s.cancels;
  if (s.cancels >= 2 && started > 0) {
    candidates.push({
      area: 'cancels',
      severity: clamp01((s.cancels / started - 0.08) / 0.25),
      text:
        `You cancelled ${plural(s.cancels, 'auto', 'autos')}. Wait for the gold arc to finish ` +
        'before moving: the moment the shot leaves, you are free to walk.',
    });
  }

  // Target-click accuracy, once there are enough clicks to judge.
  if (s.targetClicks >= 5) {
    candidates.push({
      area: 'accuracy',
      severity: clamp01((85 - s.accuracy) / 50),
      text:
        `Only ${s.accuracy}% of your target clicks landed on an enemy. Aim for the middle ` +
        'of the circle rather than its edge, or use attack-move when enemies bunch up.',
    });
  }

  // Kite efficiency: standing still between autos.
  if (s.shots >= 3) {
    candidates.push({
      area: 'kiting',
      severity: clamp01((55 - s.kiteEfficiency) / 45),
      text:
        `You were moving for only ${s.kiteEfficiency}% of the time between autos. After each ` +
        'shot fires, step away from the closest enemy, then attack again when the bar under ' +
        'you fills.',
    });
  }

  // Attack uptime: running too much, or too far, to keep attacking.
  if (s.timeSurvived >= 10) {
    candidates.push({
      area: 'uptime',
      severity: clamp01((65 - s.uptime) / 50),
      text:
        `Your attack uptime was ${s.uptime}%. Stay close enough to shoot and re-target as ` +
        'soon as the bar under you fills, instead of running further than you need to.',
    });
  }

  // Dodging swings, lunges and bolts (survival: only with dashers and spitters).
  if (s.dodgeChances >= 4) {
    candidates.push({
      area: 'dodging',
      severity: clamp01(((skirmish ? 80 : 70) - s.dodged) / 50),
      text: skirmish
        ? `Only ${s.dodged}% of swings, lunges and bolts missed you. A red cone means a swing ` +
          'is coming: step back out of it the moment it appears (hold your auto), ' +
          'then shoot the fighter while it stands still recovering.'
        : `Only ${s.dodged}% of lunges and bolts missed you. Both fly in a straight line: when a ` +
          'dasher stops and shows its lane, or a spitter starts aiming, step sideways rather ' +
          'than straight back.',
    });
  }

  // Getting caught early outweighs everything else.
  if (!survived) {
    candidates.push({
      area: 'survival',
      severity: clamp01(0.3 + 0.7 * (1 - s.timeSurvived / RUN.duration)),
      text: skirmish
        ? `You went down after ${s.timeSurvived.toFixed(0)}s. Don't stand and trade: move ` +
          'as soon as a cone appears, and back toward open space so fighters reach you one ' +
          'at a time instead of together.'
        : `You were caught after ${s.timeSurvived.toFixed(0)}s. Kite toward open space, away ` +
          'from pillars and corners, and keep every enemy in front of you.',
    });
  }

  // Earlier candidates win ties. In kiting, getting hit by swings is the lesson that
  // matters most, so it goes first.
  if (skirmish) {
    const i = candidates.findIndex((c) => c.area === 'dodging');
    if (i > 0) candidates.unshift(...candidates.splice(i, 1));
  }
  let best: Candidate | null = null;
  for (const c of candidates) if (!best || c.severity > best.severity) best = c;
  if (best && best.severity >= MIN_SEVERITY) return { area: best.area, text: best.text };

  return {
    area: 'none',
    text: survived
      ? 'Clean run: few cancels, accurate clicks and steady kiting. Try a harder difficulty, or beat your best score.'
      : 'Solid mechanics. Keep moving between every auto to stay out of reach for the full minute.',
  };
}

/** Skillshot-dodge mode: how many shots got through, and whether you lasted. */
export function dodgeTip(s: StatsSummary, survived: boolean): CoachTip {
  if (!survived && s.timeSurvived < RUN.duration * 0.5) {
    return {
      area: 'survival',
      text:
        `You went down after ${s.timeSurvived.toFixed(0)}s. Don't wait for shots to come ` +
        'close: move as soon as a lane or circle appears, and keep a pillar between you and ' +
        'the casters when you can.',
    };
  }
  if (s.dodgeChances >= 5 && s.dodged < 80) {
    return {
      area: 'dodging',
      text:
        `${s.dodgeHits} of ${s.dodgeChances} shots hit you. Casters aim where you are heading, ` +
        'so change direction when a lane lights up instead of running in a straight line, ' +
        'and leave blast circles by the shortest way out.',
    };
  }
  if (s.apm > 0 && s.apm < 40) {
    return {
      area: 'dodging',
      text:
        `Only ${s.apm} move clicks a minute. Short, frequent clicks let you react to the ` +
        'next shot; one long walk across the arena is easy to predict.',
    };
  }
  return {
    area: 'none',
    text: survived
      ? `Clean dodging: ${s.dodged}% of shots missed you. Try a harder difficulty, where casters aim further ahead.`
      : 'Good dodging for most of the run. Keep moving in short steps to last the full minute.',
  };
}

/** Last-hitting mode: late shots, minions left alone, cancelled autos. */
export function lastHitTip(s: StatsSummary): CoachTip {
  const died = s.kills + s.missed;
  if (died >= 6 && s.lateShots >= 2 && s.lateShots >= s.missed * 0.4) {
    return {
      area: 'lasthit',
      text:
        `${plural(s.lateShots, 'minion', 'minions')} died while your shot was already on its ` +
        'way. The wind-up and the flight both take time, so start the auto a moment earlier: ' +
        'when the health bar is just above the white tick, not on it.',
    };
  }
  if (died >= 6 && s.csPercent < 75) {
    return {
      area: 'lasthit',
      text:
        `You missed ${plural(s.missed, 'minion', 'minions')} without a shot on the way. Watch ` +
        'the whole wave, not just one minion: ranged minions have less health and drop first, ' +
        'and a new wave arrives every 14 seconds.',
    };
  }
  if (s.cancels >= 3) {
    return {
      area: 'cancels',
      text:
        `You cancelled ${plural(s.cancels, 'auto', 'autos')} by switching targets or moving ` +
        'during the wind-up. Pick the minion first, then let the shot leave.',
    };
  }
  return {
    area: 'none',
    text:
      died > 0
        ? `Sharp last-hitting: ${s.csPercent}% of minions were yours. Try Hard, where they lose health faster.`
        : 'No minions died this run. Right-click a minion when its health bar reaches the white tick.',
  };
}

/**
 * Target-focus mode: wrong targets, then slow kills, then click accuracy.
 * `attackInterval` is the run's seconds between attacks.
 */
export function focusTip(s: StatsSummary, attackInterval: number): CoachTip {
  if (s.wrongTargets >= 3 && s.rightTarget < 85) {
    return {
      area: 'targeting',
      text:
        `${plural(s.wrongTargets, 'attack order', 'attack orders')} went to the wrong unit. ` +
        'Hover before you click: the pointer and the thin ring show what a click will hit. ' +
        'The marked unit is drawn on top, so click any part of it you can see.',
    };
  }
  // Three shots need two full attack intervals plus a wind-up; allow a second to react.
  const par = attackInterval * 2.4 + 1;
  if (s.marks >= 3 && s.markTime > par + 1) {
    return {
      area: 'targeting',
      text:
        `Each mark took ${s.markTime.toFixed(1)}s to kill; about ${par.toFixed(1)}s is possible. ` +
        'Look for the new crown the moment the old one dies, and keep the group inside your ' +
        'range circle as it drifts.',
    };
  }
  if (s.targetClicks >= 5 && s.accuracy < 80) {
    return {
      area: 'accuracy',
      text:
        `Only ${s.accuracy}% of your target clicks landed on a unit. Aim for the middle of ` +
        'the crown rather than the edge of the stack.',
    };
  }
  return {
    area: 'none',
    text:
      s.marks > 0
        ? `Clean focus: ${s.marks} marks at ${s.markTime.toFixed(1)}s each. Try Hard, with a bigger, faster group.`
        : 'No marks killed yet. Right-click the unit with the crown and keep it in range.',
  };
}
