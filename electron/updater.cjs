// Auto-updates from the project's GitHub Releases (see "publish" in package.json).
//
// The installed app downloads a newer version in the background and installs it
// when you quit (or straight away if you click "Restart now"). The portable exe
// can't replace itself, so it only reports that a newer version exists, with a
// button that opens the releases page. A failed or offline check stays silent.

'use strict';

const { app, shell } = require('electron');
const { autoUpdater } = require('electron-updater');

const RELEASES_URL = 'https://github.com/Wanjicreations/kite-lab/releases/latest';

/**
 * @typedef {{ state: 'idle' } |
 *   { state: 'available' | 'downloading' | 'ready', version: string }} UpdateStatus
 */

/** @param {(status: UpdateStatus) => void} send */
function createUpdater(send) {
  /** @type {UpdateStatus} */
  let status = { state: 'idle' };
  // electron-builder sets this for the portable exe only.
  const portable = Boolean(process.env.PORTABLE_EXECUTABLE_DIR);

  const set = (next) => {
    status = next;
    send(status);
  };

  autoUpdater.logger = null;
  autoUpdater.autoDownload = !portable;
  autoUpdater.autoInstallOnAppQuit = !portable;
  autoUpdater.on('update-available', (info) =>
    set({ state: portable ? 'available' : 'downloading', version: info.version }),
  );
  autoUpdater.on('update-downloaded', (info) => set({ state: 'ready', version: info.version }));
  autoUpdater.on('error', () => {
    // Offline, rate-limited or a broken download: try again next launch.
    if (status.state === 'downloading') set({ state: 'idle' });
  });

  return {
    /** Checks once, a few seconds after start-up. Only in the packaged app. */
    start() {
      if (!app.isPackaged) return;
      setTimeout(() => autoUpdater.checkForUpdates().catch(() => {}), 4000);
    },
    get status() {
      return status;
    },
    /** Installs a downloaded update now: quits, installs and relaunches. */
    restart() {
      if (status.state === 'ready') autoUpdater.quitAndInstall(true, true);
    },
    /** Portable exe: open the releases page to download the new version. */
    openDownload() {
      if (status.state === 'available') void shell.openExternal(RELEASES_URL);
    },
  };
}

module.exports = { createUpdater };
