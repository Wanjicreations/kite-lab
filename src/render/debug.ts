// F3 overlay: FPS, average / worst frame time and sim ticks per frame.
// Samples go into a fixed ring buffer; the text is rebuilt twice a second.

const SAMPLES = 120;

export class DebugOverlay {
  visible = false;
  private readonly frameMs = new Float32Array(SAMPLES);
  private readonly ticks = new Uint8Array(SAMPLES);
  private i = 0;
  private filled = 0;
  private lastText = '';
  private sinceText = 0;
  private font = '';
  private fontDpr = 0;
  private textW = 0;

  /** Record one frame: real frame time and how many sim ticks ran in it. */
  sample(frameSeconds: number, ticksThisFrame: number): void {
    this.frameMs[this.i] = frameSeconds * 1000;
    this.ticks[this.i] = Math.min(255, ticksThisFrame);
    this.i = (this.i + 1) % SAMPLES;
    if (this.filled < SAMPLES) this.filled++;
    this.sinceText += frameSeconds;
  }

  draw(ctx: CanvasRenderingContext2D, canvasW: number, dpr: number): void {
    if (!this.visible || this.filled === 0) return;
    if (this.sinceText >= 0.5 || this.lastText === '') {
      this.sinceText = 0;
      let sum = 0;
      let worst = 0;
      let tickSum = 0;
      for (let k = 0; k < this.filled; k++) {
        sum += this.frameMs[k];
        if (this.frameMs[k] > worst) worst = this.frameMs[k];
        tickSum += this.ticks[k];
      }
      const avg = sum / this.filled;
      const fps = avg > 0 ? 1000 / avg : 0;
      this.lastText = `${fps.toFixed(0)} FPS  ·  ${avg.toFixed(2)} ms avg  ·  ${worst.toFixed(1)} ms worst  ·  ${(tickSum / this.filled).toFixed(2)} ticks/frame`;
      this.textW = 0;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const pad = 8 * dpr;
    if (dpr !== this.fontDpr) {
      this.fontDpr = dpr;
      this.font = `${12 * dpr}px ui-monospace,Consolas,monospace`;
      this.textW = 0;
    }
    ctx.font = this.font;
    if (this.textW === 0) this.textW = ctx.measureText(this.lastText).width;
    const w = this.textW + pad * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(canvasW - w - pad, pad, w, 22 * dpr);
    ctx.fillStyle = '#7ee787';
    ctx.textAlign = 'left';
    ctx.fillText(this.lastText, canvasW - w, pad + 15 * dpr);
  }
}
