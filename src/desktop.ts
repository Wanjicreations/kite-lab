// Bridge to the Windows desktop shell (electron/preload.cjs). Undefined when
// the game runs in a normal browser, so every caller must handle that.

/** Auto-update progress reported by the shell (electron/updater.cjs). */
export type UpdateStatus =
  | { state: 'idle' }
  /** Portable exe: a newer version exists; it can only be downloaded by hand. */
  | { state: 'available'; version: string }
  | { state: 'downloading'; version: string }
  /** Downloaded; installs on quit, or now via restartToUpdate(). */
  | { state: 'ready'; version: string };

export interface DesktopBridge {
  getFullscreen(): Promise<boolean>;
  setFullscreen(on: boolean): void;
  onFullscreenChange(cb: (on: boolean) => void): void;
  quit(): void;
  /** Confine the cursor to the window (applied only while it is focused). */
  setCursorLock(on: boolean): void;
  /** Windows pointer speed while the window is focused: 0..100 (step 5), or null for
   *  the user's own setting. */
  setMouseSpeed(value: number | null): void;
  /** The user's own Windows pointer-speed level (1..20), or null if unknown. */
  getMouseSpeed(): Promise<number | null>;
  getVersion(): Promise<string>;
  getUpdate(): Promise<UpdateStatus>;
  onUpdate(cb: (status: UpdateStatus) => void): void;
  /** Quit, install the downloaded update and relaunch. */
  restartToUpdate(): void;
  /** Portable exe: open the releases page. */
  downloadUpdate(): void;
}

export const desktop: DesktopBridge | undefined = (window as { kiteDesktop?: DesktopBridge })
  .kiteDesktop;
