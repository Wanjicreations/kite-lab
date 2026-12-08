// Short-lived visual feedback driven by sim events: click rings, near-miss X,
// target ring pop, floating damage / score numbers, "auto cancelled".
// Fixed-size pool, so spawning effects never allocates.

import { FX_LIFETIME } from '../config';
import type { SimEvent } from '../sim';

type FxKind = 'move' | 'amove' | 'atk' | 'miss' | 'cancel' | 'dmg' | 'kill' | 'puff';

interface Fx {
  active: boolean;
  kind: FxKind;
  x: number;
  y: number;
  t: number;
  val: number;
}

const POOL_SIZE = 128;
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
        default:
          break;
      }
    }
  }

  update(dt: number): void {
    for (const f of this.pool) {
      if (!f.active) continue;
      f.t += dt;
      if (f.t >= FX_LIFETIME) f.active = false;
    }
  }

  /** Ground-level effects, drawn under units. */
  drawUnder(ctx: CanvasRenderingContext2D): void {
    for (const f of this.pool) {
      if (!f.active) continue;
      const k = f.t / FX_LIFETIME;
      if (f.kind === 'move' || f.kind === 'amove') {
        if (k > 0.5) continue;
        const kk = k / 0.5;
        ctx.globalAlpha = 1 - kk;
        ctx.strokeStyle = f.kind === 'move' ? 'rgb(110,255,150)' : 'rgb(255,100,100)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 16 * (1 - kk) + 4, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'puff') {
        if (k > 0.35) continue;
        const kk = k / 0.35;
        ctx.globalAlpha = 1 - kk;
        ctx.strokeStyle = 'rgb(255,122,198)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 4 + 10 * kk, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'miss') {
        if (k > 0.5) continue;
        ctx.globalAlpha = 1 - k * 2;
        ctx.strokeStyle = 'rgb(255,200,60)';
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

  /** Text and target pops, drawn over units. */
  drawOver(ctx: CanvasRenderingContext2D): void {
    ctx.textAlign = 'center';
    for (const f of this.pool) {
      if (!f.active) continue;
      const k = f.t / FX_LIFETIME;
      switch (f.kind) {
        case 'dmg':
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = 'rgb(255,90,90)';
          ctx.font = FONT_NUMBER;
          ctx.fillText(label('-', f.val), f.x, f.y - k * 30);
          break;
        case 'kill':
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = 'rgb(200,155,60)';
          ctx.font = FONT_NUMBER;
          ctx.fillText(label('+', f.val), f.x, f.y - 10 - k * 30);
          break;
        case 'cancel':
          ctx.globalAlpha = 1 - k;
          ctx.fillStyle = 'rgb(255,200,60)';
          ctx.font = FONT_CANCEL;
          ctx.fillText('auto cancelled', f.x, f.y - k * 20);
          break;
        case 'atk':
          if (k > 0.4) break;
          ctx.globalAlpha = 1 - k / 0.4;
          ctx.strokeStyle = 'rgb(255,80,80)';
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
