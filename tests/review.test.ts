import { describe, expect, it } from 'vitest';
import { ENEMY_TYPES, PLAYER } from '../src/config';
import {
  PATH_STEP,
  countMarks,
  createRunLog,
  positionAt,
  recordEvents,
  recordPath,
} from '../src/review';
import { clearEvents, resolveRightClick, stepSim, type SimState } from '../src/sim';
import { dummy, quietState, runTicks } from './helpers';

/** Steps one tick with the commands and logs its events, like the game loop does. */
function stepLogged(s: SimState, log = createRunLog(), cmds: Parameters<typeof stepSim>[1] = []) {
  stepSim(s, cmds);
  recordEvents(log, s.events, s.eventCount);
  clearEvents(s);
  return log;
}

describe('run log', () => {
  it('logs clean clicks, near-misses and plain moves once each, at the click point', () => {
    const s = quietState();
    const p = s.player;
    const e = dummy(s, p.x + 400, p.y);
    const log = createRunLog();
    const r = ENEMY_TYPES.grunt.radius;

    stepLogged(s, log, [resolveRightClick(s, e.x + 2, e.y + 1, 0)]); // on the enemy
    stepLogged(s, log, [resolveRightClick(s, e.x + r + 20, e.y, 0)]); // near-miss
    stepLogged(s, log, [resolveRightClick(s, p.x - 300, p.y, 0)]); // open ground

    expect(log.marks.map((m) => m.kind)).toEqual(['target', 'nearMiss', 'move']);
    // Commands apply before the tick counter advances, so clicks carry the previous tick.
    expect(log.marks[0]).toMatchObject({ x: e.x + 2, y: e.y + 1, tick: 0 });
    expect(log.marks[1]).toMatchObject({ x: e.x + r + 20, tick: 1 });
    expect(countMarks(log)).toEqual({ target: 1, nearMiss: 1, move: 1, cancel: 0, hit: 0 });
  });

  it('logs hits taken at the player, with the damage', () => {
    const s = quietState();
    const p = s.player;
    dummy(s, p.x + ENEMY_TYPES.grunt.radius + PLAYER.radius, p.y);
    const log = stepLogged(s);
    expect(log.marks).toEqual([
      { kind: 'hit', x: p.x, y: p.y, tick: 1, value: ENEMY_TYPES.grunt.damage },
    ]);
  });
});

describe('path', () => {
  it('samples every PATH_STEP ticks and interpolates between samples', () => {
    const log = createRunLog();
    for (let t = 0; t <= 40; t++) recordPath(log, t, t * 2, 100);
    expect(log.path.length / 3).toBe(Math.floor(40 / PATH_STEP) + 1);
    expect(positionAt(log, PATH_STEP / 2)).toEqual({ x: PATH_STEP, y: 100 });
    expect(positionAt(log, -5)).toEqual({ x: 0, y: 100 });
    expect(positionAt(log, 10_000)).toEqual({ x: 2 * 2 * PATH_STEP, y: 100 });
    expect(positionAt(createRunLog(), 5)).toBeNull();
  });

  it('records nothing new while the tick stands still (paused)', () => {
    const log = createRunLog();
    const s = quietState();
    runTicks(s, 30);
    for (let i = 0; i < 10; i++) recordPath(log, s.tick, s.player.x, s.player.y);
    expect(log.path.length).toBe(3);
  });
});
