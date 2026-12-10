// Original sound effects, synthesized with the Web Audio API (no audio files).
// Each function schedules one short sound on any BaseAudioContext, so the same
// code also renders offline (for checking levels without speakers).

export type SoundKind =
  | 'fire'
  | 'hit'
  | 'kill'
  | 'cancel'
  | 'damage'
  | 'lunge'
  | 'spit'
  | 'block'
  | 'mark'
  | 'boom'
  | 'shot'
  | 'pop';

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** Half a second of white noise, made once per context (seeded, so it's always the same). */
function noise(ctx: BaseAudioContext): AudioBuffer {
  let buf = noiseBuffers.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
    const data = buf.getChannelData(0);
    let s = 0x2545f491;
    for (let i = 0; i < data.length; i++) {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      data[i] = ((s >>> 0) / 0xffffffff) * 2 - 1;
    }
    noiseBuffers.set(ctx, buf);
  }
  return buf;
}

/** Gain node with a fast attack and exponential decay, starting at `t`. */
function envelope(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  peak: number,
  decay: number,
): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  g.connect(out);
  return g;
}

/** An oscillator gliding from f0 to f1 over `dur` seconds. */
function tone(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  type: OscillatorType,
  f0: number,
  f1: number,
  dur: number,
  peak: number,
): void {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  o.connect(envelope(ctx, out, t, peak, dur));
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** A filtered noise burst. */
function burst(
  ctx: BaseAudioContext,
  out: AudioNode,
  t: number,
  filter: BiquadFilterType,
  freq: number,
  dur: number,
  peak: number,
): void {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.frequency.value = freq;
  f.Q.value = 0.9;
  src.connect(f);
  f.connect(envelope(ctx, out, t, peak, dur));
  src.start(t);
  src.stop(t + dur + 0.02);
}

/** Schedules one sound at time `t` into `out`. */
export function playSound(ctx: BaseAudioContext, out: AudioNode, kind: SoundKind, t: number): void {
  switch (kind) {
    case 'fire': // light, quick "pew"
      tone(ctx, out, t, 'triangle', 1100, 520, 0.09, 0.22);
      break;
    case 'hit': // soft tick with a little body
      burst(ctx, out, t, 'bandpass', 2400, 0.05, 0.22);
      tone(ctx, out, t, 'sine', 260, 140, 0.06, 0.18);
      break;
    case 'kill': // two-note rising chime
      tone(ctx, out, t, 'triangle', 660, 660, 0.09, 0.2);
      tone(ctx, out, t + 0.07, 'triangle', 990, 990, 0.16, 0.2);
      break;
    case 'cancel': // dull falling buzz: "that didn't work"
      tone(ctx, out, t, 'sawtooth', 180, 110, 0.14, 0.16);
      tone(ctx, out, t, 'square', 90, 70, 0.14, 0.08);
      break;
    case 'damage': // low thump plus grit
      tone(ctx, out, t, 'sine', 140, 48, 0.2, 0.5);
      burst(ctx, out, t, 'lowpass', 600, 0.12, 0.25);
      break;
    case 'lunge': // rising whine for the whole wind-up: "it's about to go"
      tone(ctx, out, t, 'sawtooth', 150, 420, 0.48, 0.07);
      tone(ctx, out, t, 'triangle', 300, 840, 0.48, 0.1);
      break;
    case 'spit': // wet falling blip
      tone(ctx, out, t, 'sine', 720, 240, 0.12, 0.22);
      burst(ctx, out, t, 'bandpass', 1500, 0.06, 0.1);
      break;
    case 'block': // soft tap on stone
      burst(ctx, out, t, 'lowpass', 900, 0.05, 0.14);
      break;
    case 'mark': // high double tick: "a circle just appeared"
      tone(ctx, out, t, 'sine', 1500, 1500, 0.04, 0.12);
      tone(ctx, out, t + 0.06, 'sine', 1500, 1500, 0.04, 0.12);
      break;
    case 'boom': // muffled thud as a blast lands
      tone(ctx, out, t, 'sine', 110, 40, 0.22, 0.3);
      burst(ctx, out, t, 'lowpass', 400, 0.18, 0.22);
      break;
    case 'shot': // aim mode: short punchy blaster crack
      burst(ctx, out, t, 'highpass', 1800, 0.06, 0.3);
      tone(ctx, out, t, 'square', 420, 90, 0.08, 0.12);
      tone(ctx, out, t, 'sine', 160, 50, 0.1, 0.35);
      break;
    case 'pop': // aim mode: bright glassy pop when a target breaks
      tone(ctx, out, t, 'sine', 1320, 1760, 0.07, 0.22);
      burst(ctx, out, t, 'bandpass', 5000, 0.05, 0.16);
      break;
  }
}
