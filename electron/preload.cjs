// The only bridge between the game page and the desktop shell. The page gets
// three narrow functions, never Node or Electron APIs. See src/desktop.ts.

'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kiteDesktop', {
  getFullscreen: () => ipcRenderer.invoke('kite:get-fullscreen'),
  setFullscreen: (on) => ipcRenderer.send('kite:set-fullscreen', Boolean(on)),
  onFullscreenChange: (cb) => {
    ipcRenderer.on('kite:fullscreen', (_e, on) => cb(Boolean(on)));
  },
  quit: () => ipcRenderer.send('kite:quit'),
});
