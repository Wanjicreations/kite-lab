// The camera: maps world units onto the canvas at device-pixel resolution.
//
// Two ways to look at the ground:
// - Straight down (tilt 0): the classic top-down view.
// - Angled: the camera leans back like a MOBA camera, so the ground is squashed
//   vertically by `k` and things with height (units, pillars, walls) stand up off it.
//   Positions on the ground use one affine transform; anything upright is drawn
//   unsquashed at its foot point and lifted by `rise` per unit of height.
//
// Two ways to frame the world:
// - Fit: the whole world is letterboxed into the canvas (the small classic maps).
// - Follow: a fixed amount of world is visible and the camera tracks the player,
//   clamped to the world's edges (the big map).

export interface MutablePoint {
  x: number;
  y: number;
}

/** Camera lean for the angled view: about 37° back from looking straight down. */
const ANGLED_K = 0.8;
/** How much one unit of height moves up the screen, relative to one unit along the ground. */
const ANGLED_RISE = 0.6;

/** World units visible across the canvas when following the player. */
export const FOLLOW_VIEW_WIDTH = 1450;

export type CameraTilt = 'angled' | 'top';

export class Viewport {
  dpr = 1;
  /** Device pixels per world unit. */
  scale = 1;
  /** Ground squash: screen y per world y, relative to x (1 = straight down). */
  k = 1;
  /** Screen rise per unit of height, relative to scale (0 = straight down). */
  rise = 0;
  /** Device-pixel offset of the world origin. */
  ox = 0;
  oy = 0;
  /** World point at the centre of the canvas while following. */
  camX = 0;
  camY = 0;
  private left = 0;
  private top = 0;
  private follow = false;
  worldW: number;
  worldH: number;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    worldW: number,
    worldH: number,
  ) {
    this.worldW = worldW;
    this.worldH = worldH;
    this.camX = worldW / 2;
    this.camY = worldH / 2;
    this.resize();
  }

  /** The world to frame, and whether to follow (big map) or fit it whole (small maps). */
  setWorld(w: number, h: number, follow: boolean): void {
    this.worldW = w;
    this.worldH = h;
    this.follow = follow;
    this.camX = w / 2;
    this.camY = h / 2;
    this.layout();
  }

  setTilt(tilt: CameraTilt): void {
    this.k = tilt === 'angled' ? ANGLED_K : 1;
    this.rise = tilt === 'angled' ? ANGLED_RISE : 0;
    this.layout();
  }

  get angled(): boolean {
    return this.rise > 0;
  }

  get following(): boolean {
    return this.follow;
  }

  /**
   * How far (in world y along the ground) an upright body's centre sits above its foot,
   * per unit of its radius: clicks are tested against that whole stretch.
   */
  get bodyLift(): number {
    return this.rise / this.k;
  }

  resize(): void {
    const c = this.canvas;
    const rect = c.getBoundingClientRect();
    this.dpr = window.devicePixelRatio || 1;
    this.left = rect.left;
    this.top = rect.top;
    const w = Math.max(1, Math.round(rect.width * this.dpr));
    const h = Math.max(1, Math.round(rect.height * this.dpr));
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    this.layout();
  }

  /** Points the camera at (x, y) (following only), kept inside the world. */
  lookAt(x: number, y: number): void {
    if (!this.follow) return;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const halfW = w / 2 / this.scale;
    const halfH = h / 2 / (this.scale * this.k);
    this.camX = halfW * 2 >= this.worldW ? this.worldW / 2 : clamp(x, halfW, this.worldW - halfW);
    this.camY = halfH * 2 >= this.worldH ? this.worldH / 2 : clamp(y, halfH, this.worldH - halfH);
    this.place();
  }

  private layout(): void {
    const w = this.canvas.width;
    const h = this.canvas.height;
    if (this.follow) {
      this.scale = w / FOLLOW_VIEW_WIDTH;
      this.lookAt(this.camX, this.camY);
    } else {
      this.scale = Math.min(w / this.worldW, h / (this.worldH * this.k));
      this.camX = this.worldW / 2;
      this.camY = this.worldH / 2;
      this.place();
    }
  }

  private place(): void {
    this.ox = this.canvas.width / 2 - this.camX * this.scale;
    this.oy = this.canvas.height / 2 - this.camY * this.scale * this.k;
  }

  /** Transform for drawing on the ground in world units. */
  ground(ctx: CanvasRenderingContext2D): void {
    ctx.setTransform(this.scale, 0, 0, this.scale * this.k, this.ox, this.oy);
  }

  /**
   * Transform for drawing something upright that stands at (x, y), raised by
   * `height` world units: world coordinates still work around (x, y), unsquashed.
   */
  upright(ctx: CanvasRenderingContext2D, x: number, y: number, height = 0): void {
    const s = this.scale;
    const sx = this.ox + x * s;
    const sy = this.oy + y * s * this.k - height * s * this.rise;
    ctx.setTransform(s, 0, 0, s, sx - x * s, sy - y * s);
  }

  /** Screen (device pixel) position of a ground point. */
  toScreen(x: number, y: number, out: MutablePoint): MutablePoint {
    out.x = this.ox + x * this.scale;
    out.y = this.oy + y * this.scale * this.k;
    return out;
  }

  /** Converts a client (CSS pixel) position to the ground point under it, writing into `out`. */
  toWorld(clientX: number, clientY: number, out: MutablePoint): MutablePoint {
    out.x = ((clientX - this.left) * this.dpr - this.ox) / this.scale;
    out.y = ((clientY - this.top) * this.dpr - this.oy) / (this.scale * this.k);
    return out;
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
