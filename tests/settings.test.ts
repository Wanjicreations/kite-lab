import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  bindableKey,
  clampAimDpi,
  clampAimSensitivity,
  clampAttackSpeed,
  rebindKey,
  sanitizeSettings,
} from '../src/settings';

describe('key rebinding', () => {
  it('binds a free key', () => {
    const keys = rebindKey(DEFAULT_SETTINGS.keys, 'stop', 'h');
    expect(keys).toEqual({ attackMove: 'a', stop: 'h', toggleRange: 'c' });
  });

  it('swaps when the key is already used by another action', () => {
    const keys = rebindKey(DEFAULT_SETTINGS.keys, 'attackMove', 's');
    expect(keys).toEqual({ attackMove: 's', stop: 'a', toggleRange: 'c' });
  });

  it('does not mutate the input', () => {
    const before = { ...DEFAULT_SETTINGS.keys };
    rebindKey(DEFAULT_SETTINGS.keys, 'stop', 'x');
    expect(DEFAULT_SETTINGS.keys).toEqual(before);
  });

  it('accepts single printable keys, lower-cased, and rejects reserved or named keys', () => {
    expect(bindableKey('Q')).toBe('q');
    expect(bindableKey('3')).toBe('3');
    expect(bindableKey('r')).toBeNull();
    expect(bindableKey('R')).toBeNull();
    expect(bindableKey(' ')).toBeNull();
    expect(bindableKey('Escape')).toBeNull();
    expect(bindableKey('F3')).toBeNull();
    expect(bindableKey('Shift')).toBeNull();
  });
});

describe('loading settings', () => {
  it('falls back to defaults for missing or garbage data', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('nope')).toEqual(DEFAULT_SETTINGS);
    expect(
      sanitizeSettings({
        difficulty: 'toString',
        volume: 'loud',
        attackSpeed: Number.NaN,
        showRange: 1,
        keys: { stop: 'Escape', attackMove: 42 },
      }),
    ).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps valid values and clamps volume', () => {
    const s = sanitizeSettings({
      mode: 'kite',
      map: 'grove',
      difficulty: 'hard',
      attackSpeed: 1.53,
      extraEnemies: false,
      colorblind: true,
      volume: 3,
      muted: true,
      lockCursor: false,
      mouseSpeed: 35,
      aimSensitivity: 0.8,
      aimDpi: 1600,
      showRange: false,
      leftClickAttackMove: true,
      keys: { attackMove: 'q', stop: 'w', toggleRange: 'e' },
    });
    expect(s).toEqual({
      mode: 'kite',
      map: 'grove',
      difficulty: 'hard',
      attackSpeed: 1.55,
      extraEnemies: false,
      colorblind: true,
      volume: 1,
      muted: true,
      lockCursor: false,
      mouseSpeed: 35,
      aimSensitivity: 0.8,
      aimDpi: 1600,
      showRange: false,
      leftClickAttackMove: true,
      keys: { attackMove: 'q', stop: 'w', toggleRange: 'e' },
    });
  });

  it('clamps aim sensitivity and DPI, and falls back to the defaults', () => {
    expect(sanitizeSettings({ aimSensitivity: 0 }).aimSensitivity).toBe(0.01);
    expect(sanitizeSettings({ aimSensitivity: 99 }).aimSensitivity).toBe(20);
    expect(sanitizeSettings({ aimSensitivity: 'fast' }).aimSensitivity).toBe(1);
    expect(clampAimSensitivity(1.23456)).toBe(1.235);
    expect(sanitizeSettings({ aimDpi: 5 }).aimDpi).toBe(100);
    expect(sanitizeSettings({}).aimDpi).toBe(800);
    expect(clampAimDpi(1600.4)).toBe(1600);
  });

  it('falls back to the default mode and map for unknown values', () => {
    const s = sanitizeSettings({ mode: 'speedrun', map: 'moon' });
    expect(s.mode).toBe(DEFAULT_SETTINGS.mode);
    expect(s.map).toBe(DEFAULT_SETTINGS.map);
  });

  it('clamps attack speed to 0.6-2.5 in 0.05 steps', () => {
    expect(sanitizeSettings({ attackSpeed: 0.1 }).attackSpeed).toBe(0.6);
    expect(sanitizeSettings({ attackSpeed: 9 }).attackSpeed).toBe(2.5);
    expect(sanitizeSettings({ attackSpeed: 1.2 }).attackSpeed).toBe(1.2);
    expect(clampAttackSpeed(0.95)).toBe(0.95);
  });

  it('never ends up with two actions on the same key', () => {
    const s = sanitizeSettings({ keys: { attackMove: 'x', stop: 'x', toggleRange: 'x' } });
    const used = Object.values(s.keys);
    expect(new Set(used).size).toBe(used.length);
  });
});

describe('mouse sensitivity', () => {
  it('defaults to your Windows speed (null)', () => {
    expect(DEFAULT_SETTINGS.mouseSpeed).toBeNull();
    expect(sanitizeSettings({}).mouseSpeed).toBeNull();
  });

  it('keeps 0..100 in steps of 5, rounding and clamping anything else', () => {
    expect(sanitizeSettings({ mouseSpeed: 0 }).mouseSpeed).toBe(0);
    expect(sanitizeSettings({ mouseSpeed: 45 }).mouseSpeed).toBe(45);
    expect(sanitizeSettings({ mouseSpeed: 47 }).mouseSpeed).toBe(45);
    expect(sanitizeSettings({ mouseSpeed: 48 }).mouseSpeed).toBe(50);
    expect(sanitizeSettings({ mouseSpeed: 140 }).mouseSpeed).toBe(100);
    expect(sanitizeSettings({ mouseSpeed: -3 }).mouseSpeed).toBe(0);
    expect(sanitizeSettings({ mouseSpeed: 'fast' }).mouseSpeed).toBeNull();
  });

  it('maps each step of 5 to one Windows pointer-speed level, 50 = the default 10', () => {
    const { speedLevel } = createRequire(import.meta.url)('../electron/mouse-speed.cjs') as {
      speedLevel: (v: number) => number;
    };
    expect([0, 5, 10, 45, 50, 55, 100].map(speedLevel)).toEqual([1, 1, 2, 9, 10, 11, 20]);
  });
});
