// Pointer + keyboard → queued sim commands. Commands fire on press (pointerdown),
// are timestamped, and are handed to the sim at the start of the next tick.

import type { KeyBindings } from '../config';
import { resolveRightClick, type Command, type CursorCommand, type SimState } from '../sim';
import type { MutablePoint, Viewport } from './viewport';

export interface InputOptions {
  /** Left-click issues attack-move without pressing the attack-move key first. */
  leftClickAttackMove: boolean;
  keys: KeyBindings;
}

export interface InputCallbacks {
  /** Current run, or null in menus. Used to hit-test right-clicks. */
  getState(): SimState | null;
  /** True while a run is in progress and not paused: only then do clicks become commands. */
  isActive(): boolean;
  onPauseToggle(): void;
  onRestart(): void;
  onToggleRange(): void;
  onToggleDebug(): void;
  /** Window lost focus or was hidden. */
  onFocusLost(): void;
}

const BUTTON_LEFT = 0;
const BUTTON_RIGHT = 2;
/** `PointerEvent.buttons` bit for each `button` value (left 1, right 2, middle 4). */
const BUTTON_BIT: Record<number, number> = { 0: 1, 1: 4, 2: 2 };

export class Input {
  /** Attack-move key pressed; the next left-click issues attack-move. */
  armed = false;
  /** Latest cursor position in world units. */
  readonly cursor: MutablePoint;
  /** Whether the cursor is over the canvas (for hover effects). */
  cursorInside = false;

  private clientX = 0;
  private clientY = 0;
  private queue: Command[] = [];
  private spare: Command[] = [];
  private cursorDirty = false;
  private rightDown = false;
  private readonly cursorCmd: CursorCommand = { type: 'cursor', x: 0, y: 0, time: 0 };

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly view: Viewport,
    readonly options: InputOptions,
    private readonly cb: InputCallbacks,
  ) {
    this.cursor = { x: view.worldW / 2, y: view.worldH / 2 };
    this.clientX = window.innerWidth / 2;
    this.clientY = window.innerHeight / 2;
    this.attach();
  }

  /**
   * Returns the commands queued since the last call (plus the latest cursor
   * position if it moved) and starts a fresh queue. The returned array is reused
   * on the call after next, so consume it immediately.
   */
  takeCommands(): readonly Command[] {
    if (this.cursorDirty) {
      this.cursorDirty = false;
      this.cursorCmd.x = this.cursor.x;
      this.cursorCmd.y = this.cursor.y;
      this.cursorCmd.time = performance.now();
      this.queue.push(this.cursorCmd);
    }
    const out = this.queue;
    this.queue = this.spare;
    this.queue.length = 0;
    this.spare = out;
    return out;
  }

  /**
   * Re-reads the ground point under the cursor. Call after the camera moves: the mouse
   * may be still while the world slides under it.
   */
  refreshCursor(): void {
    const x = this.cursor.x;
    const y = this.cursor.y;
    this.view.toWorld(this.clientX, this.clientY, this.cursor);
    if (this.cursor.x !== x || this.cursor.y !== y) this.cursorDirty = true;
  }

  /** Drop pending clicks and held state, e.g. when a run starts or ends. */
  reset(): void {
    this.queue.length = 0;
    this.armed = false;
    this.rightDown = false;
    this.cursorDirty = true;
  }

  /** Release a held right button (sent to the sim as a `release` command). */
  releaseHeld(time = performance.now()): void {
    this.rightDown = false;
    this.queue.push({ type: 'release', time });
  }

  private attach(): void {
    const c = this.canvas;
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;
      this.trackCursor(e.clientX, e.clientY);
      // Capture so the matching pointerup arrives even if released outside the window.
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        /* capture is best-effort */
      }
      this.buttonDown(e.button, e.timeStamp);
    });
    window.addEventListener('pointerup', (e) => this.buttonUp(e.button, e.timeStamp));

    // A second button pressed while one is held arrives as a pointermove with
    // `button` set (chorded press), not as a pointerdown.
    const onMove = (e: PointerEvent): void => {
      if (e.button >= 0) {
        const bit = BUTTON_BIT[e.button] ?? 0;
        if (e.buttons & bit) {
          if (e.target === c) this.buttonDown(e.button, e.timeStamp);
        } else {
          this.buttonUp(e.button, e.timeStamp);
        }
      }
    };
    window.addEventListener('pointermove', onMove);

    // Cursor tracking: pointerrawupdate (where supported) is delivered as soon as
    // the OS reports motion instead of being aligned to animation frames.
    const track = (e: PointerEvent): void => {
      // The newest sample is the last coalesced event (or the event itself).
      const samples = e.getCoalescedEvents?.();
      const last = samples && samples.length > 0 ? samples[samples.length - 1] : e;
      this.trackCursor(last.clientX, last.clientY);
    };
    const hasRawUpdate =
      typeof (window as { onpointerrawupdate?: unknown }).onpointerrawupdate !== 'undefined';
    window.addEventListener(
      (hasRawUpdate ? 'pointerrawupdate' : 'pointermove') as 'pointermove',
      track,
    );
    c.addEventListener('pointerenter', () => (this.cursorInside = true));
    c.addEventListener('pointerleave', () => (this.cursorInside = false));

    window.addEventListener('keydown', (e) => this.keyDown(e));
    window.addEventListener('blur', () => this.focusLost());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.focusLost();
    });
  }

  private trackCursor(clientX: number, clientY: number): void {
    this.clientX = clientX;
    this.clientY = clientY;
    this.view.toWorld(clientX, clientY, this.cursor);
    this.cursorInside = true;
    this.cursorDirty = true;
  }

  private buttonDown(button: number, time: number): void {
    const state = this.cb.getState();
    if (!state || !this.cb.isActive()) return;
    const { x, y } = this.cursor;
    if (button === BUTTON_RIGHT) {
      this.queue.push(resolveRightClick(state, x, y, time, this.view.bodyLift));
      this.rightDown = true;
      this.armed = false;
    } else if (button === BUTTON_LEFT && (this.armed || this.options.leftClickAttackMove)) {
      this.queue.push({ type: 'attackMove', x, y, time });
      this.armed = false;
    }
  }

  private buttonUp(button: number, time: number): void {
    if (button === BUTTON_RIGHT && this.rightDown) this.releaseHeld(time);
  }

  private focusLost(): void {
    if (this.rightDown) this.releaseHeld();
    this.cb.onFocusLost();
  }

  private keyDown(e: KeyboardEvent): void {
    const t = e.target;
    if (t instanceof HTMLInputElement || t instanceof HTMLSelectElement) return;
    const k = e.key.toLowerCase();

    if (k === 'f3') {
      e.preventDefault();
      this.cb.onToggleDebug();
      return;
    }
    if (k === 'escape') {
      this.cb.onPauseToggle();
      return;
    }
    if (k === 'r') {
      this.cb.onRestart();
      return;
    }
    if (!this.cb.isActive()) return;

    const keys = this.options.keys;
    if (k === keys.attackMove) {
      this.armed = true;
    } else if (k === keys.stop) {
      // Ignore auto-repeat so holding the key doesn't inflate APM.
      if (!e.repeat) this.queue.push({ type: 'stop', time: e.timeStamp });
    } else if (k === keys.toggleRange) {
      if (!e.repeat) this.cb.onToggleRange();
    }
  }
}
