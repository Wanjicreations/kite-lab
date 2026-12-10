// The static part of the map (backdrop, floor, grid, walls, pillars, shadows,
// vignette), drawn once into an offscreen canvas at device resolution and blitted
// every frame. Rebuilt only when the canvas size or scale changes.
//
// Everything here sits *under* the units, so none of it can hide an enemy, and
// the darkening only ever increases contrast with the bright unit colours.

import { createRng, nextFloat } from '../core/rng';
import type { Viewport } from '../core/viewport';
import type { MapDef } from '../maps/types';

const TAU = Math.PI * 2;
const GRID = 60;

export class ArenaLayer {
  private readonly canvas = document.createElement('canvas');
  private builtW = 0;
  private builtH = 0;
  private builtScale = 0;
  private builtK = 0;

  constructor(private readonly map: MapDef) {}

  /** Draws the cached layer, rebuilding it first if the viewport changed. */
  draw(ctx: CanvasRenderingContext2D, view: Viewport, w: number, h: number): void {
    if (
      w !== this.builtW ||
      h !== this.builtH ||
      view.scale !== this.builtScale ||
      view.k !== this.builtK
    ) {
      this.build(view, w, h);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.canvas, 0, 0);
  }

  private build(view: Viewport, w: number, h: number): void {
    this.builtW = this.canvas.width = w;
    this.builtH = this.canvas.height = h;
    this.builtScale = view.scale;
    this.builtK = view.k;
    const ctx = this.canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const { map } = this;
    const b = map.bounds;
    const c = map.colors;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = c.backdrop;
    ctx.fillRect(0, 0, w, h);
    view.ground(ctx);

    // Outside the walls.
    ctx.fillStyle = c.outside;
    ctx.fillRect(0, 0, map.world.w, map.world.h);

    // Floor, with a faint checker of slightly varied tiles and fine speckle.
    ctx.fillStyle = c.floor;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    const rng = createRng(0x4b17e);
    ctx.save();
    ctx.beginPath();
    ctx.rect(b.x, b.y, b.w, b.h);
    ctx.clip();
    for (let ty = b.y; ty < b.y + b.h; ty += GRID) {
      for (let tx = b.x; tx < b.x + b.w; tx += GRID) {
        const checker = ((tx - b.x) / GRID + (ty - b.y) / GRID) % 2 === 0;
        ctx.globalAlpha = (checker ? 0.25 : 0) + nextFloat(rng) * 0.2;
        ctx.fillStyle = c.floorAccent;
        ctx.fillRect(tx, ty, GRID, GRID);
      }
    }
    for (let i = 0; i < 2600; i++) {
      const light = nextFloat(rng) < 0.5;
      ctx.globalAlpha = 0.025 + nextFloat(rng) * 0.035;
      ctx.fillStyle = light ? '#ffffff' : '#000000';
      const sz = 1 + nextFloat(rng) * 1.5;
      ctx.fillRect(b.x + nextFloat(rng) * b.w, b.y + nextFloat(rng) * b.h, sz, sz);
    }
    ctx.globalAlpha = 1;

    // Grid (same spacing and colour as the prototype).
    ctx.strokeStyle = c.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = b.x; x <= b.x + b.w; x += GRID) {
      ctx.moveTo(x, b.y);
      ctx.lineTo(x, b.y + b.h);
    }
    for (let y = b.y; y <= b.y + b.h; y += GRID) {
      ctx.moveTo(b.x, y);
      ctx.lineTo(b.x + b.w, y);
    }
    ctx.stroke();

    // Soft shading along the inside of the walls.
    const edge = 28;
    const shade = 'rgba(0,0,0,0.28)';
    const clear = 'rgba(0,0,0,0)';
    const edges: [number, number, number, number, number, number, number, number][] = [
      [b.x, b.y, b.x, b.y + edge, b.x, b.y, b.w, edge],
      [b.x, b.y + b.h, b.x, b.y + b.h - edge, b.x, b.y + b.h - edge, b.w, edge],
      [b.x, b.y, b.x + edge, b.y, b.x, b.y, edge, b.h],
      [b.x + b.w, b.y, b.x + b.w - edge, b.y, b.x + b.w - edge, b.y, edge, b.h],
    ];
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, shade);
      g.addColorStop(1, clear);
      ctx.fillStyle = g;
      ctx.fillRect(rx, ry, rw, rh);
    }

    // Vignette: darkens the corners of the floor, never the middle.
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const vg = ctx.createRadialGradient(cx, cy, b.h * 0.45, cx, cy, Math.hypot(b.w, b.h) / 2);
    vg.addColorStop(0, clear);
    vg.addColorStop(1, 'rgba(0,0,0,0.32)');
    ctx.fillStyle = vg;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.restore();

    ctx.strokeStyle = c.border;
    ctx.lineWidth = 4;
    ctx.strokeRect(b.x, b.y, b.w, b.h);

    // Pillar shadows, cast down and to the right.
    for (const pl of map.pillars) {
      const sx = pl.x + pl.r * 0.18;
      const sy = pl.y + pl.r * 0.26;
      const g = ctx.createRadialGradient(sx, sy, pl.r * 0.7, sx, sy, pl.r * 1.45);
      g.addColorStop(0, 'rgba(0,0,0,0.42)');
      g.addColorStop(1, clear);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, pl.r * 1.45, 0, TAU);
      ctx.fill();
    }

    // Pillars: same footprint as the collision circle, lit from the top left. With the
    // angled camera they are drawn standing, with the units, instead.
    if (view.angled) return;
    for (const pl of map.pillars) {
      const g = ctx.createRadialGradient(
        pl.x - pl.r * 0.35,
        pl.y - pl.r * 0.4,
        pl.r * 0.1,
        pl.x,
        pl.y,
        pl.r,
      );
      g.addColorStop(0, c.pillarEdge);
      g.addColorStop(1, c.pillar);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.r, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = c.pillarEdge;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, pl.r - 7, 0, TAU);
      ctx.stroke();
    }
  }
}
