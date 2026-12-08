// Per-difficulty run history: pure data and validation (no DOM). Loading and
// saving live in ui/storage.ts.

import { ATTACK_SPEED, DIFFICULTIES, type DifficultyKey } from './config';
import type { StatsSummary } from './sim';

/** Runs kept per difficulty. */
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
  timeSurvived: number;
  kills: number;
  accuracy: number;
  kiteEfficiency: number;
  uptime: number;
  cancels: number;
  damageTaken: number;
  apm: number;
}

export type History = Partial<Record<DifficultyKey, RunRecord[]>>;

export function makeRecord(
  at: number,
  score: number,
  survived: boolean,
  s: StatsSummary,
  attackSpeed: number,
  extraEnemies: boolean,
): RunRecord {
  return {
    at,
    score,
    survived,
    attackSpeed,
    extraEnemies,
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

/** Returns a new history with `run` appended, keeping the newest HISTORY_LIMIT runs. */
export function addRun(history: History, difficulty: DifficultyKey, run: RunRecord): History {
  const runs = [...(history[difficulty] ?? []), run].slice(-HISTORY_LIMIT);
  return { ...history, [difficulty]: runs };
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

function sanitizeRun(raw: unknown): RunRecord | null {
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
  return { ...(r as unknown as RunRecord), attackSpeed, extraEnemies };
}

/** Builds a valid history from anything (e.g. parsed localStorage), dropping bad entries. */
export function sanitizeHistory(raw: unknown): History {
  const out: History = {};
  if (typeof raw !== 'object' || raw === null) return out;
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(DIFFICULTIES) as DifficultyKey[]) {
    const list = r[key];
    if (!Array.isArray(list)) continue;
    const runs = list.map(sanitizeRun).filter((x): x is RunRecord => x !== null);
    if (runs.length > 0) out[key] = runs.slice(-HISTORY_LIMIT);
  }
  return out;
}
