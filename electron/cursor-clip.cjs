// Keeps the mouse cursor inside the game window during a run, so a hard flick
// on a multi-monitor setup can't land a click on another screen.
//
// Uses the Windows ClipCursor function through koffi. The page only says
// whether a run is active (kite:cursor-lock); this module decides whether the
// clip may actually apply (window focused, visible, not minimised) and
// releases it on every way out: pause, blur, minimise, close, crash.

'use strict';

const { screen: electronScreen } = require('electron');

/** @returns {((rect: {left:number, top:number, right:number, bottom:number} | null) => boolean) | null} */
function loadClipCursor() {
  if (process.platform !== 'win32') return null;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    koffi.struct('RECT', { left: 'int32', top: 'int32', right: 'int32', bottom: 'int32' });
    const ClipCursor = user32.func('bool __stdcall ClipCursor(const RECT *lpRect)');
    return (rect) => ClipCursor(rect);
  } catch (err) {
    console.error('Cursor lock unavailable:', err);
    return null;
  }
}

/**
 * @param {import('electron').BrowserWindow} win
 * @returns {{ setWanted(on: boolean): void, release(): void, available: boolean }}
 */
function createCursorClip(win) {
  const clipCursor = loadClipCursor();
  let wanted = false;
  let clipped = false;

  function apply() {
    if (!clipCursor) return;
    const ok =
      wanted && !win.isDestroyed() && win.isVisible() && win.isFocused() && !win.isMinimized();
    if (ok) {
      // ClipCursor wants physical screen pixels; Electron bounds are DIPs.
      const r = electronScreen.dipToScreenRect(win, win.getContentBounds());
      clipCursor({ left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height });
      clipped = true;
    } else if (clipped) {
      // Only release a clip we set, so we never clear another app's.
      clipCursor(null);
      clipped = false;
    }
  }

  const reapply = () => apply();
  for (const ev of [
    'focus',
    'blur',
    'show',
    'hide',
    'move',
    'resize',
    'minimize',
    'restore',
    'enter-full-screen',
    'leave-full-screen',
  ]) {
    win.on(/** @type {any} */ (ev), reapply);
  }
  electronScreen.on('display-metrics-changed', reapply);
  win.webContents.on('render-process-gone', () => {
    wanted = false;
    apply();
  });
  win.on('closed', () => electronScreen.off('display-metrics-changed', reapply));

  return {
    available: clipCursor !== null,
    setWanted(on) {
      wanted = on;
      apply();
    },
    release() {
      wanted = false;
      apply();
    },
  };
}

module.exports = { createCursorClip };
