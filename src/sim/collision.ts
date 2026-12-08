import type { MapDef } from '../maps/types';
import { clamp, type Pos } from './math';

/**
 * Pushes a circle of radius `r` out of every pillar, then clamps it inside the
 * playable bounds. Same order as the prototype (pillars first, then bounds).
 */
export function resolveCircle(o: Pos, r: number, map: MapDef): void {
  for (const pl of map.pillars) {
    const dx = o.x - pl.x;
    const dy = o.y - pl.y;
    const d = Math.hypot(dx, dy);
    const min = pl.r + r;
    if (d < min && d > 0.0001) {
      o.x = pl.x + (dx / d) * min;
      o.y = pl.y + (dy / d) * min;
    }
  }
  const b = map.bounds;
  o.x = clamp(o.x, b.x + r, b.x + b.w - r);
  o.y = clamp(o.y, b.y + r, b.y + b.h - r);
}

export function clampXToBounds(x: number, map: MapDef): number {
  return clamp(x, map.bounds.x, map.bounds.x + map.bounds.w);
}

export function clampYToBounds(y: number, map: MapDef): number {
  return clamp(y, map.bounds.y, map.bounds.y + map.bounds.h);
}
