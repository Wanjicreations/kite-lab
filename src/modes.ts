// Training modes: what each one is called, how it is described in the menu, and
// how its runs are filed in the history. Pure data (no DOM).

import type { DifficultyKey } from './config';

export type ModeKey = 'kite';

export interface ModeDef {
  readonly key: ModeKey;
  readonly name: string;
  /** One or two sentences for the menu. */
  readonly blurb: string;
  /** The player can be hurt and caught (shows the HP bar, "Survived" / "caught" titles). */
  readonly hasHp: boolean;
  /** The headline percentage shown in the results trend, e.g. kite efficiency. */
  readonly focusLabel: string;
}

export const MODES: Readonly<Record<ModeKey, ModeDef>> = {
  kite: {
    key: 'kite',
    name: 'Kiting',
    blurb:
      'Enemies chase you. Auto-attack them, then move between autos so they never reach you. ' +
      'Survive 60 seconds and score as high as you can.',
    hasHp: true,
    focusLabel: 'Kite efficiency',
  },
};

/** Modes in menu order. */
export const MODE_LIST: readonly ModeKey[] = ['kite'];

export const DEFAULT_MODE: ModeKey = 'kite';

export const isModeKey = (v: unknown): v is ModeKey =>
  typeof v === 'string' && (MODE_LIST as readonly string[]).includes(v);

/**
 * Where a run is filed in the history and best scores. Kiting keeps the plain
 * difficulty key it always used, so existing history and bests carry over.
 */
export function historyKey(mode: ModeKey, difficulty: DifficultyKey): string {
  return mode === 'kite' ? difficulty : `${mode}:${difficulty}`;
}
