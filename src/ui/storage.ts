// localStorage wrappers. Storage can throw (private mode, quota, disabled), so
// every access is guarded and falls back to defaults.

import type { DifficultyKey } from '../config';
import { sanitizeSettings, type Settings } from '../settings';

const BEST_KEY = 'kitelab_best';

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable: ignore */
  }
}

export type BestScores = Partial<Record<DifficultyKey, number>>;

export const loadBest = (): BestScores => loadJson<BestScores>(BEST_KEY, {});
export const saveBest = (best: BestScores): void => saveJson(BEST_KEY, best);

const SETTINGS_KEY = 'kitelab_settings';

export const loadSettings = (): Settings => sanitizeSettings(loadJson<unknown>(SETTINGS_KEY, null));
export const saveSettings = (s: Settings): void => saveJson(SETTINGS_KEY, s);
