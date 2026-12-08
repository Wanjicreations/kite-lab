import { describe, expect, it } from 'vitest';
import { ENEMY_TYPES } from '../src/config';
import { COLORBLIND, STANDARD } from '../src/render/palette';

describe('palettes', () => {
  it('both palettes define the same entries', () => {
    expect(Object.keys(COLORBLIND).sort()).toEqual(Object.keys(STANDARD).sort());
  });

  it('every enemy kind has a colour in both palettes', () => {
    for (const kind of Object.keys(ENEMY_TYPES)) {
      expect(STANDARD.enemy[kind as keyof typeof ENEMY_TYPES]).toMatch(/^#/);
      expect(COLORBLIND.enemy[kind as keyof typeof ENEMY_TYPES]).toMatch(/^#/);
    }
  });

  it('colour-blind enemy colours are all different', () => {
    const colours = Object.values(COLORBLIND.enemy);
    expect(new Set(colours).size).toBe(colours.length);
  });
});
