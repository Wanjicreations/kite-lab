// Run history per mode and difficulty: pure data and validation (no DOM). Loading
// and saving live in ui/storage.ts. Runs are filed under historyKey(mode, difficulty).

import { ATTACK_SPEED, DIFFICULTIES, type DifficultyKey } from './config';
import { DEFAULT_MAP_ID, isMapId } from './maps';
import { MODE_LIST, historyKey, isModeKey, type ModeKey } from './modes';
import type { StatsSummary } from './sim';

/** Runs kept per mode and difficulty. */
export const HISTORY_LIMIT = 20;

export interface RunRecord {
  /** When the run ended (ms since epoch). */
  at: number;
  score: number;
  survived: boolean;
  /** Attacks per second used for the run (runs saved before this existed: the default). */
  attackSpeed: number;
  /** Dashers and spitters were on (runs saved before they existed: false). */
  extraEnemies: boolean;
  /** Training mode (runs saved before modes existed: survival, the original horde). */
  mode: ModeKey;
  /** Map id (runs saved before maps existed: the arena). */
  map: string;
  /** The mode's headline percentage (kiting and survival: kite efficiency). */
  focus: number;
  timeSurvived: number;
  kills: number;
  accuracy: number;
  kiteEfficiency: number;
  uptime: number;
  cancels: number;
  damageTaken: number;
  apm: number;
}

/** Keyed by historyKey(mode, difficulty). */
export type History = Partial<Record<string, RunRecord[]>>;

export interface RunInfo {
  at: number;
  score: number;
  survived: boolean;
  attackSpeed: number;
  extraEnemies: boolean;
  mode: ModeKey;
  map: string;
  focus: number;
}

export function makeRecord(info: RunInfo, s: StatsSummary): RunRecord {
  return {
    ...info,
    timeSurvived: s.timeSurvived,
    kills: s.kills,
    accuracy: s.accuracy,
    kiteEfficiency: s.kiteEfficiency,
    uptime: s.uptime,
    cancels: s.cancels,
    damageTaken: s.damageTaken,
    apm: s.apm,
  };
}

/** Returns a new history with `run` appended under `key`, keeping the newest HISTORY_LIMIT. */
export function addRun(history: History, key: string, run: RunRecord): History {
  const runs = [...(history[key] ?? []), run].slice(-HISTORY_LIMIT);
  return { ...history, [key]: runs };
}

/** Every key a run can be filed under. */
export function allHistoryKeys(): string[] {
  const keys: string[] = [];
  for (const mode of MODE_LIST) {
    for (const d of Object.keys(DIFFICULTIES) as DifficultyKey[]) keys.push(historyKey(mode, d));
  }
  return keys;
}

export interface Trend {
  current: number;
  /** Mean of the runs before the current one, or null if this is the first. */
  previousAverage: number | null;
}

/** The latest value and the average of the ones before it. */
export function trendOf(values: readonly number[]): Trend | null {
  if (values.length === 0) return null;
  const current = values[values.length - 1];
  const prev = values.slice(0, -1);
  const previousAverage = prev.length > 0 ? prev.reduce((a, b) => a + b, 0) / prev.length : null;
  return { current, previousAverage };
}

const NUMBER_FIELDS = [
  'at',
  'score',
  'timeSurvived',
  'kills',
  'accuracy',
  'kiteEfficiency',
  'uptime',
  'cancels',
  'damageTaken',
  'apm',
] as const;

function sanitizeRun(raw: unknown, survival: boolean): RunRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  for (const f of NUMBER_FIELDS) {
    if (typeof r[f] !== 'number' || !Number.isFinite(r[f])) return null;
  }
  if (typeof r.survived !== 'boolean') return null;
  const attackSpeed =
    typeof r.attackSpeed === 'number' && Number.isFinite(r.attackSpeed)
      ? r.attackSpeed
      : ATTACK_SPEED.default;
  const extraEnemies = typeof r.extraEnemies === 'boolean' ? r.extraEnemies : false;
  // Plain difficulty keys hold survival runs, including ones saved as 'kite' before the
  // horde was renamed Survival.
  const mode = survival ? 'survival' : isModeKey(r.mode) ? r.mode : 'kite';
  const map = isMapId(r.map) ? r.map : DEFAULT_MAP_ID;
  const focus =
    typeof r.focus === 'number' && Number.isFinite(r.focus)
      ? r.focus
      : (r.kiteEfficiency as number);
  return { ...(r as unknown as RunRecord), attackSpeed, extraEnemies, mode, map, focus };
}

/** Builds a valid history from anything (e.g. parsed localStorage), dropping bad entries. */
export function sanitizeHistory(raw: unknown): History {
  const out: History = {};
  if (typeof raw !== 'object' || raw === null) return out;
  const r = raw as Record<string, unknown>;
  for (const key of allHistoryKeys()) {
    const list = r[key];
    if (!Array.isArray(list)) continue;
    const survival = key in DIFFICULTIES;
    const runs = list
      .map((run) => sanitizeRun(run, survival))
      .filter((x): x is RunRecord => x !== null);
    if (runs.length > 0) out[key] = runs.slice(-HISTORY_LIMIT);
  }
  return out;
}
