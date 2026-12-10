// Target-focus mode: a tight group of harmless units drifts around the arena, its
// members turning on two rings so they keep sliding over each other. One unit is
// marked; when it dies, the group refills and another unit takes the mark.

import { DT, ENEMY_TYPES, TARGET } from '../config';
import { nextFloat, nextInt } from '../core/rng';
import { placeInOpen, resolveCircle } from './collision';
import { emit } from './emit';
import { addEnemy } from './enemies';
import { moveToward } from './math';
import { travel } from './path';
import type { Enemy, SimState } from './state';

/** Golden angle: spreads slots evenly around each ring whatever the group size. */
const SLOT_ANGLE = 2.399963;

/** Reused scratch point for keeping the group's destination out of pillars. */
const dest = { x: 0, y: 0 };

function slotX(state: SimState, slot: number): number {
  const ring = slot % 2 === 0 ? TARGET.innerRing : TARGET.outerRing;
  const turn = (slot % 2 === 0 ? 1 : -1) * TARGET.spin * state.time;
  return state.group.x + Math.cos(slot * SLOT_ANGLE + turn) * ring;
}

function slotY(state: SimState, slot: number): number {
  const ring = slot % 2 === 0 ? TARGET.innerRing : TARGET.outerRing;
  const turn = (slot % 2 === 0 ? 1 : -1) * TARGET.spin * state.time;
  return state.group.y + Math.sin(slot * SLOT_ANGLE + turn) * ring;
}

/** Closest the straight path from the group to `dest` comes to the player. */
function pathClearance(state: SimState): number {
  const g = state.group;
  const p = state.player;
  const vx = dest.x - g.x;
  const vy = dest.y - g.y;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - g.x) * vx + (p.y - g.y) * vy) / len2)) : 0;
  return Math.hypot(g.x + vx * t - p.x, g.y + vy * t - p.y);
}

/** A random spot whose path doesn't run into the player (the best of a few tries). */
function pickDestination(state: SimState): void {
  const b = state.map.bounds;
  const m = TARGET.margin;
  let bestX = state.group.x;
  let bestY = state.group.y;
  let best = -1;
  for (let i = 0; i < 8 && best < TARGET.keepAway; i++) {
    dest.x = b.x + m + nextFloat(state.rng) * (b.w - 2 * m);
    dest.y = b.y + m + nextFloat(state.rng) * (b.h - 2 * m);
    resolveCircle(dest, TARGET.outerRing + 30, state.map);
    placeInOpen(dest, TARGET.outerRing + 30, state.map);
    const c = pathClearance(state);
    if (c > best) {
      best = c;
      bestX = dest.x;
      bestY = dest.y;
    }
  }
  state.group.destX = bestX;
  state.group.destY = bestY;
}

/** Brings the group back to full size; new units take the free slots. */
function refill(state: SimState): void {
  const size = TARGET.groupSize[state.difficultyKey];
  for (let slot = 0; slot < size; slot++) {
    let taken = false;
    for (const e of state.enemies) if (!e.dead && e.slot === slot) taken = true;
    if (taken) continue;
    const e = addEnemy(state, 'decoy', slotX(state, slot), slotY(state, slot));
    e.slot = slot;
  }
}

function markOne(state: SimState): void {
  let count = 0;
  for (const e of state.enemies) if (!e.dead) count++;
  let pick = nextInt(state.rng, count);
  for (const e of state.enemies) {
    if (e.dead) continue;
    if (pick-- === 0) {
      e.kind = 'priority';
      e.score = ENEMY_TYPES.priority.score;
      e.hp = e.maxHp;
      state.markTick = state.tick;
      emit(state, 'newMark', e.x, e.y);
      return;
    }
  }
}

function liveMark(state: SimState): Enemy | null {
  for (const e of state.enemies) if (!e.dead && e.kind === 'priority') return e;
  return null;
}

export function updateFocus(state: SimState): void {
  // A missing mark means it was just killed (or the run just started).
  if (!liveMark(state)) {
    if (state.markTick >= 0) {
      state.stats.marks++;
      state.stats.markTicks += state.tick - state.markTick;
    }
    refill(state);
    markOne(state);
  } else {
    refill(state);
  }

  const g = state.group;
  const p = state.player;
  const speed = TARGET.groupSpeed * state.difficulty.speed;
  const dx = g.x - p.x;
  const dy = g.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < TARGET.keepAway && d > 0.001) {
    // Too close: back straight away from the player, then head somewhere new.
    moveToward(g, g.x + dx / d, g.y + dy / d, speed, DT);
    resolveCircle(g, TARGET.outerRing, state.map);
    g.destX = g.x;
    g.destY = g.y;
  } else if (travel(state, g, TARGET.outerRing, g.destX, g.destY, speed) === 0) {
    pickDestination(state);
  }

  for (const e of state.enemies) {
    if (e.dead) continue;
    e.age += DT;
    if (e.flash > 0) e.flash -= DT;
    moveToward(e, slotX(state, e.slot), slotY(state, e.slot), e.speed, DT);
    resolveCircle(e, e.radius, state.map);
  }
}
