import { CLICK, TARGET } from '../config';
import { emit } from './emit';
import { enemyAt, findAlive, inAttackRange } from './enemies';
import { cancelWindup, issueAttack, issueMove } from './player';
import type { Enemy, SimState } from './state';

// Input is turned into these commands, queued, and applied at the start of the
// next tick. `time` is the input timestamp (ms) for replays; the sim ignores it.

export interface MoveCommand {
  type: 'move';
  x: number;
  y: number;
  /** Right button is held: keep updating the destination to the cursor. */
  hold: boolean;
  /** The click landed near (but not on) an enemy. Counts against accuracy. */
  nearMiss: boolean;
  time: number;
}

export interface AttackTargetCommand {
  type: 'attackTarget';
  targetId: number;
  /** Click position, used as a move fallback if the target is already gone. */
  x: number;
  y: number;
  time: number;
}

export interface AttackMoveCommand {
  type: 'attackMove';
  x: number;
  y: number;
  time: number;
}

export interface StopCommand {
  type: 'stop';
  time: number;
}

/** Right button released (or focus lost): stop following the cursor. */
export interface ReleaseCommand {
  type: 'release';
  time: number;
}

/** Latest cursor position in world units. Input sends at most one per tick. */
export interface CursorCommand {
  type: 'cursor';
  x: number;
  y: number;
  time: number;
}

export type Command =
  | MoveCommand
  | AttackTargetCommand
  | AttackMoveCommand
  | StopCommand
  | ReleaseCommand
  | CursorCommand;

/**
 * Turns a right-click at a world point into a command, hit-testing against the
 * current state: on an enemy (radius + 4) → attack it; otherwise move there,
 * flagged as a near-miss if within radius + 34 of an enemy.
 */
export function resolveRightClick(
  state: SimState,
  x: number,
  y: number,
  time: number,
  lift = 0,
): MoveCommand | AttackTargetCommand {
  const hit = enemyAt(state, x, y, CLICK.targetTolerance, lift);
  if (hit) return { type: 'attackTarget', targetId: hit.id, x, y, time };
  const near = enemyAt(state, x, y, CLICK.nearMissTolerance, lift) !== null;
  return { type: 'move', x, y, hold: true, nearMiss: near, time };
}

/** The in-range enemy closest to (x, y), or null. */
function attackMovePick(state: SimState, x: number, y: number): Enemy | null {
  let best: Enemy | null = null;
  let bestD = Infinity;
  for (const e of state.enemies) {
    if (e.dead || !inAttackRange(state.player, e)) continue;
    const d = Math.hypot(x - e.x, y - e.y);
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  return best;
}

function groundMove(state: SimState, x: number, y: number, hold: boolean, nearMiss: boolean) {
  if (nearMiss) {
    state.stats.nearMiss++;
    emit(state, 'nearMiss', x, y);
  }
  issueMove(state, x, y, false);
  emit(state, 'moveOrder', x, y, nearMiss ? 1 : 0);
  state.holdMove = hold;
}

/** Target focus: switching to the marked unit is right; to any other unit, wrong. */
function judgeTarget(state: SimState, e: Enemy): void {
  if (state.player.target === e) return;
  if (e.kind === 'priority') {
    state.stats.rightTargets++;
  } else {
    state.stats.wrongTargets++;
    state.score = Math.max(0, state.score - TARGET.wrongPenalty);
    emit(state, 'wrongTarget', e.x, e.y);
  }
}

export function applyCommand(state: SimState, cmd: Command): void {
  switch (cmd.type) {
    case 'move':
      state.stats.actions++;
      groundMove(state, cmd.x, cmd.y, cmd.hold, cmd.nearMiss);
      break;

    case 'attackTarget': {
      state.stats.actions++;
      const e = findAlive(state, cmd.targetId);
      if (e) {
        state.stats.clean++;
        emit(state, 'targetClick', cmd.x, cmd.y);
        if (state.mode === 'target') judgeTarget(state, e);
        issueAttack(state, e);
        emit(state, 'attackOrder', e.x, e.y);
        state.holdMove = false;
      } else {
        groundMove(state, cmd.x, cmd.y, true, false);
      }
      break;
    }

    case 'attackMove': {
      state.stats.actions++;
      const e = attackMovePick(state, cmd.x, cmd.y);
      if (e) {
        if (state.mode === 'target') judgeTarget(state, e);
        issueAttack(state, e);
        emit(state, 'attackOrder', e.x, e.y);
      } else {
        issueMove(state, cmd.x, cmd.y, true);
        emit(state, 'attackMoveOrder', cmd.x, cmd.y);
      }
      break;
    }

    case 'stop': {
      state.stats.actions++;
      cancelWindup(state);
      const p = state.player;
      p.hasDest = false;
      p.target = null;
      p.attackMove = false;
      state.holdMove = false;
      break;
    }

    case 'release':
      state.holdMove = false;
      break;

    case 'cursor':
      state.cursorX = cmd.x;
      state.cursorY = cmd.y;
      break;
  }
}
