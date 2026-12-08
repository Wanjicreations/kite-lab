import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config';
import { stepSim } from '../src/sim';
import { attackMove, distance, dummy, events, quietState } from './helpers';

describe('attack-move', () => {
  it('picks the in-range enemy closest to the cursor, ignoring out-of-range ones', () => {
    const s = quietState();
    const p = s.player; // (800, 450)
    const a = dummy(s, 950, 450); // in range, far from cursor
    const b = dummy(s, 800, 690); // in range, near cursor
    const c = dummy(s, 800, 822); // closest to cursor but out of range
    expect(distance(p, c)).toBeGreaterThan(PLAYER.range + c.radius);

    stepSim(s, [attackMove(800, 780)]);
    expect(p.target).toBe(b);
    expect(p.target).not.toBe(a);
    expect(p.hasDest).toBe(false);
    expect(events(s).some((ev) => ev.type === 'attackOrder')).toBe(true);
  });

  it('with nothing in range, walks and auto-acquires the first enemy that comes into range', () => {
    const s = quietState();
    const p = s.player;
    const e = dummy(s, 1400, 450);

    stepSim(s, [attackMove(1500, 450)]);
    expect(p.target).toBeNull();
    expect(p.attackMove).toBe(true);
    expect(events(s).some((ev) => ev.type === 'attackMoveOrder')).toBe(true);

    let ticksInRangeUntargeted = 0;
    for (let i = 0; i < 2000 && p.target === null; i++) {
      stepSim(s);
      if (p.target === null && distance(p, e) <= PLAYER.range + e.radius) ticksInRangeUntargeted++;
    }

    expect(p.target).toBe(e);
    // Acquired on the tick right after it came into range, then stopped to attack.
    expect(ticksInRangeUntargeted).toBeLessThanOrEqual(1);
    expect(p.attackMove).toBe(false);
    expect(p.hasDest).toBe(false);
    expect(p.windupTicks).toBeGreaterThan(0);
    expect(distance(p, e)).toBeLessThanOrEqual(PLAYER.range + e.radius);
  });

  it('auto-acquires the enemy closest to the player, not to the click', () => {
    const s = quietState();
    const p = s.player;
    const near = dummy(s, 1250, 400);
    const far = dummy(s, 1300, 450);
    stepSim(s, [attackMove(1500, 450)]);
    for (let i = 0; i < 2000 && p.target === null; i++) stepSim(s);
    expect(p.target).toBe(near);
    expect(p.target).not.toBe(far);
  });
});
