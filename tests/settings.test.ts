import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  bindableKey,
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
      showRange: false,
      leftClickAttackMove: true,
      keys: { attackMove: 'q', stop: 'w', toggleRange: 'e' },
    });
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
