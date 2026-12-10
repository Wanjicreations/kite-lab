// Training modes: what each one is called, how it is described in the menu, and
// how its runs are filed in the history. Pure data (no DOM).

import type { DifficultyKey } from './config';

export type ModeKey = 'kite' | 'survival' | 'lasthit' | 'dodge' | 'target' | 'aim';

/** Modes played in the top-down arena (everything but first-person aim). */
export type SimModeKey = Exclude<ModeKey, 'aim'>;

export interface ModeDef {
  readonly key: ModeKey;
  readonly name: string;
  /** One or two sentences for the menu. */
  readonly blurb: string;
  /** The player can be hurt and caught (shows the HP bar, "Survived" / "caught" titles). */
  readonly hasHp: boolean;
  /** The player auto-attacks (shows the range circle, attack timer and wind-up tip). */
  readonly attacks: boolean;
  /** The headline percentage shown in the results trend, e.g. kite efficiency. */
  readonly focusLabel: string;
}

export const MODES: Readonly<Record<ModeKey, ModeDef>> = {
  kite: {
    key: 'kite',
    name: 'Kiting',
    blurb:
      'A few tough fighters come at you from the far side. They hit hard but must stop and ' +
      'swing first: step out of the red cone, then punish the miss. Shoot, step, shoot. ' +
      'Later waves bring divers that lunge and a ranged poker. Survive 60 seconds.',
    hasHp: true,
    attacks: true,
    focusLabel: 'Kite efficiency',
  },
  survival: {
    key: 'survival',
    name: 'Survival',
    blurb:
      'A horde pours in from every side and hurts on touch. Auto-attack, keep moving and ' +
      'last 60 seconds. You will be swarmed: this is about staying alive, not clean kiting.',
    hasHp: true,
    attacks: true,
    focusLabel: 'Kite efficiency',
  },
  lasthit: {
    key: 'lasthit',
    name: 'Last-hitting',
    blurb:
      'Minion waves walk in and trade blows with an unseen allied wave. Land the killing ' +
      'blow with your auto to earn the gold. Shots that kill early still help, but only ' +
      'the last hit pays. The white tick on a health bar marks one shot.',
    hasHp: false,
    attacks: true,
    focusLabel: 'CS',
  },
  dodge: {
    key: 'dodge',
    name: 'Skillshot dodge',
    blurb:
      'Casters on the edge of the arena fire line skillshots and drop ground blasts. Watch ' +
      'the warnings and step out of the way; pillars block shots. Survive 60 seconds.',
    hasHp: true,
    attacks: false,
    focusLabel: 'Dodged',
  },
  target: {
    key: 'target',
    name: 'Target focus',
    blurb:
      'A tight group of units shuffles around the arena. Kill the marked one (gold, with a ' +
      'crown), then the next. Every attack order on the wrong unit costs 50 points: hover ' +
      'first, then click.',
    hasHp: false,
    attacks: true,
    focusLabel: 'Right target',
  },
  aim: {
    key: 'aim',
    name: 'Aim (first-person)',
    blurb:
      'A first-person aim drill. Three spheres sit on the far wall: turn with the mouse and ' +
      'left-click to shoot them. Each hit is +100 and brings a new one; each miss is -50. ' +
      'Set your mouse sensitivity in Settings. Esc pauses.',
    hasHp: false,
    attacks: false,
    focusLabel: 'Accuracy',
  },
};

/** Modes in menu order. */
export const MODE_LIST: readonly ModeKey[] = [
  'kite',
  'lasthit',
  'dodge',
  'target',
  'survival',
  'aim',
];

export const DEFAULT_MODE: ModeKey = 'kite';

export const isModeKey = (v: unknown): v is ModeKey =>
  typeof v === 'string' && (MODE_LIST as readonly string[]).includes(v);

/**
 * Where a run is filed in the history and best scores. Survival (the horde that used
 * to be the kiting mode) keeps the plain difficulty key it always used, so existing
 * history and bests stay with it.
 */
export function historyKey(mode: ModeKey, difficulty: DifficultyKey): string {
  return mode === 'survival' ? difficulty : `${mode}:${difficulty}`;
}
