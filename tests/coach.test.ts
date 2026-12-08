import { describe, expect, it } from 'vitest';
import { coachingTip, dodgeTip, focusTip, lastHitTip } from '../src/coach';
import type { StatsSummary } from '../src/sim';

/** A strong, clean run; each test makes one thing worse. */
const good = (patch: Partial<StatsSummary> = {}): StatsSummary => ({
  timeSurvived: 60,
  kills: 25,
  shots: 45,
  targetClicks: 30,
  accuracy: 93,
  kiteEfficiency: 72,
  uptime: 80,
  cancels: 1,
  damageTaken: 20,
  apm: 120,
  dodgeChances: 0,
  dodged: 0,
  dodgeHits: 0,
  csPercent: 0,
  missed: 0,
  lateShots: 0,
  marks: 0,
  markTime: 0,
  wrongTargets: 0,
  rightTarget: 0,
  ...patch,
});

describe('coaching tip', () => {
  it('praises a clean run', () => {
    expect(coachingTip(good(), true).area).toBe('none');
  });

  it('many cancels -> wait for the gold arc', () => {
    const tip = coachingTip(good({ cancels: 12 }), true);
    expect(tip.area).toBe('cancels');
    expect(tip.text).toMatch(/gold arc/);
    expect(tip.text).toMatch(/12 autos/);
  });

  it('low accuracy -> aim tip', () => {
    expect(coachingTip(good({ accuracy: 45 }), true).area).toBe('accuracy');
  });

  it('standing still between autos -> kiting tip', () => {
    expect(coachingTip(good({ kiteEfficiency: 12 }), true).area).toBe('kiting');
  });

  it('low uptime -> stay in range', () => {
    expect(coachingTip(good({ uptime: 25 }), true).area).toBe('uptime');
  });

  it('getting hit by lunges and bolts -> sidestep tip', () => {
    const tip = coachingTip(good({ dodgeChances: 10, dodged: 30 }), true);
    expect(tip.area).toBe('dodging');
    expect(tip.text).toMatch(/30%/);
  });

  it('ignores dodging with too few lunges and bolts to judge', () => {
    expect(coachingTip(good({ dodgeChances: 3, dodged: 0 }), true).area).toBe('none');
  });

  it('caught early -> survival tip, even with good mechanics', () => {
    const tip = coachingTip(good({ timeSurvived: 14 }), false);
    expect(tip.area).toBe('survival');
    expect(tip.text).toMatch(/14s/);
  });

  it('picks the worst of several weak areas', () => {
    expect(coachingTip(good({ accuracy: 70, kiteEfficiency: 5 }), true).area).toBe('kiting');
    expect(coachingTip(good({ accuracy: 30, kiteEfficiency: 45 }), true).area).toBe('accuracy');
  });

  it('ignores stats with too little data to judge', () => {
    const tiny = good({ targetClicks: 2, accuracy: 0, shots: 1, kiteEfficiency: 0, cancels: 1 });
    expect(coachingTip(tiny, true).area).toBe('none');
  });
});

describe('skillshot-dodge tip', () => {
  const dodge = (patch: Partial<StatsSummary>) =>
    good({ dodgeChances: 40, dodgeHits: 2, dodged: 95, apm: 90, ...patch });

  it('praises a clean run', () => {
    expect(dodgeTip(dodge({}), true).area).toBe('none');
  });

  it('points at shots that got through', () => {
    const tip = dodgeTip(dodge({ dodgeHits: 14, dodged: 65 }), true);
    expect(tip.area).toBe('dodging');
    expect(tip.text).toContain('14 of 40');
  });

  it('puts an early death first', () => {
    expect(dodgeTip(dodge({ timeSurvived: 20, dodged: 50 }), false).area).toBe('survival');
  });
});

describe('last-hitting tip', () => {
  const lh = (patch: Partial<StatsSummary>) =>
    good({ kills: 26, missed: 4, csPercent: 87, lateShots: 1, cancels: 0, ...patch });

  it('praises a clean run', () => {
    expect(lastHitTip(lh({})).area).toBe('none');
  });

  it('spots late shots first', () => {
    const tip = lastHitTip(lh({ kills: 16, missed: 14, csPercent: 53, lateShots: 7 }));
    expect(tip.area).toBe('lasthit');
    expect(tip.text).toContain('on its way');
  });

  it('otherwise points at minions left alone', () => {
    const tip = lastHitTip(lh({ kills: 16, missed: 14, csPercent: 53, lateShots: 1 }));
    expect(tip.text).toContain('without a shot on the way');
  });
});

describe('target-focus tip', () => {
  const tf = (patch: Partial<StatsSummary>) =>
    good({ marks: 14, markTime: 3.2, wrongTargets: 1, rightTarget: 95, accuracy: 92, ...patch });

  it('praises a clean run', () => {
    expect(focusTip(tf({}), 1.11).area).toBe('none');
  });

  it('puts wrong targets first', () => {
    const tip = focusTip(tf({ wrongTargets: 6, rightTarget: 70, markTime: 9 }), 1.11);
    expect(tip.text).toContain('6 attack orders');
  });

  it('then slow kills, judged by attack speed', () => {
    expect(focusTip(tf({ markTime: 6 }), 1.11).text).toContain('6.0s to kill');
    // The same time is fine at a slow attack speed.
    expect(focusTip(tf({ markTime: 6 }), 1.8).area).toBe('none');
  });
});
