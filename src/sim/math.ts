export interface Pos {
  x: number;
  y: number;
}

export const dist = (ax: number, ay: number, bx: number, by: number): number =>
  Math.hypot(ax - bx, ay - by);

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * Moves `o` toward (x, y) by at most speed * dt.
 * Returns the distance to the point *before* moving (0 if already there).
 */
export function moveToward(o: Pos, x: number, y: number, speed: number, dt: number): number {
  const dx = x - o.x;
  const dy = y - o.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.001) return 0;
  const step = Math.min(d, speed * dt);
  o.x += (dx / d) * step;
  o.y += (dy / d) * step;
  return d;
}

/** Removes items flagged by `isGone` in place, keeping order; removed items go into `pool`. */
export function recycleInPlace<T>(arr: T[], pool: T[], isGone: (item: T) => boolean): void {
  let w = 0;
  for (let r = 0; r < arr.length; r++) {
    const item = arr[r];
    if (isGone(item)) pool.push(item);
    else arr[w++] = item;
  }
  arr.length = w;
}
