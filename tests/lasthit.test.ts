import { describe, expect, it } from 'vitest';
import { ENEMY_TYPES, LASTHIT, PLAYER, RUN_TICKS, secondsToTicks } from '../src/config';
import { createState, stepSim, type Enemy, type SimState } from '../src/sim';
import { attack, events, runTicks } from './helpers';

const lastHitState = (difficulty: 'easy' | 'normal' | 'hard' = 'normal'): SimState =>
  createState({ seed: 2, mode: 'lasthit', difficulty });

/** Runs until the first wave is standing at its spots. */
function firstWave(s: SimState): Enemy[] {
  for (let i = 0; i < secondsToTicks(10); i++) {
    stepSim(s);
    if (s.enemies.length === 6 && s.enemies.every((e) => e.mode === 'hold')) break;
  }
  return s.enemies;
}

describe('last-hitting', () => {
  it('sends a wave of three melee and three ranged minions that walk in and hold', () => {
    const s = lastHitState();
    const wave = firstWave(s);
    expect(wave.map((e) => e.kind).sort()).toEqual([
      'melee',
      'melee',
      'melee',
      'ranged',
      'ranged',
      'ranged',
    ]);
    for (const e of wave) {
      expect(e.mode).toBe('hold');
      expect(Math.hypot(e.x - e.homeX, e.y - e.homeY)).toBeLessThan(25);
    }
    // Minions never hurt you.
    runTicks(s, secondsToTicks(5));
    expect(s.player.hp).toBe(PLAYER.maxHp);
  });

  it('your shots deal LASTHIT.playerDamage here, and 1 in kiting', () => {
    expect(lastHitState().playerDamage).toBe(LASTHIT.playerDamage);
    expect(createState({ seed: 2 }).playerDamage).toBe(PLAYER.damagePerHit);
  });

  it('a killing blow earns the gold; a minion the allies finish is missed', () => {
    const s = lastHitState();
    const [m, other] = firstWave(s).filter((e) => e.kind === 'melee');
    m.hp = LASTHIT.playerDamage; // one shot kills
    m.abilityTicks = 1e9; // the allies leave it alone
    stepSim(s, [attack(m)]);
    for (let i = 0; i < secondsToTicks(3) && !m.dead; i++) stepSim(s);
    expect(m.dead).toBe(true);
    expect(s.stats.kills).toBe(1);
    expect(s.score).toBe(ENEMY_TYPES.melee.score);

    other.hp = 1;
    other.abilityTicks = 1;
    stepSim(s);
    expect(other.dead).toBe(true);
    expect(s.stats.missed).toBe(1);
    expect(s.stats.lateShots).toBe(0);
    expect(s.score).toBe(ENEMY_TYPES.melee.score);
  });

  it('counts a miss as too late when your shot was already coming', () => {
    const s = lastHitState();
    const m = firstWave(s)[0];
    m.abilityTicks = 1e9;
    stepSim(s, [attack(m)]);
    // Wait for the wind-up to start, then let the allies finish it first.
    while (s.player.windupTicks === 0) stepSim(s);
    m.hp = 1;
    m.abilityTicks = 1;
    stepSim(s);
    expect(m.dead).toBe(true);
    expect(s.stats.lateShots).toBe(1);
    expect(events(s).some((ev) => ev.type === 'minionLost' && ev.value === 1)).toBe(true);
  });

  it('minions lose health faster on Hard', () => {
    const lost = (d: 'easy' | 'hard'): number => {
      const s = lastHitState(d);
      const wave = firstWave(s);
      const hp0 = wave.reduce((a, e) => a + e.hp, 0);
      runTicks(s, secondsToTicks(4));
      return hp0 - wave.reduce((a, e) => a + Math.max(0, e.hp), 0);
    };
    expect(lost('hard')).toBeGreaterThan(lost('easy'));
  });

  it('ends after the minute with no survival bonus', () => {
    const s = lastHitState();
    runTicks(s, RUN_TICKS);
    expect(s.status).toBe('won');
    expect(s.survivalBonus).toBe(0);
    expect(s.score).toBe(0);
    expect(s.stats.missed).toBeGreaterThan(15);
  });
});
