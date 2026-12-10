// Desktop shell: runs the built game (dist/) in its own window.
//
// The game is served from a private app:// origin rather than file:// so the
// saved settings, best scores and history (localStorage) always live under the
// same origin. Fullscreen is the window's own fullscreen, not the page's
// Fullscreen API, so Esc stays the game's pause key.

'use strict';

const {
  app,
  BrowserWindow,
  Menu,
  ipcMain,
  net,
  protocol,
  screen: electronScreen,
} = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createCursorClip } = require('./cursor-clip.cjs');
const { createMouseSpeed } = require('./mouse-speed.cjs');
const { createUpdater } = require('./updater.cjs');

const SCHEME = 'app';
const HOST = 'kite-lab';
const DIST = path.join(__dirname, '..', 'dist');
/** Set by `npm run desktop:dev` to load the Vite dev server instead of dist/. */
const DEV_URL = process.env.KITE_DEV_URL;

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// ---------------------------------------------------------------- window state

const DEFAULT_STATE = { fullscreen: true, bounds: null };

function statePath() {
  return path.join(app.getPath('userData'), 'window-state.json');
}

function loadWindowState() {
  try {
    const raw = JSON.parse(fs.readFileSync(statePath(), 'utf8'));
    const b = raw && raw.bounds;
    const validBounds =
      b &&
      [b.x, b.y, b.width, b.height].every(Number.isFinite) &&
      b.width >= 640 &&
      b.height >= 400;
    return {
      fullscreen: typeof raw.fullscreen === 'boolean' ? raw.fullscreen : true,
      // Drop saved bounds that are no longer on any monitor (monitor unplugged).
      bounds: validBounds && onSomeDisplay(b) ? b : null,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function onSomeDisplay(b) {
  return electronScreen.getAllDisplays().some(({ workArea: w }) => {
    const x = Math.max(b.x, w.x);
    const y = Math.max(b.y, w.y);
    return (
      Math.min(b.x + b.width, w.x + w.width) - x >= 100 &&
      Math.min(b.y + b.height, w.y + w.height) - y >= 100
    );
  });
}

function saveWindowState(win) {
  try {
    const state = {
      fullscreen: win.isFullScreen(),
      bounds: win.getNormalBounds(),
    };
    fs.writeFileSync(statePath(), JSON.stringify(state));
  } catch {
    /* losing the window position is harmless */
  }
}

// ---------------------------------------------------------------- app:// files

function serveDist(request) {
  const url = new URL(request.url);
  if (url.host !== HOST) return new Response('Not found', { status: 404 });
  const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const file = path.normalize(path.join(DIST, rel));
  // Never serve anything outside dist/.
  if (!file.startsWith(DIST + path.sep)) return new Response('Not found', { status: 404 });
  return net.fetch(pathToFileURL(file).toString()).then((res) => {
    if (!res.ok) return res;
    const headers = new Headers(res.headers);
    headers.set(
      'Content-Type',
      MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    );
    headers.set('Content-Security-Policy', CSP);
    return new Response(res.body, { status: res.status, headers });
  });
}

// ---------------------------------------------------------------- window

/** @type {BrowserWindow | null} */
let win = null;
/** @type {ReturnType<typeof createCursorClip> | null} */
let cursorClip = null;
/** @type {ReturnType<typeof createMouseSpeed> | null} */
let mouseSpeed = null;

function createWindow() {
  const saved = loadWindowState();
  win = new BrowserWindow({
    title: 'Kite Lab',
    width: saved.bounds?.width ?? 1280,
    height: saved.bounds?.height ?? 800,
    x: saved.bounds?.x,
    y: saved.bounds?.y,
    minWidth: 640,
    minHeight: 400,
    fullscreen: saved.fullscreen,
    backgroundColor: '#0b0f16',
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  win.once('ready-to-show', () => win?.show());
  cursorClip = createCursorClip(win);
  mouseSpeed = createMouseSpeed(win, app.getPath('userData'));

  // F11 / Alt+Enter are handled in the page (src/ui/desktop-ui.ts) and come
  // back through kite:set-fullscreen.
  const notify = () => win?.webContents.send('kite:fullscreen', win.isFullScreen());
  win.on('enter-full-screen', notify);
  win.on('leave-full-screen', notify);
  win.on('close', () => {
    cursorClip?.release();
    mouseSpeed?.release();
    if (win) saveWindowState(win);
  });
  win.on('closed', () => {
    win = null;
    cursorClip = null;
    mouseSpeed = null;
  });

  // The game never navigates or opens windows; refuse anything that tries.
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.loadURL(DEV_URL || `${SCHEME}://${HOST}/index.html`);
}

// ---------------------------------------------------------------- start

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });

  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle(SCHEME, serveDist);

    ipcMain.handle('kite:get-fullscreen', () => win?.isFullScreen() ?? false);
    ipcMain.on('kite:set-fullscreen', (_e, on) => win?.setFullScreen(Boolean(on)));
    ipcMain.on('kite:quit', () => app.quit());
    // The page asks for the lock only while a run is active and unpaused.
    ipcMain.on('kite:cursor-lock', (_e, on) => cursorClip?.setWanted(Boolean(on)));
    // Mouse sensitivity (0..100) while the window is focused, or null for Windows' own.
    ipcMain.on('kite:mouse-speed', (_e, v) =>
      mouseSpeed?.setWanted(typeof v === 'number' ? v : null),
    );
    // The user's own pointer-speed level, so the slider can start where their mouse is.
    ipcMain.handle('kite:get-mouse-speed', () => mouseSpeed?.userLevel() ?? null);

    const updater = createUpdater((status) => win?.webContents.send('kite:update', status));
    ipcMain.handle('kite:get-update', () => updater.status);
    ipcMain.handle('kite:get-version', () => app.getVersion());
    ipcMain.on('kite:update-restart', () => updater.restart());
    ipcMain.on('kite:update-download', () => updater.openDownload());

    createWindow();
    updater.start();
  });

  app.on('before-quit', () => {
    cursorClip?.release();
    mouseSpeed?.release();
  });
  app.on('window-all-closed', () => app.quit());
}
