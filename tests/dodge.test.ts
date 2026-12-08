import { describe, expect, it } from 'vitest';
import { DODGE, PLAYER, RUN_TICKS, secondsToTicks } from '../src/config';
import { createState, stepSim, summarize, type Caster, type SimState } from '../src/sim';
import { events, move, runScript, runTicks } from './helpers';

/** A dodge-mode state with the cast timer off, so tests fire shots by hand. */
function dodgeState(difficulty: 'easy' | 'normal' | 'hard' = 'normal'): SimState {
  const s = createState({ seed: 1, mode: 'dodge', difficulty });
  s.castTimer = Infinity;
  return s;
}

/** The caster in the middle of the top edge, aimed straight down. */
function topCaster(s: SimState): Caster {
  const c = s.casters[1];
  c.aimX = 0;
  c.aimY = 1;
  c.skill = 'bolt';
  c.windupTicks = c.windupTotal = 1;
  return c;
}

describe('skillshot dodge', () => {
  it('has casters and no enemies; other modes have no casters', () => {
    const s = createState({ seed: 4, mode: 'dodge' });
    runTicks(s, secondsToTicks(20));
    expect(s.casters.length).toBe(8);
    expect(s.enemies.length).toBe(0);
    expect(createState({ seed: 4 }).casters.length).toBe(0);
  });

  it('a bolt hits a player who stands still', () => {
    const s = dodgeState();
    const c = topCaster(s);
    expect(c.x).toBe(s.player.x);
    runTicks(s, secondsToTicks(1.5));
    expect(s.player.hp).toBe(PLAYER.maxHp - DODGE.bolt.damage);
    expect(s.stats.dodgeFails).toBe(1);
    expect(s.score).toBe(0);
  });

  it('stepping sideways dodges it, and the dodge scores', () => {
    const s = dodgeState();
    topCaster(s);
    const p = s.player;
    runScript(s, secondsToTicks(2), { 1: [move(p.x + 120, p.y)] });
    expect(p.hp).toBe(PLAYER.maxHp);
    // The bolt flies on to the far wall and counts as dodged there.
    runTicks(s, secondsToTicks(2));
    expect(s.stats.dodgeChances).toBe(1);
    expect(s.stats.dodgeFails).toBe(0);
    expect(s.score).toBe(DODGE.dodgeScore);
  });

  it('pillars block shots', () => {
    const s = dodgeState();
    const pl = s.map.pillars[0];
    const c = s.casters[0]; // top edge, a quarter of the way along
    const dx = pl.x - c.x;
    const dy = pl.y - c.y;
    const d = Math.hypot(dx, dy);
    c.aimX = dx / d;
    c.aimY = dy / d;
    c.windupTicks = c.windupTotal = 1;
    let blocked = false;
    for (let i = 0; i < secondsToTicks(2) && !blocked; i++) {
      stepSim(s);
      blocked = events(s).some((ev) => ev.type === 'boltBlocked');
      s.eventCount = 0;
    }
    expect(blocked).toBe(true);
  });

  it('a blast hurts you only if you are still inside when it lands', () => {
    const delay = secondsToTicks(DODGE.blast.delay);
    for (const leave of [false, true]) {
      const s = dodgeState();
      const p = s.player;
      s.blasts.push({
        x: p.x,
        y: p.y,
        r: DODGE.blast.radius,
        delayTicks: delay,
        totalTicks: delay,
        done: false,
      });
      runScript(s, delay + 2, leave ? { 1: [move(p.x, p.y + 200)] } : {});
      expect(p.hp).toBe(leave ? PLAYER.maxHp : PLAYER.maxHp - DODGE.blast.damage);
      expect(s.stats.dodgeChances).toBe(1);
    }
  });

  it('casters lead a moving target on hard, but not on easy', () => {
    for (const [difficulty, leads] of [
      ['easy', false],
      ['hard', true],
    ] as const) {
      const s = dodgeState(difficulty);
      const p = s.player;
      runScript(s, 30, { 1: [move(p.x + 600, p.y)] });
      s.castTimer = 0;
      s.time = 1; // before waves and blasts: always a bolt
      stepSim(s);
      const c = s.casters.find((x) => x.windupTicks > 0);
      expect(c).toBeDefined();
      if (!c) continue;
      // Where the aim line crosses the player's row, relative to the player.
      const along = (p.y - c.y) / c.aimY;
      const crossX = c.x + c.aimX * along;
      if (leads) expect(crossX - p.x).toBeGreaterThan(40);
      else expect(Math.abs(crossX - p.x)).toBeLessThan(2);
    }
  });

  it('plays the same for the same seed, and survival adds the bonus', () => {
    const play = () => {
      const s = createState({ seed: 9, mode: 'dodge', difficulty: 'easy' });
      s.player.hp = 1e6;
      runTicks(s, RUN_TICKS);
      return s;
    };
    const a = play();
    const b = play();
    expect(a.status).toBe('won');
    expect(a.score).toBe(b.score);
    expect(a.stats.dodgeChances).toBeGreaterThan(40);
    expect(summarize(a.stats, a.tick).dodgeHits).toBe(b.stats.dodgeFails);
  });
});
