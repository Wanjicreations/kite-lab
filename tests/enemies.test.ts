import { describe, expect, it } from 'vitest';
import { CONTACT_COOLDOWN_TICKS, DT, ENEMY, ENEMY_TYPES, PLAYER, SPAWN } from '../src/config';
import { createState, stepSim } from '../src/sim';
import { distance, dummy, events, quietState, runTicks } from './helpers';

describe('enemy contact damage', () => {
  it('respects the 0.8 s per-enemy hit cooldown', () => {
    const s = quietState();
    const p = s.player;
    const g = dummy(s, p.x + ENEMY_TYPES.grunt.radius + PLAYER.radius, p.y);
    const dmg = ENEMY_TYPES.grunt.damage;

    stepSim(s); // tick 1: first hit
    expect(p.hp).toBe(PLAYER.maxHp - dmg);

    runTicks(s, CONTACT_COOLDOWN_TICKS - 1);
    expect(p.hp).toBe(PLAYER.maxHp - dmg);

    stepSim(s); // exactly 0.8 s after the first hit
    expect(p.hp).toBe(PLAYER.maxHp - 2 * dmg);
    expect(CONTACT_COOLDOWN_TICKS * DT).toBeCloseTo(ENEMY.contactCooldown, 9);
    expect(s.stats.damageTaken).toBe(2 * dmg);
    expect(g.contactCooldownTicks).toBe(CONTACT_COOLDOWN_TICKS);
  });

  it('tracks the cooldown separately for each enemy', () => {
    const s = quietState();
    const p = s.player;
    dummy(s, p.x + ENEMY_TYPES.grunt.radius + PLAYER.radius, p.y, 'grunt');
    dummy(s, p.x - ENEMY_TYPES.runner.radius - PLAYER.radius, p.y, 'runner');
    stepSim(s);
    expect(p.hp).toBe(PLAYER.maxHp - ENEMY_TYPES.grunt.damage - ENEMY_TYPES.runner.damage);
  });
});

describe('spawning', () => {
  it('spawns at least the minimum distance from the player and respects the cap', () => {
    const s = createState({ seed: 7, difficulty: 'easy' });
    // Keep the player out of reach so the run lasts; check every spawn.
    let maxAlive = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 180 * 30 && s.status === 'running'; i++) {
      s.player.hp = PLAYER.maxHp;
      stepSim(s);
      for (const e of s.enemies) {
        if (!seen.has(e.id)) {
          seen.add(e.id);
          expect(distance(e, s.player)).toBeGreaterThanOrEqual(SPAWN.minDistanceFromPlayer - 40);
        }
      }
      maxAlive = Math.max(maxAlive, s.enemies.length);
    }
    expect(seen.size).toBeGreaterThan(5);
    expect(maxAlive).toBeLessThanOrEqual(s.difficulty.cap);
  });

  it('only spawns grunts before runners and tanks unlock', () => {
    const s = createState({ seed: 3 });
    while (s.time < SPAWN.runnerAfter - 0.5) {
      s.player.hp = PLAYER.maxHp;
      stepSim(s);
    }
    expect(s.enemies.every((e) => e.kind === 'grunt')).toBe(true);
  });

  it('applies the difficulty speed multiplier', () => {
    const hard = createState({ seed: 1, difficulty: 'hard' });
    hard.spawnTimer = 0;
    stepSim(hard);
    expect(hard.enemies[0].speed).toBeCloseTo(ENEMY_TYPES.grunt.speed * 1.18, 9);
  });
});

describe('determinism', () => {
  const digest = (seed: number) => {
    const s = createState({ seed });
    for (let i = 0; i < 180 * 20; i++) {
      s.player.hp = PLAYER.maxHp;
      stepSim(s);
    }
    return JSON.stringify(
      s.enemies.map((e) => [e.id, e.kind, e.x.toFixed(6), e.y.toFixed(6), e.hp]),
    );
  };

  it('same seed and inputs give the same run; a different seed does not', () => {
    expect(digest(42)).toBe(digest(42));
    expect(digest(42)).not.toBe(digest(43));
  });

  it('an idle player eventually gets caught and the run ends', () => {
    const s = createState({ seed: 5 });
    for (let i = 0; i < 180 * 61 && s.status === 'running'; i++) stepSim(s);
    expect(s.status).toBe('lost');
    expect(s.player.hp).toBe(0);
    expect(events(s).some((ev) => ev.type === 'runEnd' && ev.value === 0)).toBe(true);
  });
});
