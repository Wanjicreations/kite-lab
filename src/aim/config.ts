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
  /** Degrees of turn per mouse count at sensitivity 1 (a common shooter scale). */
  yawPerCount: 0.022,
  /** Looking further up or down than this is clamped (degrees). */
  maxPitch: 89,
  /** Seconds a new target takes to grow to full size (it can be hit straight away). */
  spawnGrow: 0.12,
} as const;

/** Aim sensitivity setting: the multiplier on AIM.yawPerCount. */
export const AIM_SENS = { min: 0.01, max: 20, default: 1 } as const;

/** Mouse DPI, used only to show the sensitivity as cm per full turn. */
export const AIM_DPI = { min: 100, max: 32000, default: 800 } as const;

/** Centimetres of mouse travel for a full 360° turn. */
export function cmPer360(sensitivity: number, dpi: number): number {
  const counts = 360 / (AIM.yawPerCount * sensitivity);
  return (counts / dpi) * 2.54;
}
