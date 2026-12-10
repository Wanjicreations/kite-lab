// Short-lived visual feedback driven by sim events: click rings, near-miss X,
// target ring pop, floating damage / score numbers, "auto cancelled".
// Fixed-size pool, so spawning effects never allocates.

import { DODGE, FX_LIFETIME } from '../config';
import type { SimEvent } from '../sim';
import { STANDARD, type Palette } from './palette';

type FxKind =
  | 'move'
  | 'amove'
  | 'atk'
  | 'miss'
  | 'cancel'
  | 'dmg'
  | 'kill'
  | 'puff'
  | 'boom'
  | 'lost'
  | 'wrong'
  | 'mark'
  | 'whiff';

interface Fx {
  active: boolean;
  kind: FxKind;
  x: number;
  y: number;
  t: number;
  val: number;
}

const POOL_SIZE = 128;
const BLAST_R = DODGE.blast.radius;
const FONT_NUMBER = 'bold 16px system-ui,sans-serif';
const FONT_CANCEL = 'bold 13px system-ui,sans-serif';

// Number labels are cached: only a handful of distinct values ever occur.
const labels = new Map<number, string>();
function label(sign: '-' | '+', v: number): string {
  const key = sign === '-' ? -v - 1 : v;
  let s = labels.get(key);
  if (s === undefined) {
    s = sign + v;
    labels.set(key, s);
  }
  return s;
}

export class FxSystem {
  private readonly pool: Fx[] = [];
  private next = 0;
  /** Set by the game alongside the renderer's palette. */
  palette: Palette = STANDARD;

  constructor() {
    for (let i = 0; i < POOL_SIZE; i++) {
      this.pool.push({ active: false, kind: 'move', x: 0, y: 0, t: 0, val: 0 });
    }
  }

  clear(): void {
    for (const f of this.pool) f.active = false;
  }

  /** Turns sim events into effects. */
  consume(events: readonly SimEvent[], count: number): void {
    for (let i = 0; i < count; i++) {
      const ev = events[i];
      switch (ev.type) {
        case 'moveOrder':
          this.add('move', ev.x, ev.y, 0);
          break;
        case 'attackMoveOrder':
          this.add('amove', ev.x, ev.y, 0);
          break;
        case 'attackOrder':
          this.add('atk', ev.x, ev.y, 0);
          break;
        case 'nearMiss':
          this.add('miss', ev.x, ev.y, 0);
          break;
        case 'cancel': // text above the player
          this.add('cancel', ev.x, ev.y - 30, 0);
          break;
        case 'damage':
          this.add('dmg', ev.x, ev.y - 26, ev.value);
          break;
        case 'kill':
          this.add('kill', ev.x, ev.y, ev.value);
          break;
        case 'boltBlocked':
          this.add('puff', ev.x, ev.y, 0);
          break;
        case 'wrongTarget':
          this.add('wrong', ev.x, ev.y, 0);
          break;
        case 'newMark':
          this.add('mark', ev.x, ev.y, 0);
          break;
        case 'minionLost':
          this.add('lost', ev.x, ev.y, ev.value);
          break;
        case 'blastLanded':
          this.add('boom', ev.x, ev.y, 0);
          break;
        case 'whiff':
          this.add('whiff', ev.x, ev.y, 0);
          break;
        default:
          break;
      }
    }
  }

  update(dt: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const f = this.pool[i];
      if (!f.active) continue;
      f.t += dt;
      if (f.t >= FX_LIFETIME) f.active = false;
    }
  }

  /** Ground-level effects, drawn under units. */
  drawUnder(ctx: CanvasRenderingContext2D): void {
    for (let i = 0; i < this.pool.length; i++) {
      const f = this.pool[i];
      if (!f.active) continue;
      const k = f.t / FX_LIFETIME;
      if (f.kind === 'move' || f.kind === 'amove') {
        if (k > 0.5) continue;
        const kk = k / 0.5;
        ctx.globalAlpha = 1 - kk;
        ctx.strokeStyle = f.kind === 'move' ? this.palette.moveRing : this.palette.attackMoveRing;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 16 * (1 - kk) + 4, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'puff') {
        if (k > 0.35) continue;
        const kk = k / 0.35;
        ctx.globalAlpha = 1 - kk;
        ctx.strokeStyle = this.palette.bolt;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 4 + 10 * kk, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'boom') {
        // A blast landing: a quick flash that fades outward from its circle.
        if (k > 0.4) continue;
        const kk = k / 0.4;
        ctx.globalAlpha = 1 - kk;
        ctx.strokeStyle = this.palette.blastEdge;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(f.x, f.y, BLAST_R + 18 * kk, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'miss') {
        if (k > 0.5) continue;
        ctx.globalAlpha = 1 - k * 2;
        ctx.strokeStyle = this.palette.nearMiss;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(f.x - 7, f.y - 7);
        ctx.lineTo(f.x + 7, f.y + 7);
        ctx.moveTo(f.x + 7, f.y - 7);
        ctx.lineTo(f.x - 7, f.y + 7);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  /**
   * Text and target pops, drawn over units. `place` sets the transform for an effect at
   * (x, y), so text stands upright (not squashed onto the ground) with an angled camera.
   */
  drawOver(ctx: CanvasRenderingContext2D, place: (x: number, y: number) => void): void {
    ctx.textAlign = 'center';
    for (let i = 0; i < this.pool.length; i++) {
      const f = this.pool[i];
      if (!f.active) continue;
      const k = f.t / FX_LIFETIME;
      place(f.x, f.y);
      switch (f.kind) {
        case 'dmg':
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = this.palette.damageText;
          ctx.font = FONT_NUMBER;
          ctx.fillText(label('-', f.val), f.x, f.y - k * 30);
          break;
        case 'kill':
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = this.palette.killText;
          ctx.font = FONT_NUMBER;
          ctx.fillText(label('+', f.val), f.x, f.y - 10 - k * 30);
          break;
        case 'wrong':
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = this.palette.cancelText;
          ctx.font = FONT_CANCEL;
          ctx.fillText('wrong target', f.x, f.y - 30 - k * 20);
          break;
        case 'mark':
          // The new mark announces itself with a shrinking ring.
          if (k > 0.5) break;
          ctx.globalAlpha = 1 - k / 0.5;
          ctx.strokeStyle = this.palette.enemy.priority;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(f.x, f.y, 70 - k * 90, 0, Math.PI * 2);
          ctx.stroke();
          break;
        case 'lost':
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = this.palette.missedText;
          ctx.font = FONT_CANCEL;
          ctx.fillText(f.val === 1 ? 'too late' : 'missed', f.x, f.y - 14 - k * 20);
          break;
        case 'whiff':
          // Above the fighter that missed: it is standing still now, so hit it.
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = this.palette.killText;
          ctx.font = FONT_CANCEL;
          ctx.fillText('dodged', f.x, f.y - 34 - k * 20);
          break;
        case 'cancel':
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = this.palette.cancelText;
          ctx.font = FONT_CANCEL;
          ctx.fillText('auto cancelled', f.x, f.y - k * 20);
          break;
        case 'atk':
          if (k > 0.4) break;
          ctx.globalAlpha = 1 - k / 0.4;
          ctx.strokeStyle = this.palette.attackPop;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(f.x, f.y, 26 - k * 25, 0, Math.PI * 2);
          ctx.stroke();
          break;
        default:
          break;
      }
    }
    ctx.globalAlpha = 1;
  }

  private add(kind: FxKind, x: number, y: number, val: number): void {
    // Reuse the oldest slot when the pool is full (round-robin).
    const f = this.pool[this.next];
    this.next = (this.next + 1) % POOL_SIZE;
    f.active = true;
    f.kind = kind;
    f.x = x;
    f.y = y;
    f.t = 0;
    f.val = val;
  }
}
