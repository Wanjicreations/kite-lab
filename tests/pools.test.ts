import { describe, expect, it } from 'vitest';
import { DIFFICULTIES, RUN_TICKS } from '../src/config';
import {
  addEnemy,
  clearEvents,
  createState,
  stepSim,
  type Bolt,
  type Enemy,
  type Projectile,
} from '../src/sim';
import { fireProjectile } from '../src/sim/projectiles';
import { attackMove, quietState, runTicks } from './helpers';

describe('object pools', () => {
  it('a recycled enemy is never hit by projectiles aimed at its previous life', () => {
    const s = quietState();
    const p = s.player;
    const e = addEnemy(s, 'grunt', p.x + 100, p.y);
    e.speed = 0;
    e.hp = 1;
    fireProjectile(s, e);
    fireProjectile(s, e);
    s.projectiles[1].x -= 60; // the second one trails behind and would land later

    while (s.stats.kills === 0) stepSim(s);
    expect(s.projectiles.length).toBe(0);
    expect(s.enemyPool).toContain(e);

    // The spawner reuses the same object for a fresh enemy at the same spot.
    const again = addEnemy(s, 'grunt', p.x + 100, p.y);
    expect(again).toBe(e);
    again.speed = 0;
    runTicks(s, 60);
    expect(s.stats.hits).toBe(1);
    expect(again.hp).toBe(again.maxHp);
  });

  it('a full Hard run reuses objects instead of allocating new ones', () => {
    const s = createState({ seed: 7, difficulty: 'hard', extraEnemies: true });
    s.player.hp = 1e9; // stand still and tank everything, so the run lasts the full minute
    const enemies = new Set<Enemy>();
    const projectiles = new Set<Projectile>();
    const bolts = new Set<Bolt>();
    let maxBolts = 0;
    let maxEvents = 0;
    while (s.status === 'running') {
      // Attack-move onto the player's own spot every half second: kills plenty.
      const cmds = s.tick % 90 === 0 ? [attackMove(s.player.x, s.player.y)] : [];
      stepSim(s, cmds);
      for (const e of s.enemies) enemies.add(e);
      for (const pr of s.projectiles) projectiles.add(pr);
      for (const b of s.bolts) bolts.add(b);
      maxBolts = Math.max(maxBolts, s.bolts.length);
      maxEvents = Math.max(maxEvents, s.events.length);
      clearEvents(s);
    }
    expect(s.stats.kills).toBeGreaterThan(10);
    expect(enemies.size).toBeLessThanOrEqual(DIFFICULTIES.hard.cap);
    expect(projectiles.size).toBeLessThanOrEqual(4);
    expect(s.stats.dodgeChances).toBeGreaterThan(0);
    expect(bolts.size).toBeLessThanOrEqual(maxBolts);
    expect(maxEvents).toBeLessThanOrEqual(8);
    expect(s.tick).toBeLessThanOrEqual(RUN_TICKS);
  });
});
