import { describe, expect, it } from 'vitest';
import { AIM, cmPer360, turnMultiplier } from '../src/aim/config';
import { aimRecord, aimTip } from '../src/aim/report';
import {
  EYE,
  aimLook,
  aimShoot,
  aimSummary,
  aimTick,
  createAimState,
  rayRoom,
  raySphere,
  slotPosition,
  takeAimEvents,
  viewDir,
  type AimState,
  type Vec3,
} from '../src/aim/sim';

/** Points the view straight at a world position. */
function lookAt(s: AimState, p: Vec3): void {
  const dx = p.x - EYE.x;
  const dy = p.y - EYE.y;
  const dz = p.z - EYE.z;
  s.yaw = Math.atan2(dx, -dz);
  s.pitch = Math.atan2(dy, Math.hypot(dx, dz));
}

describe('aim geometry', () => {
  it('looks down -z at yaw 0, turns right with positive yaw and up with positive pitch', () => {
    const f = viewDir(0, 0);
    expect(f.z).toBeCloseTo(-1);
    expect(viewDir(Math.PI / 2, 0).x).toBeCloseTo(1);
    expect(viewDir(0, 0.3).y).toBeGreaterThan(0);
  });

  it('hits a sphere on the ray and misses one beside or behind it', () => {
    const o = { x: 0, y: 0, z: 0 };
    const d = { x: 0, y: 0, z: -1 };
    expect(raySphere(o, d, { x: 0, y: 0, z: -10 }, 0.5)).toBeCloseTo(9.5);
    expect(raySphere(o, d, { x: 0.6, y: 0, z: -10 }, 0.5)).toBeNull();
    expect(raySphere(o, d, { x: 0, y: 0, z: 10 }, 0.5)).toBeNull();
  });

  it('a shot that misses lands on the wall in front', () => {
    const p = rayRoom(EYE, viewDir(0, 0));
    expect(p.z).toBeCloseTo(-AIM.room.depth);
    expect(p.y).toBeCloseTo(AIM.eyeHeight);
  });

  it('every grid slot is inside the room and clear of the floor', () => {
    for (let i = 0; i < AIM.grid.cols * AIM.grid.rows; i++) {
      const p = slotPosition(i);
      expect(p.y - AIM.radius.easy).toBeGreaterThan(0);
      expect(p.y + AIM.radius.easy).toBeLessThan(AIM.room.height);
      expect(Math.abs(p.x)).toBeLessThan(AIM.room.halfWidth);
    }
  });
});

describe('aim rules', () => {
  it('starts with three targets in different slots', () => {
    const s = createAimState({ seed: 1, difficulty: 'normal' });
    expect(s.targets).toHaveLength(AIM.targets);
    expect(new Set(s.targets.map((t) => t.slot)).size).toBe(AIM.targets);
  });

  it('turns by 0.022° per count at sensitivity 1, and clamps pitch', () => {
    const s = createAimState({ seed: 1, difficulty: 'normal' });
    aimLook(s, 1000, 0, 1);
    expect((s.yaw * 180) / Math.PI).toBeCloseTo(22);
    aimLook(s, 0, -1e6, 1);
    expect((s.pitch * 180) / Math.PI).toBeCloseTo(AIM.maxPitch);
    aimLook(s, 0, 2e6, 1);
    expect((s.pitch * 180) / Math.PI).toBeCloseTo(-AIM.maxPitch);
  });

  it('a hit scores, replaces the target in a new free slot and logs events', () => {
    const s = createAimState({ seed: 7, difficulty: 'normal' });
    aimTick(s, 0.5);
    const target = s.targets[1];
    lookAt(s, target);
    expect(aimShoot(s)).toBe(true);
    expect(s.score).toBe(AIM.hitPoints);
    expect(s.hits).toBe(1);
    expect(s.targets).toHaveLength(AIM.targets);
    expect(s.targets.map((t) => t.slot)).not.toContain(target.slot);
    expect(new Set(s.targets.map((t) => t.slot)).size).toBe(AIM.targets);
    expect(takeAimEvents(s).map((e) => e.type)).toEqual(['shot', 'hit']);
    expect(s.events).toHaveLength(0);
  });

  it('a hit just inside the edge counts; just outside misses', () => {
    const s = createAimState({ seed: 3, difficulty: 'hard' });
    const t = s.targets[0];
    const dist = Math.hypot(t.x - EYE.x, t.y - EYE.y, t.z - EYE.z);
    const edge = Math.asin(s.radius / dist);
    lookAt(s, t);
    const centreYaw = s.yaw;
    s.yaw = centreYaw + edge * 0.95;
    expect(aimShoot(s)).toBe(true);
    const s2 = createAimState({ seed: 3, difficulty: 'hard' });
    lookAt(s2, s2.targets[0]);
    s2.yaw += edge * 1.1;
    // Make sure no other target sits there.
    s2.targets = [s2.targets[0]];
    expect(aimShoot(s2)).toBe(false);
  });

  it('a miss costs points (never below zero), breaks the streak and leaves a mark', () => {
    const s = createAimState({ seed: 2, difficulty: 'easy' });
    lookAt(s, s.targets[0]);
    aimShoot(s);
    lookAt(s, s.targets[0]);
    aimShoot(s);
    expect(s.streak).toBe(2);
    s.pitch = -1.2; // at the floor
    expect(aimShoot(s)).toBe(false);
    expect(s.score).toBe(2 * AIM.hitPoints - AIM.missPenalty);
    expect(s.streak).toBe(0);
    expect(s.bestStreak).toBe(2);
    const miss = takeAimEvents(s).find((e) => e.type === 'miss');
    expect(miss && 'y' in miss ? miss.y : -1).toBeCloseTo(0);
    for (let i = 0; i < 10; i++) aimShoot(s);
    expect(s.score).toBe(0);
  });

  it('ends after the run time and ignores shots afterwards', () => {
    const s = createAimState({ seed: 4, difficulty: 'normal' });
    for (let i = 0; i < 61 * 10; i++) aimTick(s, 0.1);
    expect(s.status).toBe('done');
    expect(s.time).toBe(AIM.duration);
    lookAt(s, s.targets[0]);
    expect(aimShoot(s)).toBe(false);
    expect(s.shots).toBe(0);
  });

  it('is deterministic for a seed', () => {
    const a = createAimState({ seed: 99, difficulty: 'normal' });
    const b = createAimState({ seed: 99, difficulty: 'normal' });
    for (let i = 0; i < 20; i++) {
      lookAt(a, a.targets[0]);
      lookAt(b, b.targets[0]);
      aimShoot(a);
      aimShoot(b);
    }
    expect(a.targets.map((t) => t.slot)).toEqual(b.targets.map((t) => t.slot));
  });
});

describe('aim results', () => {
  it('summarises accuracy, pace and time per target', () => {
    const s = createAimState({ seed: 5, difficulty: 'normal' });
    for (let i = 0; i < 4; i++) {
      aimTick(s, 0.5);
      lookAt(s, s.targets[0]);
      aimShoot(s);
    }
    s.pitch = -1.2;
    aimShoot(s);
    const sum = aimSummary(s);
    expect(sum.hits).toBe(4);
    expect(sum.shots).toBe(5);
    expect(sum.accuracy).toBe(80);
    expect(sum.msPerHit).toBe(500);
    expect(sum.perSecond).toBe(2);
  });

  it('coaches precision first, then pace', () => {
    const base = aimSummary(createAimState({ seed: 1, difficulty: 'normal' }));
    expect(aimTip(base).text).toMatch(/No shots/);
    expect(aimTip({ ...base, shots: 100, hits: 60, misses: 40, accuracy: 60 }).text).toMatch(
      /Slow down/,
    );
    expect(aimTip({ ...base, shots: 50, hits: 48, accuracy: 96, perSecond: 0.8 }).text).toMatch(
      /Push the pace/,
    );
    expect(aimTip({ ...base, shots: 100, hits: 85, accuracy: 85, perSecond: 1.9 }).area).toBe(
      'none',
    );
  });

  it('files a history record with accuracy as the tracked figure', () => {
    const r = aimRecord(5, {
      ...aimSummary(createAimState({ seed: 1, difficulty: 'easy' })),
      accuracy: 88,
    });
    expect(r.mode).toBe('aim');
    expect(r.focus).toBe(88);
  });

  it('scales turning like the cursor: one pointer-speed level per step of 5', () => {
    expect([0, 5, 25, 45, 50, 55, 70, 100].map(turnMultiplier)).toEqual([
      0.03125, 0.03125, 0.375, 0.875, 1, 1.25, 2, 3.5,
    ]);
    // Never slower as the slider goes up.
    for (let v = 5; v <= 100; v += 5) {
      expect(turnMultiplier(v)).toBeGreaterThanOrEqual(turnMultiplier(v - 5));
    }
  });

  it('shows the slider as cm per 360°', () => {
    // At 50: 360 / 0.022 = 16364 counts; at 800 DPI that is 20.45 in = 51.95 cm.
    expect(cmPer360(50, 800)).toBeCloseTo(51.95, 1);
    expect(cmPer360(100, 800)).toBeCloseTo(51.95 / 3.5, 1);
    expect(cmPer360(50, 1600)).toBeCloseTo(25.97, 1);
  });
});
