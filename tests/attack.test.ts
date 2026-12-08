import { describe, expect, it } from 'vitest';
import { ATTACK_INTERVAL_TICKS, DT, PLAYER, WINDUP_TICKS, attackTiming } from '../src/config';
import { inAttackRange, stepSim } from '../src/sim';
import { attack, dummy, events, move, quietState, runTicks } from './helpers';

describe('wind-up and cancelling', () => {
  it('moving during the wind-up cancels the auto and resets the attack timer', () => {
    const s = quietState();
    const p = s.player;
    const e = dummy(s, p.x + 200, p.y);

    stepSim(s, [attack(e)]);
    expect(p.windupTicks).toBe(WINDUP_TICKS);
    expect(p.cooldownTicks).toBe(ATTACK_INTERVAL_TICKS);

    runTicks(s, 10);
    expect(p.windupTicks).toBeGreaterThan(0);

    stepSim(s, [move(p.x, p.y + 100)]);
    expect(s.stats.cancels).toBe(1);
    expect(s.stats.shots).toBe(0);
    expect(p.windupTicks).toBe(0);
    expect(p.cooldownTicks).toBe(0);
    expect(events(s).some((ev) => ev.type === 'cancel')).toBe(true);
  });

  it('moving after the projectile fires does not cancel', () => {
    const s = quietState();
    const p = s.player;
    const e = dummy(s, p.x + 200, p.y);

    stepSim(s, [attack(e)]);
    while (s.stats.shots === 0) stepSim(s);
    expect(p.windupTicks).toBe(0);

    const cooldownBefore = p.cooldownTicks;
    stepSim(s, [move(p.x, p.y + 100)]);
    expect(s.stats.cancels).toBe(0);
    expect(s.stats.shots).toBe(1);
    // The attack timer keeps running: moving between autos is free.
    expect(p.cooldownTicks).toBe(cooldownBefore - 1);
    expect(events(s).some((ev) => ev.type === 'cancel')).toBe(false);
  });

  it('re-targeting the same enemy during the wind-up does not cancel', () => {
    const s = quietState();
    const e = dummy(s, s.player.x + 200, s.player.y);
    stepSim(s, [attack(e)]);
    runTicks(s, 5);
    stepSim(s, [attack(e)]);
    expect(s.stats.cancels).toBe(0);
    expect(s.player.windupTicks).toBeGreaterThan(0);
  });

  it('fires exactly one wind-up after the wind-up starts', () => {
    const s = quietState();
    const e = dummy(s, s.player.x + 200, s.player.y);
    stepSim(s, [attack(e)]);
    const start = s.tick;
    while (s.stats.shots === 0) stepSim(s);
    expect(s.tick - start).toBe(WINDUP_TICKS);
  });
});

describe('attack timer', () => {
  it('two consecutive autos are exactly one interval apart when standing still', () => {
    const s = quietState();
    const e = dummy(s, s.player.x + 200, s.player.y);
    const fireTicks: number[] = [];

    stepSim(s, [attack(e)]);
    for (let i = 0; i < ATTACK_INTERVAL_TICKS * 5; i++) {
      stepSim(s);
      for (const ev of events(s)) if (ev.type === 'fire') fireTicks.push(ev.tick);
      s.eventCount = 0;
    }

    expect(fireTicks.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < fireTicks.length; i++) {
      const gap = fireTicks[i] - fireTicks[i - 1];
      expect(gap).toBe(ATTACK_INTERVAL_TICKS);
      expect(gap * DT).toBeCloseTo(1 / PLAYER.attackSpeed, 9);
    }
  });
});

describe('attack speed setting', () => {
  it('keeps the prototype timing at the default 0.9 attacks per second', () => {
    expect(attackTiming(0.9)).toEqual({
      attackSpeed: 0.9,
      intervalTicks: 200,
      windupTicks: 44,
      interval: 200 / 180,
    });
  });

  it('scales the interval and the 22% wind-up with attack speed', () => {
    const t = attackTiming(2);
    expect(t.intervalTicks).toBe(90);
    expect(t.windupTicks).toBe(20);
    expect(attackTiming(2.5).windupTicks).toBe(16);
  });

  it('fires at the chosen rate in the simulation', () => {
    const s = quietState(1, 2);
    const e = dummy(s, s.player.x + 200, s.player.y);
    const fireTicks: number[] = [];
    stepSim(s, [attack(e)]);
    for (let i = 0; i < 90 * 5; i++) {
      stepSim(s);
      for (const ev of events(s)) if (ev.type === 'fire') fireTicks.push(ev.tick);
      s.eventCount = 0;
    }
    expect(fireTicks.length).toBeGreaterThanOrEqual(4);
    for (let i = 1; i < fireTicks.length; i++) expect(fireTicks[i] - fireTicks[i - 1]).toBe(90);
    // The attack command lands on tick 1; the 20-tick wind-up then fires on tick 21.
    expect(fireTicks[0]).toBe(1 + 20);
  });
});

describe('range check', () => {
  it("is measured to the enemy's edge, not its centre", () => {
    const s = quietState();
    const p = s.player;
    const grunt = dummy(s, p.x + PLAYER.range + 18 - 0.1, p.y); // radius 18
    expect(inAttackRange(p, grunt)).toBe(true);
    grunt.x = p.x + PLAYER.range + 18 + 0.1;
    expect(inAttackRange(p, grunt)).toBe(false);

    // A tank (radius 26) at 285 units is in range even though a grunt there is not.
    const tank = dummy(s, p.x, p.y - 285, 'tank');
    expect(inAttackRange(p, tank)).toBe(true);
    grunt.x = p.x + 285;
    expect(inAttackRange(p, grunt)).toBe(false);
  });

  it('walks toward a target just out of range and winds up on one just inside', () => {
    const out = quietState();
    const eo = dummy(out, out.player.x + PLAYER.range + 18 + 0.5, out.player.y);
    const x0 = out.player.x;
    stepSim(out, [attack(eo)]);
    expect(out.player.windupTicks).toBe(0);
    expect(out.player.x).toBeGreaterThan(x0);

    const inn = quietState();
    const ei = dummy(inn, inn.player.x + PLAYER.range + 18 - 0.5, inn.player.y);
    const x1 = inn.player.x;
    stepSim(inn, [attack(ei)]);
    expect(inn.player.windupTicks).toBe(WINDUP_TICKS);
    expect(inn.player.x).toBe(x1);
  });
});
