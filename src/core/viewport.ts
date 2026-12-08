// Maps the fixed logical world (e.g. 1600×900) onto the canvas: letterboxed,
// centred, and at device-pixel resolution so it stays crisp on high-DPI screens.

export interface MutablePoint {
  x: number;
  y: number;
}

export class Viewport {
  dpr = 1;
  /** Device pixels per world unit. */
  scale = 1;
  /** Device-pixel offset of the world origin. */
  ox = 0;
  oy = 0;
  private left = 0;
  private top = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    readonly worldW: number,
    readonly worldH: number,
  ) {
    this.resize();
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
    this.scale = Math.min(w / this.worldW, h / this.worldH);
    this.ox = (w - this.worldW * this.scale) / 2;
    this.oy = (h - this.worldH * this.scale) / 2;
  }

  /** Converts a client (CSS pixel) position to world units, writing into `out`. */
  toWorld(clientX: number, clientY: number, out: MutablePoint): MutablePoint {
    out.x = ((clientX - this.left) * this.dpr - this.ox) / this.scale;
    out.y = ((clientY - this.top) * this.dpr - this.oy) / this.scale;
    return out;
  }
}
