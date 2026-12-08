// Draws the world from sim state. Read-only: never mutates the state.
// Positions are interpolated between the previous and current tick by `alpha`.

import { DASHER, PLAYER, SPITTER, secondsToTicks } from '../config';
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
  dasher: '#2fbfa8',
  spitter: '#db61a2',
};

const DASH_WINDUP_TICKS = secondsToTicks(DASHER.windup);
const SPIT_WINDUP_TICKS = secondsToTicks(SPITTER.windup);
/** Length of a spitter's aim line while it winds up. */
const AIM_LINE = 170;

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
    for (const e of s.enemies) if (e.mode === 'windup') this.drawTelegraph(e, alpha);
    for (const e of s.enemies) this.drawEnemy(e, alpha, e === p.target, e === opts.hover);
    this.drawProjectiles(s, alpha);
    this.drawBolts(s, alpha);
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
    // A dasher catching its breath after a lunge gets a light outline: free hits.
    ctx.strokeStyle = e.mode === 'recover' ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (e.kind === 'dasher' || e.kind === 'spitter') this.drawMarker(e, x, y, pop);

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

  /** Shape inside the body, so kinds differ by more than colour. */
  private drawMarker(e: Enemy, x: number, y: number, pop: number): void {
    const ctx = this.ctx;
    const r = e.radius * (0.6 + 0.4 * pop);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    if (e.kind === 'dasher') {
      // Arrowhead pointing where it is heading.
      const ax = e.aimX;
      const ay = e.aimY;
      ctx.moveTo(x + ax * r * 0.7, y + ay * r * 0.7);
      ctx.lineTo(x - ax * r * 0.4 - ay * r * 0.5, y - ay * r * 0.4 + ax * r * 0.5);
      ctx.lineTo(x - ax * r * 0.4 + ay * r * 0.5, y - ay * r * 0.4 - ax * r * 0.5);
      ctx.closePath();
      ctx.fill();
    } else {
      // Ring with a muzzle dot toward its aim.
      ctx.arc(x, y, r * 0.45, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(x + e.aimX * r * 0.45, y + e.aimY * r * 0.45, 3, 0, TAU);
      ctx.fill();
    }
  }

  /** The warning before an attack: a dasher's lane, or a spitter's aim line. */
  private drawTelegraph(e: Enemy, alpha: number): void {
    const ctx = this.ctx;
    const x = lerp(e.prevX, e.x, alpha);
    const y = lerp(e.prevY, e.y, alpha);
    const ax = e.aimX;
    const ay = e.aimY;
    if (e.kind === 'dasher') {
      const k = Math.min(1, (DASH_WINDUP_TICKS - e.modeTicks + alpha) / DASH_WINDUP_TICKS);
      const len = DASHER.dashDistance + e.radius;
      const w = e.radius;
      const ex = x + ax * len;
      const ey = y + ay * len;
      ctx.beginPath();
      ctx.moveTo(x - ay * w, y + ax * w);
      ctx.lineTo(ex - ay * w, ey + ax * w);
      ctx.lineTo(ex + ay * w, ey - ax * w);
      ctx.lineTo(x + ay * w, y - ax * w);
      ctx.closePath();
      ctx.fillStyle = 'rgba(47,191,168,0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(47,191,168,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // The lane fills from the dasher outward; full = it goes now.
      const fx = x + ax * len * k;
      const fy = y + ay * len * k;
      ctx.beginPath();
      ctx.moveTo(x - ay * w, y + ax * w);
      ctx.lineTo(fx - ay * w, fy + ax * w);
      ctx.lineTo(fx + ay * w, fy - ax * w);
      ctx.lineTo(x + ay * w, y - ax * w);
      ctx.closePath();
      ctx.fillStyle = 'rgba(47,191,168,0.28)';
      ctx.fill();
    } else if (e.kind === 'spitter') {
      const k = Math.min(1, (SPIT_WINDUP_TICKS - e.modeTicks + alpha) / SPIT_WINDUP_TICKS);
      ctx.strokeStyle = 'rgba(219,97,162,0.85)';
      ctx.globalAlpha = 0.35 + 0.65 * k;
      ctx.setLineDash(DASH);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + ax * e.radius, y + ay * e.radius);
      ctx.lineTo(x + ax * (e.radius + AIM_LINE), y + ay * (e.radius + AIM_LINE));
      ctx.stroke();
      ctx.setLineDash(NO_DASH);
      // Closing ring: when it meets the body, the bolt leaves.
      ctx.beginPath();
      ctx.arc(x, y, e.radius + 4 + 16 * (1 - k), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  private drawBolts(s: SimState, alpha: number): void {
    const ctx = this.ctx;
    const r = SPITTER.boltRadius;
    for (const b of s.bolts) {
      const x = lerp(b.prevX, b.x, alpha);
      const y = lerp(b.prevY, b.y, alpha);
      // Short trail behind the bolt shows which way it is flying.
      ctx.strokeStyle = 'rgba(255,122,198,0.35)';
      ctx.lineWidth = r * 1.4;
      ctx.beginPath();
      ctx.moveTo(x - b.vx * 0.06, y - b.vy * 0.06);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = '#ff7ac6';
      ctx.strokeStyle = '#3a0d24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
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
      const windup = s.attack.windupTicks;
      const k = Math.min(1, (windup - p.windupTicks + alpha) / windup);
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
      : Math.min(1, 1 - Math.max(0, p.cooldownTicks - alpha) / s.attack.intervalTicks);
    ctx.fillStyle = ready ? '#7ee787' : '#58a6ff';
    ctx.fillRect(x - bw / 2, y + R + 8, bw * fill, 5);
  }
}
