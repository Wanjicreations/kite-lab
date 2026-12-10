import { describe, expect, it } from 'vitest';
import { PLAYER } from '../src/config';
import { DEFAULT_MAP_ID, LEGACY_MAP_ID, isMapId, mapFor } from '../src/maps';
import type { MapDef, Point } from '../src/maps/types';
import { DEFAULT_SPOTS, VALLEY_TERRAIN, placeName, valleyFor } from '../src/maps/valley';
import type { SimModeKey } from '../src/modes';
import { addEnemy, createState, enemyAt, stepSim, type Command, type SimState } from '../src/sim';
import { cellX, cellY, clearance, insideAny, lineClear } from '../src/sim/nav';

const MODES: SimModeKey[] = ['kite', 'survival', 'lasthit', 'dodge', 'target'];

const move = (x: number, y: number, t: number): Command => ({
  type: 'move',
  x,
  y,
  hold: false,
  nearMiss: false,
  time: t,
});

/** Runs a drill with a wandering player, checking every tick that nobody is in a wall. */
function runChecked(map: MapDef, mode: SimModeKey, seconds: number, seed = 3): SimState {
  const nav = map.nav!;
  const s = createState({ seed, mode, map, difficulty: 'normal', extraEnemies: true });
  const b = map.bounds;
  for (let t = 0; t < 180 * seconds && s.status === 'running'; t++) {
    const cmds = t % 90 === 0 ? [move(b.x + ((t * 37) % b.w), b.y + ((t * 53) % b.h), t)] : [];
    stepSim(s, cmds);
    const p = s.player;
    expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    expect(p.x).toBeGreaterThanOrEqual(b.x);
    expect(p.x).toBeLessThanOrEqual(b.x + b.w);
    expect(p.y).toBeGreaterThanOrEqual(b.y);
    expect(p.y).toBeLessThanOrEqual(b.y + b.h);
    expect(clearance(nav, p.x, p.y)).toBeGreaterThan(PLAYER.radius - 2);
    for (const e of s.enemies) {
      if (e.dead) continue;
      expect(clearance(nav, e.x, e.y)).toBeGreaterThan(e.radius - 4);
    }
  }
  return s;
}

describe('Three-Lane Valley', () => {
  it('is the default map; old runs without a map stay on the arena', () => {
    expect(DEFAULT_MAP_ID).toBe('valley');
    expect(isMapId('valley')).toBe(true);
    expect(LEGACY_MAP_ID).toBe('arena');
  });

  it('gives each mode its own default spot, the size of the classic arena', () => {
    const seen = new Set<string>();
    for (const mode of MODES) {
      const m = mapFor('valley', mode);
      expect(m.terrain).toBeDefined();
      expect(m.nav).toBeDefined();
      expect(m.bounds.w).toBe(1480);
      expect(m.bounds.h).toBe(780);
      expect(m.bounds.x).toBeGreaterThan(0);
      expect(m.bounds.y).toBeGreaterThan(0);
      expect(m.bounds.x + m.bounds.w).toBeLessThan(m.world.w);
      expect(m.bounds.y + m.bounds.h).toBeLessThan(m.world.h);
      expect(m.area).toBe(DEFAULT_SPOTS[mode].name);
      seen.add(`${m.bounds.x},${m.bounds.y}`);
    }
    expect(seen.size).toBe(MODES.length);
  });

  it('puts last-hitting on a lane and dodging and survival in the river', () => {
    const at = (mode: SimModeKey): Point => DEFAULT_SPOTS[mode].at;
    expect(insideAny(VALLEY_TERRAIN.lanes, at('lasthit').x, at('lasthit').y)).toBe(true);
    expect(insideAny(VALLEY_TERRAIN.river, at('dodge').x, at('dodge').y)).toBe(true);
    expect(insideAny(VALLEY_TERRAIN.river, at('survival').x, at('survival').y)).toBe(true);
  });

  it('names the parts of the map', () => {
    expect(placeName(760, 5240)).toBe('Blue base');
    expect(placeName(5240, 760)).toBe('Red base');
    expect(placeName(3000, 3000)).toBe('Middle crossing');
    expect(placeName(3000, 5370)).toBe('Bottom lane');
    expect(placeName(610, 3000)).toBe('Top lane');
    expect(placeName(1450, 1550)).toBe('River');
    expect(placeName(1560, 3200)).toBe('Blue jungle');
  });

  it('is the same on both sides (turned half a turn)', () => {
    const t = VALLEY_TERRAIN;
    for (const [x, y] of [
      [1150, 2350],
      [2750, 4850],
      [640, 4520],
      [3000, 5370],
    ]) {
      expect(insideAny(t.open, x, y)).toBe(insideAny(t.open, 6000 - x, 6000 - y));
    }
    expect(t.structures.filter((s) => s.team === 'blue').length).toBe(
      t.structures.filter((s) => s.team === 'red').length,
    );
  });

  it('starts every drill with room around the player', () => {
    for (const mode of MODES) {
      const m = valleyFor(mode);
      expect(clearance(m.nav!, m.playerStart.x, m.playerStart.y)).toBeGreaterThanOrEqual(60);
      expect(m.spawnEdges.length).toBeGreaterThan(0);
    }
  });

  it('runs every drill at its default spot with nobody inside a wall', () => {
    for (const mode of MODES) runChecked(valleyFor(mode), mode, 20);
  });

  it('can play a drill anywhere on the map', () => {
    for (let y = 300; y < 6000; y += 900) {
      for (let x = 300; x < 6000; x += 900) {
        const m = valleyFor('survival', { x, y });
        expect(m.area).toBeTruthy();
        expect(clearance(m.nav!, m.playerStart.x, m.playerStart.y)).toBeGreaterThan(PLAYER.radius);
        for (const e of m.spawnEdges) {
          expect(clearance(m.nav!, e.from.x, e.from.y)).toBeGreaterThan(20);
        }
        runChecked(m, 'survival', 6, x + y);
      }
    }
  });
});

describe('walking around walls', () => {
  /** A jungle spot, and a roomy point in it that can't be seen from the start. */
  function hiddenPoint(): { map: MapDef; far: Point } {
    const map = valleyFor('kite', { x: 2350, y: 4250 });
    const nav = map.nav!;
    const s = map.playerStart;
    let far: Point | null = null;
    let best = 0;
    for (let i = 0; i < nav.sdf.length; i++) {
      if (nav.sdf[i] < 40) continue;
      const x = cellX(nav, i);
      const y = cellY(nav, i);
      const d = Math.hypot(x - s.x, y - s.y);
      if (d > best && !lineClear(nav, s.x, s.y, x, y, 16)) {
        best = d;
        far = { x, y };
      }
    }
    expect(far).not.toBeNull();
    return { map, far: far! };
  }

  it('enemies find their way round to the player', () => {
    const { map, far } = hiddenPoint();
    const s = createState({ seed: 1, mode: 'survival', map });
    s.spawnTimer = Infinity;
    const e = addEnemy(s, 'grunt', far.x, far.y);
    e.hp = e.maxHp = 999;
    let reached = false;
    for (let t = 0; t < 180 * 30 && !reached; t++) {
      stepSim(s);
      if (Math.hypot(e.x - s.player.x, e.y - s.player.y) < e.radius + PLAYER.radius + 10) {
        reached = true;
      }
    }
    expect(reached).toBe(true);
  });

  it('the player walks round walls to where they clicked', () => {
    const { map, far } = hiddenPoint();
    const s = createState({ seed: 1, mode: 'survival', map });
    s.spawnTimer = Infinity;
    stepSim(s, [move(far.x, far.y, 0)]);
    for (let t = 0; t < 180 * 30 && s.player.hasDest; t++) stepSim(s);
    expect(Math.hypot(s.player.x - far.x, s.player.y - far.y)).toBeLessThan(PLAYER.radius);
  });

  it('a click inside a wall walks to the nearest open ground', () => {
    const map = valleyFor('lasthit');
    const nav = map.nav!;
    const s = createState({ seed: 1, mode: 'survival', map });
    s.spawnTimer = Infinity;
    // Straight up from the lane is wall.
    const x = map.playerStart.x;
    const y = map.bounds.y + 30;
    expect(clearance(nav, x, y)).toBeLessThan(0);
    stepSim(s, [move(x, y, 0)]);
    expect(clearance(nav, s.player.destX, s.player.destY)).toBeGreaterThanOrEqual(PLAYER.radius);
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
