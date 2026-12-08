import { describe, expect, it } from 'vitest';
import {
  DASHER,
  ENEMY_TYPES,
  PLAYER,
  SPAWN,
  SPITTER,
  TICK_HZ,
  secondsToTicks,
} from '../src/config';
import { addEnemy, createState, stepSim, summarize, type SimState } from '../src/sim';
import { events, move, quietState, runScript, runTicks } from './helpers';

const DASH_WINDUP = secondsToTicks(DASHER.windup);
const DASH_TICKS = secondsToTicks(DASHER.dashDistance / DASHER.dashSpeed);
const SPIT_WINDUP = secondsToTicks(SPITTER.windup);

/** A quiet state with extra enemies on and the spawner off. */
function extraState(): SimState {
  const s = createState({ seed: 1, extraEnemies: true });
  s.spawnTimer = Infinity;
  return s;
}

describe('dasher', () => {
  it('stops to show its lane, then lunges in a straight line', () => {
    const s = extraState();
    const p = s.player;
    const d = addEnemy(s, 'dasher', p.x - 200, p.y);

    stepSim(s);
    expect(d.mode).toBe('windup');
    expect(d.aimX).toBeCloseTo(1, 9);
    expect(events(s).some((ev) => ev.type === 'dashWindup')).toBe(true);

    const x0 = d.x;
    runTicks(s, DASH_WINDUP);
    expect(d.x).toBe(x0); // stands still during the wind-up
    expect(d.mode).toBe('dash');

    runTicks(s, DASH_TICKS);
    expect(d.mode).toBe('recover');
    expect(d.x - x0).toBeCloseTo(DASHER.dashSpeed * (DASH_TICKS / TICK_HZ), 6);
  });

  it('hits a player who stands still', () => {
    const s = extraState();
    const p = s.player;
    addEnemy(s, 'dasher', p.x - 200, p.y);
    runTicks(s, 1 + DASH_WINDUP + DASH_TICKS);
    expect(p.hp).toBe(PLAYER.maxHp - ENEMY_TYPES.dasher.damage);
    expect(s.stats.dodgeChances).toBe(1);
    expect(s.stats.dodgeFails).toBe(1);
  });

  it('misses a player who steps out of the lane during the wind-up', () => {
    const s = extraState();
    const p = s.player;
    addEnemy(s, 'dasher', p.x - 200, p.y);
    runScript(s, 1 + DASH_WINDUP + DASH_TICKS, { 2: [move(p.x, p.y - 200)] });
    expect(p.hp).toBe(PLAYER.maxHp);
    expect(summarize(s.stats, s.tick).dodged).toBe(100);
  });

  it('waits out its recovery and cooldown before lunging again', () => {
    const s = extraState();
    const p = s.player;
    const d = addEnemy(s, 'dasher', p.x - 200, p.y);
    runTicks(s, 1 + DASH_WINDUP + DASH_TICKS);
    const x0 = d.x;
    runTicks(s, secondsToTicks(DASHER.recover));
    expect(d.x).toBe(x0);
    expect(d.mode).toBe('move');
    expect(d.abilityTicks).toBe(secondsToTicks(DASHER.cooldown));
  });
});

describe('spitter', () => {
  it('aims, then fires a bolt that hits a player who stands still', () => {
    const s = extraState();
    const p = s.player;
    const e = addEnemy(s, 'spitter', p.x - SPITTER.preferredDistance, p.y);
    e.abilityTicks = 0;

    stepSim(s);
    expect(e.mode).toBe('windup');
    runTicks(s, SPIT_WINDUP - 1);
    expect(s.bolts).toHaveLength(0);
    stepSim(s);
    expect(s.bolts).toHaveLength(1);
    expect(events(s).some((ev) => ev.type === 'enemyShot')).toBe(true);

    runTicks(s, TICK_HZ * 2);
    expect(s.bolts).toHaveLength(0);
    expect(p.hp).toBe(PLAYER.maxHp - SPITTER.boltDamage);
    expect(s.stats.dodgeFails).toBe(1);
  });

  it('misses a player who sidesteps', () => {
    const s = extraState();
    const p = s.player;
    const e = addEnemy(s, 'spitter', p.x - SPITTER.preferredDistance, p.y);
    e.abilityTicks = 0;
    runScript(s, SPIT_WINDUP + 5, { [SPIT_WINDUP + 1]: [move(p.x, p.y + 200)] });
    runTicks(s, TICK_HZ);
    expect(p.hp).toBe(PLAYER.maxHp);
  });

  it('bolts stop at pillars', () => {
    const s = extraState();
    const p = s.player;
    const pillar = s.map.pillars[0];
    p.x = p.prevX = pillar.x;
    p.y = p.prevY = pillar.y + 130;
    const e = addEnemy(s, 'spitter', pillar.x, pillar.y - 150);
    e.abilityTicks = 0;
    runTicks(s, SPIT_WINDUP + TICK_HZ);
    expect(p.hp).toBe(PLAYER.maxHp);
    expect(s.stats.dodgeChances).toBe(1);
    expect(s.stats.dodgeFails).toBe(0);
  });

  it('backs away when the player is close and walks in when far', () => {
    const s = extraState();
    const p = s.player;
    const near = addEnemy(s, 'spitter', p.x - 150, p.y);
    const far = addEnemy(s, 'spitter', p.x + 600, p.y);
    near.abilityTicks = far.abilityTicks = 10_000;
    runTicks(s, 30);
    expect(near.x).toBeLessThan(p.x - 150);
    expect(far.x).toBeLessThan(p.x + 600);
  });
});

describe('extra-enemy spawning', () => {
  const kindsSeen = (extraEnemies: boolean, seed: number): Set<string> => {
    const s = createState({ seed, extraEnemies });
    const kinds = new Set<string>();
    let maxSpitters = 0;
    for (let i = 0; i < TICK_HZ * 60 && s.status === 'running'; i++) {
      s.player.hp = PLAYER.maxHp;
      // Clear the field every second so the alive cap never stops spawning.
      if (i % TICK_HZ === 0) for (const e of s.enemies) e.dead = true;
      stepSim(s);
      let spitters = 0;
      for (const e of s.enemies) {
        kinds.add(e.kind);
        if (e.kind === 'spitter') spitters++;
      }
      maxSpitters = Math.max(maxSpitters, spitters);
    }
    expect(maxSpitters).toBeLessThanOrEqual(SPAWN.maxSpitters);
    return kinds;
  };

  it('classic runs never spawn dashers or spitters', () => {
    const kinds = kindsSeen(false, 11);
    expect(kinds.has('dasher')).toBe(false);
    expect(kinds.has('spitter')).toBe(false);
  });

  it('extra-enemy runs spawn both', () => {
    const kinds = kindsSeen(true, 11);
    expect(kinds.has('dasher')).toBe(true);
    expect(kinds.has('spitter')).toBe(true);
  });

  it('plays out exactly like a classic run until dashers unlock', () => {
    const digest = (extraEnemies: boolean) => {
      const s = createState({ seed: 9, extraEnemies });
      while (s.time < SPAWN.dasherAfter) {
        s.player.hp = PLAYER.maxHp;
        stepSim(s);
      }
      return JSON.stringify(s.enemies.map((e) => [e.id, e.kind, e.x, e.y]));
    };
    expect(digest(true)).toBe(digest(false));
  });

  it('quietState keeps the classic mix', () => {
    expect(quietState().extraEnemies).toBe(false);
  });
});
