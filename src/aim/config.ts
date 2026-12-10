// Aim mode tuning. World units are metres; the player stands at the origin looking
// down -z at a wall of targets.

import type { DifficultyKey } from '../config';

export const AIM = {
  /** Seconds per run. */
  duration: 60,
  /** Camera height above the floor. */
  eyeHeight: 1.7,
  /** The room: x in [-halfWidth, halfWidth], y in [0, height], z in [-depth, back]. */
  room: { halfWidth: 9, height: 7, depth: 15, back: 4 },
  /** Targets sit on a grid in a plane this far in front of the player. */
  targetDistance: 10,
  /** Grid of target slots, centred on the view straight ahead. */
  grid: { cols: 5, rows: 4, spacingX: 1.6, spacingY: 1.3 },
  /** Targets alive at once. */
  targets: 3,
  /** Target radius (m). At 10 m that is about 3.1°, 2.6° and 1.9° from centre to edge. */
  radius: { easy: 0.55, normal: 0.45, hard: 0.33 } as Readonly<Record<DifficultyKey, number>>,
  hitPoints: 100,
  missPenalty: 50,
  /** Horizontal field of view (degrees). */
  fov: 103,
  /** Degrees of turn per mouse count at mouse sensitivity 50 (a common shooter scale). */
  yawPerCount: 0.022,
  /** Looking further up or down than this is clamped (degrees). */
  maxPitch: 89,
  /** Seconds a new target takes to grow to full size (it can be hit straight away). */
  spawnGrow: 0.12,
} as const;

/** Mouse DPI, used only to show the sensitivity as cm per full turn. */
export const AIM_DPI = { min: 100, max: 32000, default: 800 } as const;

/**
 * How much the mouse sensitivity slider (0..100, steps of 5) scales movement. Each step
 * of 5 is one of Windows' 20 pointer-speed levels and uses that level's multiplier, so
 * turning in Aim mode speeds up exactly as the cursor does: 50 is 1x, 100 is 3.5x.
 */
const LEVEL_MULTIPLIER = [
  0.03125, 0.0625, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5,
  2.75, 3, 3.25, 3.5,
] as const;

export function turnMultiplier(slider: number): number {
  const level = Math.max(1, Math.round(Math.min(100, Math.max(0, slider)) / 5));
  return LEVEL_MULTIPLIER[level - 1];
}

/** Centimetres of mouse travel for a full 360° turn at a slider value and DPI. */
export function cmPer360(slider: number, dpi: number): number {
  const counts = 360 / (AIM.yawPerCount * turnMultiplier(slider));
  return (counts / dpi) * 2.54;
}
