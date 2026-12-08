import type { Rect, SpawnEdge } from './types';

/**
 * The four sides of the playable rectangle, `inset` units inside it, in the order
 * left, right, top, bottom (the prototype's side index, so seeded arena runs match it).
 */
export function sideEdges(bounds: Rect, inset: number): SpawnEdge[] {
  const left = bounds.x + inset;
  const right = bounds.x + bounds.w - inset;
  const top = bounds.y + inset;
  const bottom = bounds.y + bounds.h - inset;
  return [
    { from: { x: left, y: bounds.y }, to: { x: left, y: bounds.y + bounds.h } },
    { from: { x: right, y: bounds.y }, to: { x: right, y: bounds.y + bounds.h } },
    { from: { x: bounds.x, y: top }, to: { x: bounds.x + bounds.w, y: top } },
    { from: { x: bounds.x, y: bottom }, to: { x: bounds.x + bounds.w, y: bottom } },
  ];
}
