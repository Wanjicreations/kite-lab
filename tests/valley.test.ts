import { describe, expect, it } from 'vitest';
import { DEFAULT_MAP_ID, LEGACY_MAP_ID, isMapId, mapFor } from '../src/maps';
import type { Point, Shape } from '../src/maps/types';
import { VALLEY_TERRAIN, valleyFor } from '../src/maps/valley';
import type { SimModeKey } from '../src/modes';
import { addEnemy, createState, enemyAt, stepSim } from '../src/sim';

const MODES: SimModeKey[] = ['kite', 'survival', 'lasthit', 'dodge', 'target'];

function inside(s: Shape, p: Point): boolean {
  if (s.kind === 'circle') return Math.hypot(p.x - s.x, p.y - s.y) <= s.r;
  let hit = false;
  for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) {
    const a = s.pts[i];
    const b = s.pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      hit = !hit;
    }
  }
  return hit;
}

const onAny = (shapes: readonly Shape[], p: Point): boolean => shapes.some((s) => inside(s, p));

describe('Three-Lane Valley', () => {
  it('is the default map; old runs without a map stay on the arena', () => {
    expect(DEFAULT_MAP_ID).toBe('valley');
    expect(isMapId('valley')).toBe(true);
    expect(LEGACY_MAP_ID).toBe('arena');
  });

  it('gives each mode its own drill area, the size of the classic arena', () => {
    const seen = new Set<string>();
    for (const mode of MODES) {
      const m = mapFor('valley', mode);
      expect(m.terrain).toBeDefined();
      expect(m.bounds.w).toBe(1480);
      expect(m.bounds.h).toBe(780);
      expect(m.bounds.x).toBeGreaterThan(0);
      expect(m.bounds.y).toBeGreaterThan(0);
      expect(m.bounds.x + m.bounds.w).toBeLessThan(m.world.w);
      expect(m.bounds.y + m.bounds.h).toBeLessThan(m.world.h);
      seen.add(`${m.bounds.x},${m.bounds.y}`);
    }
    expect(seen.size).toBe(MODES.length);
  });

  it('puts last-hitting on a lane and dodging and survival in the river', () => {
    const centre = (mode: SimModeKey): Point => {
      const b = valleyFor(mode).bounds;
      return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
    };
    expect(onAny(VALLEY_TERRAIN.lanes, centre('lasthit'))).toBe(true);
    expect(onAny(VALLEY_TERRAIN.river, centre('dodge'))).toBe(true);
    expect(onAny(VALLEY_TERRAIN.river, centre('survival'))).toBe(true);
  });

  it('keeps obstacles inside the drill area and away from the start', () => {
    for (const mode of MODES) {
      const m = valleyFor(mode);
      const b = m.bounds;
      for (const p of m.pillars) {
        expect(p.x - p.r).toBeGreaterThan(b.x);
        expect(p.x + p.r).toBeLessThan(b.x + b.w);
        expect(p.y - p.r).toBeGreaterThan(b.y);
        expect(p.y + p.r).toBeLessThan(b.y + b.h);
        expect(Math.hypot(p.x - m.playerStart.x, p.y - m.playerStart.y)).toBeGreaterThan(p.r + 120);
      }
    }
  });

  it('runs a full drill in every mode with everyone inside the drill area', () => {
    for (const mode of MODES) {
      const map = valleyFor(mode);
      const s = createState({ seed: 3, mode, map, difficulty: 'normal' });
      const b = map.bounds;
      for (let t = 0; t < 180 * 20 && s.status === 'running'; t++) {
        const cmds =
          t % 90 === 0
            ? [
                {
                  type: 'move' as const,
                  x: b.x + ((t * 37) % b.w),
                  y: b.y + ((t * 53) % b.h),
                  hold: false,
                  nearMiss: false,
                  time: t,
                },
              ]
            : [];
        stepSim(s, cmds);
        const p = s.player;
        expect(p.x).toBeGreaterThanOrEqual(b.x);
        expect(p.x).toBeLessThanOrEqual(b.x + b.w);
        expect(p.y).toBeGreaterThanOrEqual(b.y);
        expect(p.y).toBeLessThanOrEqual(b.y + b.h);
      }
      for (const e of s.enemies) {
        if (e.dead) continue;
        expect(e.x).toBeGreaterThan(b.x - 60);
        expect(e.x).toBeLessThan(b.x + b.w + 60);
      }
    }
  });
});

describe('clicking a standing unit', () => {
  it('hits the body drawn above the feet when the camera is angled', () => {
    const s = createState({ seed: 1, difficulty: 'normal' });
    s.spawnTimer = Infinity;
    const e = addEnemy(s, 'grunt', 800, 450);
    const aboveHead = e.y - e.radius * 1.6;
    expect(enemyAt(s, e.x, aboveHead, 0, 0)).toBeNull();
    expect(enemyAt(s, e.x, aboveHead, 0, 0.75)).toBe(e);
    // Lift only extends upwards: below the feet is unchanged.
    expect(enemyAt(s, e.x, e.y + e.radius * 1.6, 0, 0.75)).toBeNull();
  });
});
