// Draws the world from sim state. Read-only: never mutates the state.
// Positions are interpolated between the previous and current tick by `alpha`.

import { DASHER, DODGE, PLAYER, SKIRMISH, SPITTER, secondsToTicks } from '../config';
import type { Viewport } from '../core/viewport';
import type { MapDef } from '../maps/types';
import { MODES } from '../modes';
import type { Enemy, SimState } from '../sim';
import { ArenaLayer } from './arena-layer';
import type { FxSystem } from './fx';
import { drawHud, type HudInfo } from './hud';
import { STANDARD, type Palette } from './palette';
import {
  drawCylinder,
  drawMinimap,
  drawRock,
  drawShadow,
  drawStructure,
  drawTerrain,
} from './terrain';

export interface RenderOptions extends HudInfo {
  showRange: boolean;
  /** Enemy under the cursor (hover highlight), if any. */
  hover: Enemy | null;
  /** Big map: drill spots marked on the minimap. */
  minimapSpots: readonly { x: number; y: number }[] | null;
  /** Big map: a line above the minimap. */
  minimapHint: string | null;
}

const DASH_WINDUP_TICKS = secondsToTicks(DASHER.windup);
const SPIT_WINDUP_TICKS = secondsToTicks(SPITTER.windup);
/** Length of a spitter's aim line while it winds up. */
const AIM_LINE = 170;
/** Skillshot dodge: lanes are drawn this long and clipped to the arena. */
const LANE_LENGTH = 2000;
/** Enemies with more HP than this get a health bar instead of pips. */
const MAX_PIPS = 8;
const SWING_HALF = (SKIRMISH.swing.halfAngle * Math.PI) / 180;

const TAU = Math.PI * 2;
const DASH = [6, 8];
const NO_DASH: number[] = [];
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Pillar height (world units) with the angled camera. */
const PILLAR_H = 70;
/** Heights things fly at, so they read as above the ground with the angled camera. */
const SHOT_H = 22;
const BOLT_H = 16;
const CASTER_H = 14;

/** Something standing on the ground, drawn back to front with the angled camera. */
interface Standing {
  y: number;
  /** 0 pillar, 1 structure, 2 enemy, 3 player, 4 caster, 5 rock. */
  kind: number;
  i: number;
}
const byDepth = (a: Standing, b: Standing): number => a.y - b.y;

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private arena: ArenaLayer;
  private pal: Palette = STANDARD;
  // Flat copies of the palette's per-enemy values. Reading them through the nested
  // palette object in drawEnemy cost several hundred bytes of garbage a frame.
  private readonly enemyColors: Record<string, string> = { ...STANDARD.enemy };
  private pipFull = STANDARD.pip;
  private pipEmpty = STANDARD.pipEmpty;
  private allMarkers = STANDARD.allMarkers;
  private lastHitTick = STANDARD.lastHitTick;
  /** Last-hitting: damage of one shot, for the tick on minion health bars (0 = no tick). */
  private oneShot = 0;
  private readonly standingPool: Standing[] = [];
  private readonly standing: Standing[] = [];
  /** Sets the transform for an effect drawn over units at (x, y). */
  private readonly placeFx = (x: number, y: number): void => this.view.upright(this.ctx, x, y);

  /** Colours for the world, HUD and effects (see the colour-blind setting). */
  get palette(): Palette {
    return this.pal;
  }

  set palette(p: Palette) {
    this.pal = p;
    Object.assign(this.enemyColors, p.enemy);
    this.pipFull = p.pip;
    this.pipEmpty = p.pipEmpty;
    this.allMarkers = p.allMarkers;
    this.lastHitTick = p.lastHitTick;
  }

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: Viewport,
    private map: MapDef,
  ) {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D is not supported');
    this.ctx = ctx;
    this.arena = new ArenaLayer(map);
    view.setWorld(map.world.w, map.world.h, map.terrain !== undefined);
  }

  /** Switches to another map (rebuilds the cached floor layer). */
  setMap(map: MapDef): void {
    if (map === this.map) return;
    this.map = map;
    this.arena = new ArenaLayer(map);
    this.view.setWorld(map.world.w, map.world.h, map.terrain !== undefined);
    this.centreOnArea();
  }

  /** Points the camera at the middle of the playable area (menus, run start). */
  centreOnArea(): void {
    const b = this.map.bounds;
    this.view.lookAt(b.x + b.w / 2, b.y + b.h / 2);
  }

  /** The canvas 2D context, for overlays drawn after the world (e.g. the F3 panel). */
  get context(): CanvasRenderingContext2D {
    return this.ctx;
  }

  draw(s: SimState | null, alpha: number, fx: FxSystem, opts: RenderOptions): void {
    const { ctx, view, map } = this;
    const p = s?.player;
    if (p) view.lookAt(lerp(p.prevX, p.x, alpha), lerp(p.prevY, p.y, alpha));
    if (map.terrain) drawTerrain(ctx, view, map);
    else this.arena.draw(ctx, view, this.canvas.width, this.canvas.height);
    if (!s || !p) {
      this.drawStanding(null, 0, null);
      drawMinimap(ctx, view, map, null, null, null);
      return;
    }
    view.ground(ctx);

    const px = lerp(p.prevX, p.x, alpha);
    const py = lerp(p.prevY, p.y, alpha);

    const pal = this.palette;
    const attacks = MODES[s.mode].attacks;
    this.oneShot = s.mode === 'lasthit' ? s.playerDamage : 0;
    if (opts.showRange && attacks) {
      ctx.strokeStyle = pal.range;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, PLAYER.range, 0, TAU);
      ctx.stroke();
    }

    if (p.hasDest && !p.target) {
      ctx.strokeStyle = p.attackMove ? pal.attackMoveLine : pal.moveLine;
      ctx.setLineDash(DASH);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(p.destX, p.destY);
      ctx.stroke();
      ctx.setLineDash(NO_DASH);
    }

    fx.drawUnder(ctx);
    if (s.mode === 'dodge') this.drawDodgeWarnings(s);
    const enemies = s.enemies;
    const swingTicks = secondsToTicks(SKIRMISH.swing.windup[s.difficultyKey]);
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.mode === 'windup') this.drawTelegraph(e, alpha);
      else if (e.mode === 'swing') this.drawSwing(e, alpha, swingTicks);
    }
    if (view.angled) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        drawShadow(ctx, view, lerp(e.prevX, e.x, alpha), lerp(e.prevY, e.y, alpha), e.radius);
      }
      drawShadow(ctx, view, px, py, PLAYER.radius);
    }
    this.drawStanding(s, alpha, opts);
    this.drawProjectiles(s, alpha);
    this.drawBolts(s, alpha);
    fx.drawOver(ctx, this.placeFx);
    drawHud(ctx, s, map, opts, pal);
    drawMinimap(
      ctx,
      view,
      map,
      { playerX: px, playerY: py, enemies: s.enemies },
      opts.minimapSpots,
      opts.minimapHint,
    );
  }

  /**
   * Everything standing on the ground, back to front: pillars, structures, enemies,
   * casters and the player. The marked unit in target focus goes on top of the stack
   * (it also wins clicks).
   */
  private drawStanding(s: SimState | null, alpha: number, opts: RenderOptions | null): void {
    const { view, map } = this;
    const list = this.standing;
    list.length = 0;
    let n = 0;
    const add = (y: number, kind: number, i: number): void => {
      let it = this.standingPool[n];
      if (!it) {
        it = { y: 0, kind: 0, i: 0 };
        this.standingPool[n] = it;
      }
      n++;
      it.y = y;
      it.kind = kind;
      it.i = i;
      list.push(it);
    };
    const t = map.terrain;
    if (t) {
      // Big map: its rocks and buildings in view (the drill's obstacles are among them).
      const margin = 400;
      const x0 = -view.ox / view.scale - margin;
      const x1 = (this.canvas.width - view.ox) / view.scale + margin;
      const y0 = -view.oy / (view.scale * view.k) - margin;
      const y1 = (this.canvas.height - view.oy) / (view.scale * view.k) + margin * 2;
      for (let i = 0; i < t.structures.length; i++) {
        const st = t.structures[i];
        if (st.x > x0 && st.x < x1 && st.y > y0 && st.y < y1) add(st.y, 1, i);
      }
      for (let i = 0; i < t.rocks.length; i++) {
        const r = t.rocks[i];
        if (r.x > x0 && r.x < x1 && r.y > y0 && r.y < y1) add(r.y, 5, i);
      }
    } else if (view.angled) {
      // Classic maps draw flat pillars into their cached floor; standing ones when angled.
      for (let i = 0; i < map.pillars.length; i++) add(map.pillars[i].y, 0, i);
    }
    let mark: Enemy | null = null;
    if (s) {
      for (let i = 0; i < s.enemies.length; i++) {
        const e = s.enemies[i];
        if (e.kind === 'priority') mark = e;
        else add(lerp(e.prevY, e.y, alpha), 2, i);
      }
      add(lerp(s.player.prevY, s.player.y, alpha), 3, 0);
      if (s.mode === 'dodge') for (let i = 0; i < s.casters.length; i++) add(s.casters[i].y, 4, i);
    }
    if (view.angled) list.sort(byDepth);

    const target = s?.player.target ?? null;
    const hover = opts?.hover ?? null;
    for (let j = 0; j < list.length; j++) {
      const it = list[j];
      if (it.kind === 0) {
        const pl = map.pillars[it.i];
        drawCylinder(
          this.ctx,
          view,
          pl.x,
          pl.y,
          pl.r,
          PILLAR_H,
          map.colors.pillar,
          map.colors.pillarEdge,
        );
      } else if (it.kind === 1 && t) {
        drawStructure(this.ctx, view, t.structures[it.i], t);
      } else if (it.kind === 2 && s) {
        const e = s.enemies[it.i];
        this.drawEnemy(e, alpha, e === target, e === hover);
      } else if (it.kind === 3 && s) {
        this.drawPlayer(s, alpha, MODES[s.mode].attacks);
      } else if (it.kind === 4 && s) {
        this.drawCaster(s.casters[it.i]);
      } else if (it.kind === 5 && t) {
        const r = t.rocks[it.i];
        drawRock(this.ctx, view, r.x, r.y, r.r, t);
      }
    }
    if (mark) this.drawEnemy(mark, alpha, mark === target, mark === hover);
  }

  private drawEnemy(e: Enemy, alpha: number, targeted: boolean, hovered: boolean): void {
    const ctx = this.ctx;
    const pal = this.palette;
    const x = lerp(e.prevX, e.x, alpha);
    const y = lerp(e.prevY, e.y, alpha);
    const pop = Math.min(1, e.age / 0.25);
    this.view.upright(ctx, x, y, e.radius);

    ctx.globalAlpha = pop;
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : (this.enemyColors[e.kind] ?? '#d9534f');
    ctx.beginPath();
    ctx.arc(x, y, e.radius * (0.6 + 0.4 * pop), 0, TAU);
    ctx.fill();
    // A dasher catching its breath after a lunge gets a light outline: free hits.
    ctx.strokeStyle = e.mode === 'recover' ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    if (
      this.allMarkers ||
      e.kind === 'dasher' ||
      e.kind === 'spitter' ||
      e.kind === 'brawler' ||
      e.kind === 'ranged' ||
      e.kind === 'priority'
    ) {
      this.drawMarker(e, x, y, pop);
    }
    if (e.kind === 'priority') {
      // Pulsing ring around the marked unit.
      ctx.strokeStyle = this.enemyColors.priority;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, e.radius + 9 + 3 * Math.sin(e.age * 7), 0, TAU);
      ctx.stroke();
    }

    if (e.maxHp <= MAX_PIPS) {
      // HP pips
      const pw = 8;
      const gap = 2;
      const tw = e.maxHp * pw + (e.maxHp - 1) * gap;
      for (let i = 0; i < e.maxHp; i++) {
        ctx.fillStyle = i < e.hp ? this.pipFull : this.pipEmpty;
        ctx.fillRect(x - tw / 2 + i * (pw + gap), y - e.radius - 12, pw, 4);
      }
    } else {
      // Health bar, with a tick where one of your shots would kill.
      const bw = 34;
      const bx = x - bw / 2;
      const by = y - e.radius - 12;
      ctx.fillStyle = this.pipEmpty;
      ctx.fillRect(bx, by, bw, 5);
      ctx.fillStyle = this.pipFull;
      ctx.fillRect(bx, by, (bw * Math.max(0, e.hp)) / e.maxHp, 5);
      if (this.oneShot > 0) {
        ctx.fillStyle = this.lastHitTick;
        ctx.fillRect(bx + (bw * this.oneShot) / e.maxHp - 1, by - 2, 2, 9);
      }
    }
    ctx.globalAlpha = 1;

    if (targeted) {
      ctx.strokeStyle = pal.targetRing;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y, e.radius + 6, 0, TAU);
      ctx.stroke();
    } else if (hovered) {
      ctx.strokeStyle = pal.hoverRing;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, e.radius + 5, 0, TAU);
      ctx.stroke();
    }
  }

  /** Shape inside the body, so kinds differ by more than colour (grunts stay plain). */
  private drawMarker(e: Enemy, x: number, y: number, pop: number): void {
    const ctx = this.ctx;
    const r = e.radius * (0.6 + 0.4 * pop);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    if (e.kind === 'grunt') {
      // Plain: the absence of a shape is its shape.
    } else if (e.kind === 'runner') {
      ctx.arc(x, y, r * 0.3, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'melee' || e.kind === 'decoy') {
      // Plain, like grunts.
    } else if (e.kind === 'priority') {
      // Crown: three points on a band.
      const w = r * 0.62;
      const top = y - r * 0.5;
      const base = y + r * 0.35;
      ctx.moveTo(x - w, base);
      ctx.lineTo(x - w, top + r * 0.2);
      ctx.lineTo(x - w * 0.5, y - r * 0.05);
      ctx.lineTo(x, top);
      ctx.lineTo(x + w * 0.5, y - r * 0.05);
      ctx.lineTo(x + w, top + r * 0.2);
      ctx.lineTo(x + w, base);
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === 'ranged') {
      ctx.arc(x, y, r * 0.35, 0, TAU);
      ctx.fill();
    } else if (e.kind === 'tank') {
      const h = r * 0.38;
      ctx.rect(x - h, y - h, h * 2, h * 2);
      ctx.fill();
    } else if (e.kind === 'brawler') {
      // Diamond stretched toward where it faces (and will swing).
      const ax = e.aimX;
      const ay = e.aimY;
      ctx.moveTo(x + ax * r * 0.62, y + ay * r * 0.62);
      ctx.lineTo(x - ay * r * 0.32, y + ax * r * 0.32);
      ctx.lineTo(x - ax * r * 0.3, y - ay * r * 0.3);
      ctx.lineTo(x + ay * r * 0.32, y - ax * r * 0.32);
      ctx.closePath();
      ctx.fill();
    } else if (e.kind === 'dasher') {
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
      ctx.fillStyle = this.palette.dasherLaneFill;
      ctx.fill();
      ctx.strokeStyle = this.palette.dasherLaneEdge;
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
      ctx.fillStyle = this.palette.dasherLaneProgress;
      ctx.fill();
    } else if (e.kind === 'spitter') {
      const k = Math.min(1, (SPIT_WINDUP_TICKS - e.modeTicks + alpha) / SPIT_WINDUP_TICKS);
      ctx.strokeStyle = this.palette.spitterAim;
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

  /** Kiting: the cone a fighter is about to swing through, filling from the body outward.
   *  Full = it lands; any part of you inside it then gets hit. */
  private drawSwing(e: Enemy, alpha: number, totalTicks: number): void {
    const ctx = this.ctx;
    const pal = this.pal;
    const x = lerp(e.prevX, e.x, alpha);
    const y = lerp(e.prevY, e.y, alpha);
    const k = Math.min(1, (totalTicks - e.modeTicks + alpha) / totalTicks);
    const a = Math.atan2(e.aimY, e.aimX);
    const r = e.radius + SKIRMISH.swing.reach;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r, a - SWING_HALF, a + SWING_HALF);
    ctx.closePath();
    ctx.fillStyle = pal.swingFill;
    ctx.fill();
    ctx.strokeStyle = pal.swingEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, e.radius + (r - e.radius) * k, a - SWING_HALF, a + SWING_HALF);
    ctx.closePath();
    ctx.fillStyle = pal.swingProgress;
    ctx.fill();
  }

  /** Skillshot dodge: blast circles and the lanes of casters winding up. */
  private drawDodgeWarnings(s: SimState): void {
    const ctx = this.ctx;
    const pal = this.pal;
    const blasts = s.blasts;
    for (let i = 0; i < blasts.length; i++) {
      const b = blasts[i];
      const k = 1 - b.delayTicks / b.totalTicks;
      ctx.fillStyle = pal.blastFill;
      ctx.strokeStyle = pal.blastEdge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.stroke();
      // Grows from the centre; full = it lands.
      ctx.fillStyle = pal.blastProgress;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * k, 0, TAU);
      ctx.fill();
    }

    const b = this.map.bounds;
    ctx.save();
    this.view.ground(ctx);
    ctx.beginPath();
    ctx.rect(b.x, b.y, b.w, b.h);
    ctx.clip();
    const casters = s.casters;
    for (let i = 0; i < casters.length; i++) {
      const c = casters[i];
      if (c.windupTicks === 0) continue;
      const k = 1 - c.windupTicks / c.windupTotal;
      const w = c.skill === 'wave' ? DODGE.wave.radius : DODGE.bolt.radius;
      const ax = c.aimX;
      const ay = c.aimY;
      const len = LANE_LENGTH;
      ctx.beginPath();
      ctx.moveTo(c.x - ay * w, c.y + ax * w);
      ctx.lineTo(c.x + ax * len - ay * w, c.y + ay * len + ax * w);
      ctx.lineTo(c.x + ax * len + ay * w, c.y + ay * len - ax * w);
      ctx.lineTo(c.x + ay * w, c.y - ax * w);
      ctx.closePath();
      ctx.fillStyle = pal.shotLaneFill;
      ctx.fill();
      ctx.strokeStyle = pal.shotLaneEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      const f = len * k;
      ctx.beginPath();
      ctx.moveTo(c.x - ay * w, c.y + ax * w);
      ctx.lineTo(c.x + ax * f - ay * w, c.y + ay * f + ax * w);
      ctx.lineTo(c.x + ax * f + ay * w, c.y + ay * f - ax * w);
      ctx.lineTo(c.x + ay * w, c.y - ax * w);
      ctx.closePath();
      ctx.fillStyle = pal.shotLaneProgress;
      ctx.fill();
    }
    ctx.restore();
  }

  /** Skillshot dodge: a caster on the arena edge (diamond; lit while winding up). */
  private drawCaster(c: SimState['casters'][number]): void {
    const ctx = this.ctx;
    this.view.upright(ctx, c.x, c.y, CASTER_H);
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    {
      const r = c.windupTicks > 0 ? 13 : 10;
      ctx.fillStyle = c.windupTicks > 0 ? this.pal.casterActive : this.pal.caster;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - r);
      ctx.lineTo(c.x + r, c.y);
      ctx.lineTo(c.x, c.y + r);
      ctx.lineTo(c.x - r, c.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawBolts(s: SimState, alpha: number): void {
    const ctx = this.ctx;
    const bolts = s.bolts;
    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i];
      const r = b.r;
      const x = lerp(b.prevX, b.x, alpha);
      const y = lerp(b.prevY, b.y, alpha);
      this.view.upright(ctx, x, y, BOLT_H);
      // Short trail behind the bolt shows which way it is flying.
      ctx.strokeStyle = this.palette.boltTrail;
      ctx.lineWidth = r * 1.4;
      ctx.beginPath();
      ctx.moveTo(x - b.vx * 0.06, y - b.vy * 0.06);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = this.palette.bolt;
      ctx.strokeStyle = this.palette.boltEdge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
  }

  private drawProjectiles(s: SimState, alpha: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = this.palette.projectile;
    const list = s.projectiles;
    for (let i = 0; i < list.length; i++) {
      const pr = list[i];
      const x = lerp(pr.prevX, pr.x, alpha);
      const y = lerp(pr.prevY, pr.y, alpha);
      this.view.upright(ctx, x, y, SHOT_H);
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, TAU);
      ctx.fill();
    }
  }

  /** Interpolates its own position: passing fresh doubles in would box them every frame. */
  private drawPlayer(s: SimState, alpha: number, attacks: boolean): void {
    const ctx = this.ctx;
    const p = s.player;
    const x = lerp(p.prevX, p.x, alpha);
    const y = lerp(p.prevY, p.y, alpha);
    const R = PLAYER.radius;
    this.view.upright(ctx, x, y, R);

    const pal = this.palette;
    ctx.fillStyle = p.hurt > 0 ? pal.playerHurt : pal.player;
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = pal.playerEdge;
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
      ctx.strokeStyle = pal.windup;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, R + 7, -Math.PI / 2, -Math.PI / 2 + k * TAU);
      ctx.stroke();
    }

    if (!attacks) return;
    // Attack-timer bar under the player.
    const bw = 46;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - bw / 2, y + R + 8, bw, 5);
    const ready = p.cooldownTicks <= 0;
    const fill = ready
      ? 1
      : Math.min(1, 1 - Math.max(0, p.cooldownTicks - alpha) / s.attack.intervalTicks);
    ctx.fillStyle = ready ? pal.timerReady : pal.timerFill;
    ctx.fillRect(x - bw / 2, y + R + 8, bw * fill, 5);
  }
}
