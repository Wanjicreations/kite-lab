import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config';
import { ARENA } from '../src/maps/arena';
import { stepSim } from '../src/sim';
import { resolveCircle } from '../src/sim/collision';
import { distance, move, quietState, runTicks } from './helpers';

const R = PLAYER.radius;

describe('pillar collision', () => {
  it('pushes an overlapping circle out to the pillar edge', () => {
    const pillar = ARENA.pillars[0];
    const o = { x: pillar.x + 10, y: pillar.y };
    resolveCircle(o, R, ARENA);
    expect(distance(o, pillar)).toBeCloseTo(pillar.r + R, 9);
    expect(o.y).toBe(pillar.y);
  });

  it('never lets the player walk through a pillar', () => {
    const s = quietState();
    const pillar = ARENA.pillars[0]; // (520, 300) r55
    const p = s.player;
    p.x = pillar.x - 140;
    p.y = pillar.y + 2;
    stepSim(s, [move(pillar.x + 140, pillar.y + 2)]);
    for (let i = 0; i < 600; i++) {
      stepSim(s);
      expect(distance(p, pillar)).toBeGreaterThanOrEqual(pillar.r + R - 1e-9);
    }
  });
});

describe('arena bounds', () => {
  it('clamps a move order to the arena and stops the player at the wall', () => {
    const s = quietState();
    const b = ARENA.bounds;
    stepSim(s, [move(-500, -500)]);
    expect(s.player.destX).toBe(b.x);
    expect(s.player.destY).toBe(b.y);
    runTicks(s, 180 * 6);
    expect(s.player.x).toBeCloseTo(b.x + R, 9);
    expect(s.player.y).toBeCloseTo(b.y + R, 9);
  });

  it('clamps any position back inside the playable rectangle', () => {
    const b = ARENA.bounds;
    const o = { x: 5000, y: -5000 };
    resolveCircle(o, R, ARENA);
    expect(o.x).toBe(b.x + b.w - R);
    expect(o.y).toBe(b.y + R);
  });
});
