// Bridge to the Windows desktop shell (electron/preload.cjs). Undefined when
// the game runs in a normal browser, so every caller must handle that.

export interface DesktopBridge {
  getFullscreen(): Promise<boolean>;
  setFullscreen(on: boolean): void;
  onFullscreenChange(cb: (on: boolean) => void): void;
  quit(): void;
  /** Confine the cursor to the window (applied only while it is focused). */
  setCursorLock(on: boolean): void;
}

export const desktop: DesktopBridge | undefined = (window as { kiteDesktop?: DesktopBridge })
  .kiteDesktop;
