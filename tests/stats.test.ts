import { describe, expect, it } from 'vitest';
import { RUN, RUN_TICKS, TICK_HZ, WINDUP_TICKS } from '../src/config';
import {
  applyCommand,
  createStats,
  resolveRightClick,
  stepSim,
  summarize,
  type Stats,
} from '../src/sim';
import { attack, dummy, move, quietState, runScript } from './helpers';

describe('summarize (pure math)', () => {
  it('computes accuracy, kite efficiency, uptime and APM like the prototype', () => {
    const st: Stats = {
      ...createStats(),
      clean: 9,
      nearMiss: 3,
      betweenAutoTicks: 300,
      betweenAutoMovingTicks: 225,
      shots: 18,
      actions: 120,
    };
    const sum = summarize(st, 30 * TICK_HZ);
    expect(sum.timeSurvived).toBe(30);
    expect(sum.accuracy).toBe(75);
    expect(sum.kiteEfficiency).toBe(75);
    expect(sum.uptime).toBe(67); // 18 × 1.111 s / 30 s
    expect(sum.apm).toBe(240);
  });

  it('caps uptime at 100 and time at the run length, and handles empty runs', () => {
    const st: Stats = { ...createStats(), shots: 500 };
    const sum = summarize(st, RUN_TICKS + 50);
    expect(sum.timeSurvived).toBe(RUN.duration);
    expect(sum.uptime).toBe(100);

    const empty = summarize(createStats(), 0);
    expect(empty.accuracy).toBe(0);
    expect(empty.kiteEfficiency).toBe(0);
    expect(empty.apm).toBe(0);
  });
});

describe('stats on a scripted run', () => {
  it('classifies right-clicks: on enemy, near-miss, clear miss', () => {
    const s = quietState();
    const e = dummy(s, 950, 450); // radius 18
    const onEnemy = resolveRightClick(s, e.x + 18 + 3, e.y, 0);
    const nearMiss = resolveRightClick(s, e.x + 18 + 20, e.y, 0);
    const clear = resolveRightClick(s, e.x + 18 + 40, e.y, 0);
    expect(onEnemy.type).toBe('attackTarget');
    expect(nearMiss).toMatchObject({ type: 'move', nearMiss: true, hold: true });
    expect(clear).toMatchObject({ type: 'move', nearMiss: false });

    for (const c of [onEnemy, nearMiss, clear]) applyCommand(s, c);
    expect(s.stats.clean).toBe(1);
    expect(s.stats.nearMiss).toBe(1);
    expect(s.stats.actions).toBe(3);
    expect(summarize(s.stats, TICK_HZ).accuracy).toBe(50);
  });

  it('counts between-autos time and moving time tick by tick', () => {
    const s = quietState();
    const p = s.player; // (800, 450)
    const e = dummy(s, 950, 450);

    // tick 1: attack → wind-up starts. Shot fires on tick 1 + 44 = 45.
    // tick 46: move away for 50 ticks (still in range afterwards).
    // tick 96: attack again → stand still until the next wind-up at tick 201.
    // tick 245: second shot fires.
    runScript(s, 245, {
      1: [attack(e)],
      46: [move(800, 150)],
      96: [attack(e)],
    });

    expect(s.stats.shots).toBe(2);
    expect(s.stats.cancels).toBe(0);
    // Ticks 45..200 (156) after the first shot, plus tick 245 after the second.
    expect(s.stats.betweenAutoTicks).toBe(200 - (1 + WINDUP_TICKS) + 1 + 1);
    // Moving on ticks 46..95.
    expect(s.stats.betweenAutoMovingTicks).toBe(50);
    expect(p.y).toBeLessThan(450);

    const sum = summarize(s.stats, s.tick);
    expect(sum.kiteEfficiency).toBe(Math.round((50 / 157) * 100));
    expect(sum.accuracy).toBe(100);
    expect(sum.apm).toBe(Math.round(3 / (245 / TICK_HZ / 60)));
  });

  it('a cancelled auto is counted and gives no shot', () => {
    const s = quietState();
    const e = dummy(s, 950, 450);
    runScript(s, 20, { 1: [attack(e)], 10: [move(800, 300)] });
    stepSim(s);
    expect(s.stats.cancels).toBe(1);
    expect(s.stats.shots).toBe(0);
    expect(s.stats.betweenAutoTicks).toBe(0);
  });
});
