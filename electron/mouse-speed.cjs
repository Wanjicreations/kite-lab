// Mouse sensitivity for the Windows app: while the game window is focused, the
// Windows pointer speed is set to the level picked in Settings, and your own speed
// is put back the moment the window loses focus, is minimised, closes or crashes.
//
// The setting is 0..100 in steps of 5. Windows has 20 pointer-speed levels, so
// level = value / 5 (0 and 5 both give the slowest level, 1), and 50 is Windows'
// default level, 10. The change is never written to your Windows profile, and if
// the app is killed before it can restore your speed, the next launch restores it
// from the file below.

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const SPI_GETMOUSESPEED = 0x0070;
const SPI_SETMOUSESPEED = 0x0071;

/** Settings value (0..100, step 5) -> Windows pointer-speed level (1..20). */
function speedLevel(value) {
  const v = Math.round(Math.min(100, Math.max(0, value)) / 5) * 5;
  return Math.max(1, v / 5);
}

/** @returns {{ get(): number | null, set(level: number): boolean } | null} */
function loadSpeedApi() {
  if (process.platform !== 'win32') return null;
  try {
    const koffi = require('koffi');
    const user32 = koffi.load('user32.dll');
    const getSpeed = user32.func(
      'bool __stdcall SystemParametersInfoW(uint32 action, uint32 param, _Out_ int *out, uint32 winIni)',
    );
    // SPI_SETMOUSESPEED takes the level itself in the pointer argument.
    const setSpeed = user32.func(
      'bool __stdcall SystemParametersInfoW(uint32 action, uint32 param, uintptr_t level, uint32 winIni)',
    );
    return {
      get() {
        const out = [0];
        return getSpeed(SPI_GETMOUSESPEED, 0, out, 0) ? out[0] : null;
      },
      // winIni 0: applies now, never saved to the user's profile.
      set: (level) => setSpeed(SPI_SETMOUSESPEED, 0, level, 0),
    };
  } catch (err) {
    console.error('Mouse speed control unavailable:', err);
    return null;
  }
}

/**
 * @param {import('electron').BrowserWindow} win
 * @param {string} userData folder for the restore file
 */
function createMouseSpeed(win, userData) {
  const api = loadSpeedApi();
  const restoreFile = path.join(userData, 'mouse-speed-restore.json');
  /** Settings value, or null to leave Windows alone. */
  let wanted = null;
  /** The user's own level while ours is applied, else null. */
  let original = null;

  function saveOriginal() {
    try {
      fs.writeFileSync(restoreFile, JSON.stringify({ level: original }));
    } catch {
      /* restoring on the next launch is a fallback only */
    }
  }

  function restore() {
    if (!api || original === null) return;
    api.set(original);
    original = null;
    try {
      fs.rmSync(restoreFile, { force: true });
    } catch {
      /* harmless */
    }
  }

  function apply() {
    if (!api) return;
    const ok =
      wanted !== null &&
      !win.isDestroyed() &&
      win.isVisible() &&
      win.isFocused() &&
      !win.isMinimized();
    if (!ok) {
      restore();
      return;
    }
    if (original === null) {
      const current = api.get();
      if (current === null) return;
      original = current;
      saveOriginal();
    }
    api.set(speedLevel(wanted));
  }

  // A previous run that was killed before it could put the user's speed back.
  if (api) {
    try {
      const { level } = JSON.parse(fs.readFileSync(restoreFile, 'utf8'));
      if (Number.isInteger(level) && level >= 1 && level <= 20) api.set(level);
      fs.rmSync(restoreFile, { force: true });
    } catch {
      /* no leftover: the normal case */
    }
  }

  const reapply = () => apply();
  for (const ev of ['focus', 'blur', 'show', 'hide', 'minimize', 'restore']) {
    win.on(/** @type {any} */ (ev), reapply);
  }
  win.webContents.on('render-process-gone', () => restore());
  win.on('closed', () => restore());

  return {
    available: api !== null,
    /** @param {number | null} value */
    setWanted(value) {
      wanted = typeof value === 'number' && Number.isFinite(value) ? value : null;
      apply();
    },
    release: restore,
    /** The user's own Windows level (1..20), even while ours is applied, or null. */
    userLevel() {
      if (original !== null) return original;
      return api ? api.get() : null;
    },
  };
}

module.exports = { createMouseSpeed, speedLevel };
