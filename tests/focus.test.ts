import { describe, expect, it } from 'vitest';
import { CLICK, ENEMY_TYPES, RUN_TICKS, TARGET, secondsToTicks } from '../src/config';
import {
  createState,
  enemyAt,
  resolveRightClick,
  stepSim,
  summarize,
  type Enemy,
  type SimState,
} from '../src/sim';
import { attack, events, runTicks } from './helpers';

const focusState = (difficulty: 'easy' | 'normal' | 'hard' = 'normal'): SimState => {
  const s = createState({ seed: 3, mode: 'target', difficulty });
  stepSim(s);
  return s;
};

const mark = (s: SimState): Enemy => {
  const m = s.enemies.find((e) => !e.dead && e.kind === 'priority');
  if (!m) throw new Error('no mark');
  return m;
};

/** Attacks `e` and runs until it dies (or 6 s pass). */
function kill(s: SimState, e: Enemy): void {
  stepSim(s, [attack(e)]);
  for (let i = 0; i < secondsToTicks(6) && !e.dead; i++) stepSim(s, [attack(e)]);
}

describe('target focus', () => {
  it('builds a group of the difficulty’s size with exactly one mark', () => {
    for (const d of ['easy', 'normal', 'hard'] as const) {
      const s = focusState(d);
      expect(s.enemies.length).toBe(TARGET.groupSize[d]);
      expect(s.enemies.filter((e) => e.kind === 'priority').length).toBe(1);
      expect(events(s).some((ev) => ev.type === 'newMark')).toBe(true);
    }
  });

  it('the units overlap, and a click on the mark picks it even where they do', () => {
    const s = focusState('hard');
    runTicks(s, secondsToTicks(2));
    const m = mark(s);
    const overlapping = s.enemies.filter(
      (e) => e !== m && Math.hypot(e.x - m.x, e.y - m.y) < e.radius + m.radius,
    );
    expect(overlapping.length).toBeGreaterThan(0);
    // A point inside both the mark and a neighbour, nearer the neighbour's centre.
    const o = overlapping[0];
    const k = 0.5 + (m.radius - Math.hypot(o.x - m.x, o.y - m.y) / 2) / (2 * m.radius);
    const x = m.x + (o.x - m.x) * Math.min(0.9, k);
    const y = m.y + (o.y - m.y) * Math.min(0.9, k);
    expect(enemyAt(s, x, y, CLICK.targetTolerance)).toBe(m);
    expect(resolveRightClick(s, x, y, 0)).toMatchObject({ type: 'attackTarget', targetId: m.id });
  });

  it('killing the mark scores and moves the mark to a fresh group', () => {
    const s = focusState();
    const m = mark(s);
    kill(s, m);
    expect(m.dead).toBe(true);
    expect(s.score).toBe(ENEMY_TYPES.priority.score);
    stepSim(s);
    expect(s.stats.marks).toBe(1);
    expect(s.enemies.filter((e) => !e.dead).length).toBe(TARGET.groupSize.normal);
    expect(mark(s)).not.toBe(m);
    expect(s.stats.rightTargets).toBe(1);
    expect(summarize(s.stats, s.tick).markTime).toBeGreaterThan(0);
  });

  it('attacking an unmarked unit costs score once per switch', () => {
    const s = focusState();
    s.score = 120;
    const decoy = s.enemies.find((e) => e.kind === 'decoy');
    if (!decoy) throw new Error('no decoy');
    stepSim(s, [attack(decoy)]);
    stepSim(s, [attack(decoy)]); // the same order again is not a new mistake
    expect(s.stats.wrongTargets).toBe(1);
    expect(s.score).toBe(120 - TARGET.wrongPenalty);
    s.score = 10;
    stepSim(s, [attack(mark(s))]);
    const other = s.enemies.find((e) => e.kind === 'decoy' && e !== decoy);
    if (!other) throw new Error('no decoy');
    stepSim(s, [attack(other)]);
    expect(s.score).toBe(0); // never negative
    expect(summarize(s.stats, s.tick).rightTarget).toBe(33);
  });

  it('the group drifts around the arena and stays inside it', () => {
    const s = focusState();
    const start = { x: s.group.x, y: s.group.y };
    const b = s.map.bounds;
    let far = 0;
    for (let i = 0; i < RUN_TICKS - 2; i++) {
      stepSim(s);
      far = Math.max(far, Math.hypot(s.group.x - start.x, s.group.y - start.y));
      for (const e of s.enemies) {
        expect(e.x).toBeGreaterThanOrEqual(b.x);
        expect(e.x).toBeLessThanOrEqual(b.x + b.w);
      }
    }
    // The player stands still here, so the group roams the side it started on.
    expect(far).toBeGreaterThan(200);
    expect(s.status).toBe('running');
    runTicks(s, 5);
    expect(s.status).toBe('won');
    expect(s.survivalBonus).toBe(0);
  });
});
