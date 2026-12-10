// Pointer lock for the aim mode: hides the cursor, turns raw mouse movement into
// view turns and left-clicks into shots.

export interface AimPointerHooks {
  /** Mouse moved while locked (counts). */
  onLook(dx: number, dy: number): void;
  /** Left button pressed while locked. */
  onShoot(): void;
  /** Lock gained or lost (Esc, Alt+Tab, exitPointerLock). */
  onLockChange(locked: boolean): void;
}

export class AimPointer {
  constructor(
    private readonly canvas: HTMLCanvasElement,
    hooks: AimPointerHooks,
  ) {
    document.addEventListener('pointerlockchange', () => hooks.onLockChange(this.locked));
    document.addEventListener('pointerlockerror', () => hooks.onLockChange(false));
    // Under pointer lock, movementX/Y are the mouse's own counts (the sum since the last
    // event), so nothing is lost when the browser merges events into one per frame.
    document.addEventListener('mousemove', (e) => {
      if (this.locked && (e.movementX !== 0 || e.movementY !== 0)) {
        hooks.onLook(e.movementX, e.movementY);
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (this.locked && e.button === 0) hooks.onShoot();
    });
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  /**
   * Asks for pointer lock. Must run inside a click or key press. Asks for raw
   * (unaccelerated) movement first, so Windows' pointer speed and acceleration don't
   * change the aim, and falls back to plain lock where that isn't supported.
   */
  lock(): void {
    if (this.locked) return;
    const c = this.canvas as HTMLCanvasElement & {
      requestPointerLock(opts?: { unadjustedMovement?: boolean }): Promise<void> | void;
    };
    try {
      const p = c.requestPointerLock({ unadjustedMovement: true });
      if (p && typeof p.catch === 'function') {
        p.catch((err: unknown) => {
          // NotSupportedError: no raw input here; anything else (too soon after Esc,
          // no user gesture) is reported through pointerlockerror.
          if (err instanceof DOMException && err.name === 'NotSupportedError') {
            const q = c.requestPointerLock();
            if (q && typeof q.catch === 'function') q.catch(() => undefined);
          }
        });
      }
    } catch {
      c.requestPointerLock();
    }
  }

  unlock(): void {
    if (this.locked) document.exitPointerLock();
  }
}
