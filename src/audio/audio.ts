// Plays sim events as sound. The AudioContext is created on the first user
// gesture (browsers block audio before one) and shared for the whole session.

import type { SimEvent } from '../sim';
import { playSound, type SoundKind } from './sounds';

/** Sim events that make a sound. */
const EVENT_SOUND: Partial<Record<SimEvent['type'], SoundKind>> = {
  fire: 'fire',
  hit: 'hit',
  kill: 'kill',
  cancel: 'cancel',
  damage: 'damage',
  dashWindup: 'lunge',
  swingWindup: 'lunge',
  enemyShot: 'spit',
  boltBlocked: 'block',
  blastWarn: 'mark',
  minionLost: 'block',
  newMark: 'mark',
  wrongTarget: 'cancel',
  blastLanded: 'boom',
};

/** The same sound at most this often (s), so simultaneous events don't stack into clipping. */
const MIN_GAP = 0.03;

export class SoundPlayer {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private volume = 0.6;
  private muted = false;
  private readonly lastPlayed: Partial<Record<SoundKind, number>> = {};

  constructor() {
    const unlock = (): void => this.unlock();
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
  }

  setVolume(volume: number, muted: boolean): void {
    this.volume = volume;
    this.muted = muted;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(this.gain(), this.ctx.currentTime, 0.015);
    }
  }

  /** Plays the sounds for this frame's events. */
  consume(events: readonly SimEvent[], count: number): void {
    const ctx = this.ctx;
    const out = this.master;
    if (!ctx || !out || ctx.state !== 'running' || this.gain() === 0) return;
    const t = ctx.currentTime;
    for (let i = 0; i < count; i++) {
      const kind = EVENT_SOUND[events[i].type];
      if (!kind) continue;
      const last = this.lastPlayed[kind] ?? -1;
      if (t - last < MIN_GAP) continue;
      this.lastPlayed[kind] = t;
      playSound(ctx, out, kind, t);
    }
  }

  /** Plays one sound now (for the aim mode, which has no sim events). */
  play(kind: SoundKind): void {
    const ctx = this.ctx;
    const out = this.master;
    if (!ctx || !out || ctx.state !== 'running' || this.gain() === 0) return;
    const t = ctx.currentTime;
    const last = this.lastPlayed[kind] ?? -1;
    if (t - last < MIN_GAP) return;
    this.lastPlayed[kind] = t;
    playSound(ctx, out, kind, t);
  }

  /** Perceived loudness is roughly logarithmic, so square the slider value. */
  private gain(): number {
    return this.muted ? 0 : this.volume * this.volume;
  }

  private unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext as typeof AudioContext | undefined;
      if (!Ctor) return;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -10;
      this.compressor.ratio.value = 6;
      this.compressor.connect(this.ctx.destination);
      this.master = this.ctx.createGain();
      this.master.gain.value = this.gain();
      this.master.connect(this.compressor);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }
}
