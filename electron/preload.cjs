// The only bridge between the game page and the desktop shell. The page gets
// a few narrow functions, never Node or Electron APIs. See src/desktop.ts.

'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kiteDesktop', {
  getFullscreen: () => ipcRenderer.invoke('kite:get-fullscreen'),
  setFullscreen: (on) => ipcRenderer.send('kite:set-fullscreen', Boolean(on)),
  onFullscreenChange: (cb) => {
    ipcRenderer.on('kite:fullscreen', (_e, on) => cb(Boolean(on)));
  },
  quit: () => ipcRenderer.send('kite:quit'),
  setCursorLock: (on) => ipcRenderer.send('kite:cursor-lock', Boolean(on)),
  setMouseSpeed: (v) => ipcRenderer.send('kite:mouse-speed', typeof v === 'number' ? v : null),
  getMouseSpeed: () => ipcRenderer.invoke('kite:get-mouse-speed'),
  getVersion: () => ipcRenderer.invoke('kite:get-version'),
  getUpdate: () => ipcRenderer.invoke('kite:get-update'),
  onUpdate: (cb) => {
    ipcRenderer.on('kite:update', (_e, status) => cb(status));
  },
  restartToUpdate: () => ipcRenderer.send('kite:update-restart'),
  downloadUpdate: () => ipcRenderer.send('kite:update-download'),
});
