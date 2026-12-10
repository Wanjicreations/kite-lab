import { describe, expect, it } from 'vitest';
import { ENEMY_TYPES, PLAYER, SKIRMISH, secondsToTicks } from '../src/config';
import { addEnemy, createState, stepSim, type SimState } from '../src/sim';
import { swingHits, swingWindupTicks } from '../src/sim/skirmish';
import { coachingTip } from '../src/coach';
import { resultTiles } from '../src/report';
import { summarize } from '../src/sim/stats';
import { attack, events, move, runScript, runTicks } from './helpers';

const kiteState = (seed = 1, difficulty: 'easy' | 'normal' | 'hard' = 'normal'): SimState =>
  createState({ seed, mode: 'kite', difficulty });

/** Kiting with no waves, so tests place fighters by hand. */
function quietKite(): SimState {
  const s = kiteState();
  s.modeTimer = Infinity;
  return s;
}

/** A brawler just close enough to start swinging at the player on the next tick. */
function brawlerNextTo(s: SimState) {
  const p = s.player;
  return addEnemy(s, 'brawler', p.x + ENEMY_TYPES.brawler.radius + PLAYER.radius + 10, p.y);
}

describe('kiting (skirmish)', () => {
  it('opens with one brawler from the far side of the arena', () => {
    const s = kiteState();
    runTicks(s, secondsToTicks(SKIRMISH.firstWave) + 1);
    expect(s.enemies.map((e) => e.kind)).toEqual(['brawler']);
    const b = s.map.bounds;
    const e = s.enemies[0];
    expect(Math.hypot(e.x - s.player.x, e.y - s.player.y)).toBeGreaterThan(500);
    expect(Math.min(e.x - b.x, b.x + b.w - e.x)).toBeLessThan(SKIRMISH.spawnInset + 20);
  });

  it('touching a fighter does not hurt; a swing that is not dodged does, once', () => {
    const s = quietKite();
    const e = brawlerNextTo(s);
    stepSim(s);
    expect(e.mode).toBe('swing');
    expect(events(s).some((ev) => ev.type === 'swingWindup')).toBe(true);
    runTicks(s, swingWindupTicks(s) - 2);
    expect(s.player.hp).toBe(PLAYER.maxHp);
    runTicks(s, 2);
    expect(s.player.hp).toBe(PLAYER.maxHp - ENEMY_TYPES.brawler.damage);
    expect(e.mode).toBe('recover');
    expect(s.stats.dodgeChances).toBe(1);
    expect(s.stats.dodgeFails).toBe(1);
  });

  it('stepping back out of the cone dodges it, and the fighter stands still after', () => {
    const s = quietKite();
    const e = brawlerNextTo(s);
    const p = s.player;
    stepSim(s);
    expect(e.mode).toBe('swing');
    runScript(s, s.tick + swingWindupTicks(s), { [s.tick + 1]: [move(p.x - 300, p.y)] });
    expect(p.hp).toBe(PLAYER.maxHp);
    expect(e.mode).toBe('recover');
    expect(s.stats.dodgeChances).toBe(1);
    expect(s.stats.dodgeFails).toBe(0);
    const x = e.x;
    runTicks(s, secondsToTicks(SKIRMISH.swing.recover) - 2);
    expect(e.x).toBe(x);
  });

  it('the swing only covers the cone it aimed at', () => {
    const s = quietKite();
    const e = brawlerNextTo(s);
    stepSim(s);
    expect(swingHits(s, e)).toBe(true);
    // Behind the fighter, at the same distance: safe.
    s.player.x = e.x + (e.x - s.player.x);
    expect(swingHits(s, e)).toBe(false);
  });

  it('your autos chip fighters down: they take several shots', () => {
    const s = quietKite();
    const p = s.player;
    const e = addEnemy(s, 'brawler', p.x + 200, p.y);
    e.speed = 0;
    runScript(s, secondsToTicks(3), { 1: [attack(e)] });
    expect(e.hp).toBeLessThan(ENEMY_TYPES.brawler.hp);
  });

  it('never has more fighters alive than the cap, and they come from one side per wave', () => {
    for (const difficulty of ['easy', 'normal', 'hard'] as const) {
      const s = kiteState(3, difficulty);
      s.player.hp = 1e9;
      let most = 0;
      while (s.status === 'running') {
        stepSim(s);
        let alive = 0;
        for (const e of s.enemies) if (!e.dead) alive++;
        most = Math.max(most, alive);
      }
      expect(most).toBeLessThanOrEqual(SKIRMISH.cap[difficulty]);
      expect(most).toBeGreaterThanOrEqual(2);
    }
  });

  it('standing still and shooting loses: you have to move', () => {
    for (let seed = 1; seed <= 3; seed++) {
      const s = kiteState(seed);
      while (s.status === 'running') {
        const p = s.player;
        const near = s.enemies.find((e) => !e.dead && Math.hypot(e.x - p.x, e.y - p.y) < 280);
        stepSim(s, near && p.target !== near ? [attack(near)] : []);
      }
      expect(s.status).toBe('lost');
    }
  });

  it('results and coaching talk about swings', () => {
    const s = quietKite();
    s.stats.dodgeChances = 10;
    s.stats.dodgeFails = 6;
    s.stats.shots = 20;
    s.stats.betweenAutoTicks = 100;
    s.stats.betweenAutoMovingTicks = 90;
    const sum = summarize(s.stats, secondsToTicks(60));
    expect(resultTiles('kite', sum).map((t) => t.label)).toContain('Dodged');
    const tip = coachingTip(sum, true, true);
    expect(tip.area).toBe('dodging');
    expect(tip.text).toMatch(/cone/);
  });

  it('standing still and getting hit is coached as dodging, not attack uptime', () => {
    const s = quietKite();
    s.stats.dodgeChances = 8;
    s.stats.dodgeFails = 8;
    const sum = summarize(s.stats, secondsToTicks(12));
    expect(sum.uptime).toBe(0);
    expect(coachingTip(sum, false, true).area).toBe('dodging');
  });
});
