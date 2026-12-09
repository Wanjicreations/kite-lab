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

  it('colour-blind colours differ between kinds that share a mode', () => {
    // Okabe-Ito has few colours, so modes reuse them; no mode shows two kinds alike.
    const groups: (keyof typeof ENEMY_TYPES)[][] = [
      ['grunt', 'runner', 'tank', 'dasher', 'spitter'],
      ['brawler', 'dasher', 'spitter'],
      ['melee', 'ranged'],
    ];
    for (const kinds of groups) {
      const colours = kinds.map((k) => COLORBLIND.enemy[k]);
      expect(new Set(colours).size).toBe(colours.length);
    }
  });
});
