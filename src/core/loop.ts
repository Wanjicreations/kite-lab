// Fixed-timestep simulation with interpolated rendering on requestAnimationFrame.
// The sim always advances in exact 1/TICK_HZ steps, so behaviour is identical on
// 60, 144 or 240 Hz monitors; rendering blends the last two ticks by `alpha`.

export interface LoopHooks {
  /** Whether the simulation should advance this frame (false while paused / in menus). */
  shouldStep(): boolean;
  /** Advance the simulation by exactly one tick. */
  step(): void;
  /**
   * Draw a frame. `alpha` in [0, 1) is how far we are between the last tick and the
   * next; `frameDt` is the real seconds since the previous frame (0 while not stepping).
   */
  render(alpha: number, frameDt: number): void;
}

export interface Loop {
  /** Forget accumulated time, e.g. after a pause, so the sim doesn't fast-forward. */
  resetClock(): void;
}

/** Never simulate more than this much time in one frame (tab was hidden, debugger, etc.). */
const MAX_FRAME_SECONDS = 0.25;

export function startLoop(tickSeconds: number, hooks: LoopHooks): Loop {
  let last = performance.now();
  let acc = 0;

  function frame(now: number): void {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > MAX_FRAME_SECONDS) dt = MAX_FRAME_SECONDS;
    if (dt < 0) dt = 0;

    if (hooks.shouldStep()) {
      acc += dt;
      while (acc >= tickSeconds) {
        hooks.step();
        acc -= tickSeconds;
        if (!hooks.shouldStep()) {
          acc = 0;
          break;
        }
      }
      hooks.render(acc / tickSeconds, dt);
    } else {
      acc = 0;
      hooks.render(0, 0);
    }
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
  return {
    resetClock() {
      last = performance.now();
      acc = 0;
    },
  };
}
