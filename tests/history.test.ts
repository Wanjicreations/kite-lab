import { describe, expect, it } from 'vitest';
import { HISTORY_LIMIT, addRun, sanitizeHistory, trendOf, type RunRecord } from '../src/history';
import { historyKey } from '../src/modes';

const run = (score: number, kite = 50): RunRecord => ({
  at: 1,
  score,
  survived: true,
  attackSpeed: 0.9,
  extraEnemies: true,
  mode: 'kite',
  map: 'arena',
  focus: kite,
  timeSurvived: 60,
  kills: 10,
  accuracy: 80,
  kiteEfficiency: kite,
  uptime: 70,
  cancels: 1,
  damageTaken: 24,
  apm: 90,
});

describe('run history', () => {
  it('keeps the newest 20 runs per difficulty, separately', () => {
    let h = {};
    for (let i = 1; i <= 25; i++) h = addRun(h, 'hard', run(i));
    h = addRun(h, 'easy', run(999));
    const hard = sanitizeHistory(h).hard ?? [];
    expect(hard.length).toBe(HISTORY_LIMIT);
    expect(hard[0].score).toBe(6);
    expect(hard[HISTORY_LIMIT - 1].score).toBe(25);
    expect(sanitizeHistory(h).easy?.map((r) => r.score)).toEqual([999]);
  });

  it('does not mutate the previous history', () => {
    const h0 = addRun({}, 'normal', run(1));
    addRun(h0, 'normal', run(2));
    expect(h0.normal?.length).toBe(1);
  });

  it('trend: current value against the average of earlier runs', () => {
    expect(trendOf([])).toBeNull();
    expect(trendOf([40])).toEqual({ current: 40, previousAverage: null });
    expect(trendOf([40, 60, 80])).toEqual({ current: 80, previousAverage: 50 });
  });

  it('drops malformed stored data', () => {
    expect(sanitizeHistory(null)).toEqual({});
    expect(sanitizeHistory({ normal: 'x', bogus: [run(1)] })).toEqual({});
    const bad = { ...run(5), score: 'lots' };
    const h = sanitizeHistory({ normal: [run(1), bad, null, run(2)] });
    expect(h.normal?.map((r) => r.score)).toEqual([1, 2]);
  });
});

describe('attack speed in history', () => {
  it('fills in the default for runs saved before attack speed was recorded', () => {
    const { attackSpeed: _, ...old } = run(5);
    void _;
    const h = sanitizeHistory({ normal: [old, { ...run(6), attackSpeed: 1.5 }] });
    expect(h.normal?.map((r) => r.attackSpeed)).toEqual([0.9, 1.5]);
  });

  it('marks runs saved before dashers and spitters existed as classic', () => {
    const { extraEnemies: _, ...old } = run(5);
    void _;
    const h = sanitizeHistory({ normal: [old, run(6)] });
    expect(h.normal?.map((r) => r.extraEnemies)).toEqual([false, true]);
  });
});

describe('modes and maps in history', () => {
  it('fills in survival, the arena and kite efficiency for runs saved before modes', () => {
    const { mode: _m, map: _p, focus: _f, ...old } = run(5, 42);
    void _m;
    void _p;
    void _f;
    const h = sanitizeHistory({ normal: [old] });
    expect(h.normal?.[0]).toMatchObject({ mode: 'survival', map: 'arena', focus: 42 });
  });

  it('files horde runs saved as "kite" under Survival, and keeps new kiting runs apart', () => {
    const h = sanitizeHistory({ normal: [run(5, 42)], 'kite:normal': [run(7, 60)] });
    expect(h.normal?.[0].mode).toBe('survival');
    expect(h['kite:normal']?.[0].mode).toBe('kite');
    expect(historyKey('survival', 'hard')).toBe('hard');
    expect(historyKey('kite', 'hard')).toBe('kite:hard');
  });

  it('keeps aim runs under their own keys', () => {
    const h = sanitizeHistory({ 'aim:hard': [{ ...run(3000, 91), mode: 'aim' }] });
    expect(historyKey('aim', 'hard')).toBe('aim:hard');
    expect(h['aim:hard']?.[0].mode).toBe('aim');
    expect(h['aim:hard']?.[0].focus).toBe(91);
  });

  it('falls back to the arena for an unknown map id', () => {
    const h = sanitizeHistory({ normal: [{ ...run(5), map: 'gone' }] });
    expect(h.normal?.[0].map).toBe('arena');
  });
});
