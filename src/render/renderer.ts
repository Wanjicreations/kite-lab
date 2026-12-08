// Draws the world from sim state. Read-only: never mutates the state.
// Positions are interpolated between the previous and current tick by `alpha`.

import { ATTACK_INTERVAL_TICKS, PLAYER, WINDUP_TICKS } from '../config';
import type { Viewport } from '../core/viewport';
import type { MapDef } from '../maps/types';
import type { Enemy, SimState } from '../sim';
import { ArenaLayer } from './arena-layer';
import type { FxSystem } from './fx';
import { drawHud, type HudInfo } from './hud';

export interface RenderOptions extends HudInfo {
  showRange: boolean;
  /** Enemy under the cursor (hover highlight), if any. */
  hover: Enemy | null;
}

const ENEMY_COLORS: Record<string, string> = {
  grunt: '#d9534f',
  runner: '#f0883e',
  tank: '#a371f7',
};

const TAU = Math.PI * 2;
const DASH = [6, 8];
const NO_DASH: number[] = [];
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly arena: ArenaLayer;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: Viewport,
    private readonly map: MapDef,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not supported');
    this.ctx = ctx;
    this.arena = new ArenaLayer(map);
  }

  /** The canvas 2D context, for overlays drawn after the world (e.g. the F3 panel). */
  get context(): CanvasRenderingContext2D {
    return this.ctx;
  }

  draw(s: SimState | null, alpha: number, fx: FxSystem, opts: RenderOptions): void {
    const { ctx, view, map } = this;
    this.arena.draw(ctx, view, this.canvas.width, this.canvas.height);
    if (!s) return;
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);

    const p = s.player;
    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);

    if (opts.showRange) {
      ctx.strokeStyle = 'rgba(120,200,255,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, PLAYER.range, 0, TAU);
      ctx.stroke();
    }

    if (p.hasDest && !p.target) {
      ctx.strokeStyle = p.attackMove ? 'rgba(255,110,110,0.35)' : 'rgba(120,255,160,0.3)';
      ctx.setLineDash(DASH);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(p.destX, p.destY);
      ctx.stroke();
      ctx.setLineDash(NO_DASH);
    }

    fx.drawUnder(ctx);
    for (const e of s.enemies) this.drawEnemy(e, alpha, e === p.target, e === opts.hover);
    this.drawProjectiles(s, alpha);
    this.drawPlayer(s, px, py, alpha);
    fx.drawOver(ctx);
    drawHud(ctx, s, map, opts);
  }

  private drawEnemy(e: Enemy, alpha: number, targeted: boolean, hovered: boolean): void {
    const ctx = this.ctx;
    const x = lerp(e.prevX, e.x, alpha);
    const y = lerp(e.prevY, e.y, alpha);
    const pop = Math.min(1, e.age / 0.25);

    ctx.globalAlpha = pop;
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : (ENEMY_COLORS[e.kind] ?? '#d9534f');
    ctx.beginPath();
    ctx.arc(x, y, e.radius * (0.6 + 0.4 * pop), 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // HP pips
    const pw = 8;
    const gap = 2;
    const tw = e.maxHp * pw + (e.maxHp - 1) * gap;
    for (let i = 0; i < e.maxHp; i++) {
      ctx.fillStyle = i < e.hp ? '#e5534b' : 'rgba(255,255,255,0.15)';
      ctx.fillRect(x - tw / 2 + i * (pw + gap), y - e.radius - 12, pw, 4);
    }
    ctx.globalAlpha = 1;

    if (targeted) {
      ctx.strokeStyle = '#ff4d4d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, e.radius + 6, 0, TAU);
      ctx.stroke();
    } else if (hovered) {
      ctx.strokeStyle = 'rgba(255,120,120,0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, e.radius + 5, 0, TAU);
      ctx.stroke();
    }
  }

  private drawProjectiles(s: SimState, alpha: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#ffd76a';
    for (const pr of s.projectiles) {
      ctx.beginPath();
      ctx.arc(lerp(pr.prevX, pr.x, alpha), lerp(pr.prevY, pr.y, alpha), 5, 0, TAU);
      ctx.fill();
    }
  }

  private drawPlayer(s: SimState, x: number, y: number, alpha: number): void {
    const ctx = this.ctx;
    const p = s.player;
    const R = PLAYER.radius;

    ctx.fillStyle = p.hurt > 0 ? '#ff8080' : '#4aa3ff';
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#cfe6ff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(p.facing) * (R + 8), y + Math.sin(p.facing) * (R + 8));
    ctx.stroke();

    // Gold wind-up arc. While winding up, the next tick removes one more tick of
    // wind-up, so blend toward it by alpha for a smooth sweep.
    if (p.windupTicks > 0) {
      const k = Math.min(1, (WINDUP_TICKS - p.windupTicks + alpha) / WINDUP_TICKS);
      ctx.strokeStyle = '#ffcc4d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, R + 7, -Math.PI / 2, -Math.PI / 2 + k * TAU);
      ctx.stroke();
    }

    // Attack-timer bar under the player.
    const bw = 46;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - bw / 2, y + R + 8, bw, 5);
    const ready = p.cooldownTicks <= 0;
    const fill = ready
      ? 1
      : Math.min(1, 1 - Math.max(0, p.cooldownTicks - alpha) / ATTACK_INTERVAL_TICKS);
    ctx.fillStyle = ready ? '#7ee787' : '#58a6ff';
    ctx.fillRect(x - bw / 2, y + R + 8, bw * fill, 5);
  }
}
