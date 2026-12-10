// Draws the aim mode in first person with plain Canvas 2D: a perspective-projected
// room, shaded spheres, a held blaster with recoil, the crosshair and a small HUD.
// The camera sits inside a convex box, so the room's faces never overlap on screen
// and can be drawn in any order.

import { AIM } from './config';
import { EYE, type AimEvent, type AimState, type Vec3 } from './sim';

const NEAR = 0.05;
const DEG = Math.PI / 180;

interface Camera {
  // Right, up and forward unit vectors.
  rx: number;
  ry: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  fx: number;
  fy: number;
  fz: number;
  focal: number;
  cx: number;
  cy: number;
}

/** A point in camera space: x right, y up, z forward (depth). */
interface CamPoint {
  x: number;
  y: number;
  z: number;
}

function makeCamera(yaw: number, pitch: number, w: number, h: number): Camera {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  return {
    rx: cy,
    ry: 0,
    rz: sy,
    ux: -sy * sp,
    uy: cp,
    uz: cy * sp,
    fx: sy * cp,
    fy: sp,
    fz: -cy * cp,
    focal: w / 2 / Math.tan((AIM.fov * DEG) / 2),
    cx: w / 2,
    cy: h / 2,
  };
}

function toCam(c: Camera, x: number, y: number, z: number): CamPoint {
  const vx = x - EYE.x;
  const vy = y - EYE.y;
  const vz = z - EYE.z;
  return {
    x: vx * c.rx + vy * c.ry + vz * c.rz,
    y: vx * c.ux + vy * c.uy + vz * c.uz,
    z: vx * c.fx + vy * c.fy + vz * c.fz,
  };
}

/** Clips a camera-space polygon to the near plane (Sutherland–Hodgman, one plane). */
function clipNear(poly: CamPoint[]): CamPoint[] {
  const out: CamPoint[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ain = a.z >= NEAR;
    const bin = b.z >= NEAR;
    if (ain) out.push(a);
    if (ain !== bin) {
      const t = (NEAR - a.z) / (b.z - a.z);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR });
    }
  }
  return out;
}

interface Face {
  corners: Vec3[];
  fill: string;
  /** Two in-plane axes for the 1 m grid lines: [axis, from, to] for each direction. */
  grid: { u: 'x' | 'y' | 'z'; v: 'x' | 'y' | 'z'; fixed: Vec3 };
}

const { halfWidth: W, height: H, depth: D, back: B } = AIM.room;

const FACES: Face[] = [
  {
    // Back wall, behind the targets.
    corners: [
      { x: -W, y: 0, z: -D },
      { x: W, y: 0, z: -D },
      { x: W, y: H, z: -D },
      { x: -W, y: H, z: -D },
    ],
    fill: '#3b4559',
    grid: { u: 'x', v: 'y', fixed: { x: 0, y: 0, z: -D } },
  },
  {
    corners: [
      { x: -W, y: 0, z: B },
      { x: -W, y: H, z: B },
      { x: W, y: H, z: B },
      { x: W, y: 0, z: B },
    ],
    fill: '#323a4b',
    grid: { u: 'x', v: 'y', fixed: { x: 0, y: 0, z: B } },
  },
  {
    corners: [
      { x: -W, y: 0, z: B },
      { x: -W, y: 0, z: -D },
      { x: -W, y: H, z: -D },
      { x: -W, y: H, z: B },
    ],
    fill: '#2f3747',
    grid: { u: 'z', v: 'y', fixed: { x: -W, y: 0, z: 0 } },
  },
  {
    corners: [
      { x: W, y: 0, z: -D },
      { x: W, y: 0, z: B },
      { x: W, y: H, z: B },
      { x: W, y: H, z: -D },
    ],
    fill: '#2f3747',
    grid: { u: 'z', v: 'y', fixed: { x: W, y: 0, z: 0 } },
  },
  {
    corners: [
      { x: -W, y: 0, z: B },
      { x: W, y: 0, z: B },
      { x: W, y: 0, z: -D },
      { x: -W, y: 0, z: -D },
    ],
    fill: '#252b36',
    grid: { u: 'x', v: 'z', fixed: { x: 0, y: 0, z: 0 } },
  },
  {
    corners: [
      { x: -W, y: H, z: -D },
      { x: W, y: H, z: -D },
      { x: W, y: H, z: B },
      { x: -W, y: H, z: B },
    ],
    fill: '#2a303c',
    grid: { u: 'x', v: 'z', fixed: { x: 0, y: H, z: 0 } },
  },
];

const RANGE: Record<'x' | 'y' | 'z', [number, number]> = {
  x: [-W, W],
  y: [0, H],
  z: [-D, B],
};

/** Grid line segments (1 m apart) on every face, built once. */
const GRID_LINES: [Vec3, Vec3][] = (() => {
  const lines: [Vec3, Vec3][] = [];
  for (const f of FACES) {
    const { u, v, fixed } = f.grid;
    for (const [along, across] of [
      [u, v],
      [v, u],
    ] as const) {
      const [a0, a1] = RANGE[across];
      for (let k = Math.ceil(a0) + 1; k < a1; k++) {
        const p: Vec3 = { ...fixed };
        const q: Vec3 = { ...fixed };
        p[across] = q[across] = k;
        p[along] = RANGE[along][0];
        q[along] = RANGE[along][1];
        lines.push([p, q]);
      }
    }
  }
  return lines;
})();

interface HitFx {
  x: number;
  y: number;
  z: number;
  radius: number;
  age: number;
}

interface Decal {
  x: number;
  y: number;
  z: number;
  age: number;
}

const HIT_LIFE = 0.28;
const DECAL_LIFE = 1.5;
const MAX_DECALS = 40;
const FLASH_LIFE = 0.05;
const RECOIL_DECAY = 18;
const HITMARK_LIFE = 0.12;

export interface AimView {
  /** No pointer lock yet: show "Click to start". */
  waiting: boolean;
}

export class AimRenderer {
  private hits: HitFx[] = [];
  private decals: Decal[] = [];
  private recoil = 0;
  private flash = 0;
  private hitMark = 0;

  /** Turns this frame's sim events into effects. */
  consume(events: readonly AimEvent[]): void {
    for (const e of events) {
      if (e.type === 'shot') {
        this.recoil = 1;
        this.flash = FLASH_LIFE;
      } else if (e.type === 'hit') {
        this.hits.push({ x: e.x, y: e.y, z: e.z, radius: e.radius, age: 0 });
        this.hitMark = HITMARK_LIFE;
      } else {
        this.decals.push({ x: e.x, y: e.y, z: e.z, age: 0 });
        if (this.decals.length > MAX_DECALS) this.decals.shift();
      }
    }
  }

  update(dt: number): void {
    this.recoil *= Math.exp(-RECOIL_DECAY * dt);
    this.flash = Math.max(0, this.flash - dt);
    this.hitMark = Math.max(0, this.hitMark - dt);
    for (const h of this.hits) h.age += dt;
    this.hits = this.hits.filter((h) => h.age < HIT_LIFE);
    for (const d of this.decals) d.age += dt;
    this.decals = this.decals.filter((d) => d.age < DECAL_LIFE);
  }

  clear(): void {
    this.hits = [];
    this.decals = [];
    this.recoil = this.flash = this.hitMark = 0;
  }

  draw(ctx: CanvasRenderingContext2D, s: AimState, view: AimView): void {
    const w = ctx.canvas.width;
    const h = ctx.canvas.height;
    const ui = h / 900;
    const cam = makeCamera(s.yaw, s.pitch, w, h);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#11151c';
    ctx.fillRect(0, 0, w, h);

    this.drawRoom(ctx, cam);
    this.drawDecals(ctx, cam);
    this.drawTargets(ctx, cam, s);
    this.drawHits(ctx, cam);
    this.drawGun(ctx, w, h, ui);
    this.drawCrosshair(ctx, w / 2, h / 2, ui);
    this.drawHud(ctx, s, w, ui);
    if (view.waiting) this.drawPrompt(ctx, w, h, ui);
    ctx.restore();
  }

  private project(c: Camera, p: CamPoint): [number, number] {
    return [c.cx + (p.x / p.z) * c.focal, c.cy - (p.y / p.z) * c.focal];
  }

  private drawRoom(ctx: CanvasRenderingContext2D, cam: Camera): void {
    for (const f of FACES) {
      const poly = clipNear(f.corners.map((p) => toCam(cam, p.x, p.y, p.z)));
      if (poly.length < 3) continue;
      ctx.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const [x, y] = this.project(cam, poly[i]);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = f.fill;
      ctx.fill();
    }

    ctx.beginPath();
    for (const [p, q] of GRID_LINES) {
      let a = toCam(cam, p.x, p.y, p.z);
      let b = toCam(cam, q.x, q.y, q.z);
      if (a.z < NEAR && b.z < NEAR) continue;
      if (a.z < NEAR || b.z < NEAR) {
        const t = (NEAR - a.z) / (b.z - a.z);
        const m = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: NEAR };
        if (a.z < NEAR) a = m;
        else b = m;
      }
      const [ax, ay] = this.project(cam, a);
      const [bx, by] = this.project(cam, b);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  private drawDecals(ctx: CanvasRenderingContext2D, cam: Camera): void {
    for (const d of this.decals) {
      const p = toCam(cam, d.x, d.y, d.z);
      if (p.z < NEAR) continue;
      const [x, y] = this.project(cam, p);
      const r = Math.max(1.5, (0.05 * cam.focal) / p.z);
      ctx.globalAlpha = 1 - d.age / DECAL_LIFE;
      ctx.fillStyle = '#0a0c10';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawTargets(ctx: CanvasRenderingContext2D, cam: Camera, s: AimState): void {
    // Farthest first, so nearer spheres draw on top.
    const list = s.targets
      .map((t) => ({ t, p: toCam(cam, t.x, t.y, t.z) }))
      .filter(({ p }) => p.z > NEAR + s.radius)
      .sort((a, b) => b.p.z - a.p.z);
    for (const { t, p } of list) {
      const grow = Math.min(1, (s.time - t.bornAt) / AIM.spawnGrow);
      const k = 1 - (1 - grow) * (1 - grow);
      const [x, y] = this.project(cam, p);
      const r = ((s.radius * cam.focal) / p.z) * (0.35 + 0.65 * k);
      const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
      g.addColorStop(0, '#d9fbff');
      g.addColorStop(0.35, '#4fd8ef');
      g.addColorStop(1, '#0b7f99');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.stroke();
    }
  }

  private drawHits(ctx: CanvasRenderingContext2D, cam: Camera): void {
    for (const hfx of this.hits) {
      const p = toCam(cam, hfx.x, hfx.y, hfx.z);
      if (p.z < NEAR) continue;
      const [x, y] = this.project(cam, p);
      const k = hfx.age / HIT_LIFE;
      const r0 = (hfx.radius * cam.focal) / p.z;
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = '#bff6ff';
      ctx.lineWidth = Math.max(1.5, r0 * 0.18 * (1 - k));
      ctx.beginPath();
      ctx.arc(x, y, r0 * (1 + k * 1.2), 0, Math.PI * 2);
      ctx.stroke();
      // Shards flying out.
      ctx.fillStyle = '#7fe6f6';
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        const d = r0 * (0.6 + k * 2.2);
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.max(1, r0 * 0.14 * (1 - k)), 0, 7);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  /** An original, simple blaster held low on the right, kicked back by recoil. */
  private drawGun(ctx: CanvasRenderingContext2D, w: number, h: number, ui: number): void {
    const s = ui;
    const kick = this.recoil;
    ctx.save();
    ctx.translate(w * 0.5 + 330 * s + kick * 18 * s, h + kick * 22 * s);
    ctx.rotate(-0.08 - kick * 0.06);
    ctx.scale(s, s);

    // Grip.
    ctx.fillStyle = '#1b1f27';
    ctx.beginPath();
    ctx.moveTo(10, -120);
    ctx.lineTo(70, -120);
    ctx.lineTo(95, 0);
    ctx.lineTo(25, 0);
    ctx.closePath();
    ctx.fill();

    // Body.
    const body = ctx.createLinearGradient(0, -230, 0, -110);
    body.addColorStop(0, '#596374');
    body.addColorStop(1, '#2c333f');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-150, -215);
    ctx.lineTo(60, -232);
    ctx.lineTo(120, -190);
    ctx.lineTo(110, -120);
    ctx.lineTo(-40, -112);
    ctx.lineTo(-150, -160);
    ctx.closePath();
    ctx.fill();

    // Barrel.
    ctx.fillStyle = '#3a424f';
    ctx.beginPath();
    ctx.moveTo(-230, -206);
    ctx.lineTo(-150, -212);
    ctx.lineTo(-150, -176);
    ctx.lineTo(-230, -180);
    ctx.closePath();
    ctx.fill();

    // Accent strip and glowing cell.
    ctx.fillStyle = '#c89b3c';
    ctx.beginPath();
    ctx.moveTo(-140, -200);
    ctx.lineTo(50, -214);
    ctx.lineTo(54, -206);
    ctx.lineTo(-140, -192);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4fd8ef';
    ctx.fillRect(-10, -168, 60, 14);

    // Muzzle flash.
    if (this.flash > 0) {
      const a = this.flash / FLASH_LIFE;
      const g = ctx.createRadialGradient(-240, -193, 2, -240, -193, 60);
      g.addColorStop(0, `rgba(255,250,220,${a})`);
      g.addColorStop(0.4, `rgba(255,200,90,${a * 0.8})`);
      g.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(-240, -193, 60, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawCrosshair(ctx: CanvasRenderingContext2D, x: number, y: number, ui: number): void {
    const gap = 5 * ui;
    const len = 9 * ui;
    const t = Math.max(1, 2 * ui);
    const arms = (): void => {
      ctx.beginPath();
      ctx.moveTo(x - gap - len, y);
      ctx.lineTo(x - gap, y);
      ctx.moveTo(x + gap, y);
      ctx.lineTo(x + gap + len, y);
      ctx.moveTo(x, y - gap - len);
      ctx.lineTo(x, y - gap);
      ctx.moveTo(x, y + gap);
      ctx.lineTo(x, y + gap + len);
      ctx.stroke();
    };
    ctx.lineCap = 'butt';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = t + 2;
    arms();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = t;
    arms();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - t / 2, y - t / 2, t, t);

    if (this.hitMark > 0) {
      const a = this.hitMark / HITMARK_LIFE;
      const i = 8 * ui;
      const o = 16 * ui;
      ctx.strokeStyle = `rgba(255,255,255,${a})`;
      ctx.lineWidth = t;
      ctx.beginPath();
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        ctx.moveTo(x + sx * i, y + sy * i);
        ctx.lineTo(x + sx * o, y + sy * o);
      }
      ctx.stroke();
    }
  }

  private drawHud(ctx: CanvasRenderingContext2D, s: AimState, w: number, ui: number): void {
    const left = Math.max(0, AIM.duration - s.time);
    const secs = Math.ceil(left);
    const time = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
    const acc = s.shots > 0 ? `${Math.round((s.hits / s.shots) * 100)}%` : '-';
    const pw = 460 * ui;
    const ph = 44 * ui;
    const x0 = w / 2 - pw / 2;
    const y0 = 14 * ui;
    ctx.fillStyle = 'rgba(10,14,20,0.75)';
    ctx.fillRect(x0, y0, pw, ph);
    ctx.textBaseline = 'middle';
    const my = y0 + ph / 2;
    ctx.font = `bold ${Math.round(16 * ui)}px system-ui,sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#c89b3c';
    ctx.fillText(s.score.toLocaleString('en-US'), x0 + 16 * ui, my);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#e6edf3';
    ctx.fillText(`Accuracy ${acc}`, x0 + pw - 16 * ui, my);
    ctx.textAlign = 'center';
    ctx.font = `bold ${Math.round(24 * ui)}px system-ui,sans-serif`;
    ctx.fillText(time, w / 2, my);
    ctx.textBaseline = 'alphabetic';
  }

  private drawPrompt(ctx: CanvasRenderingContext2D, w: number, h: number, ui: number): void {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e6edf3';
    ctx.font = `bold ${Math.round(34 * ui)}px system-ui,sans-serif`;
    ctx.fillText('Click to start', w / 2, h / 2 - 90 * ui);
    ctx.font = `${Math.round(16 * ui)}px system-ui,sans-serif`;
    ctx.fillStyle = '#9aa7b4';
    ctx.fillText(
      'The mouse turns your view and left-click shoots. Esc pauses.',
      w / 2,
      h / 2 - 56 * ui,
    );
  }
}
