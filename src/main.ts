// Boot: wires the fixed-step loop, input, simulation, renderer and DOM overlays.

import './style.css';
import { turnMultiplier } from './aim/config';
import { aimRecord } from './aim/report';
import { AimPointer } from './aim/pointer';
import { AimRenderer } from './aim/render';
import {
  aimLook,
  aimShoot,
  aimSummary,
  aimTick,
  createAimState,
  takeAimEvents,
  type AimState,
} from './aim/sim';
import { SoundPlayer } from './audio/audio';
import { CLICK, DT } from './config';
import { startLoop } from './core/loop';
import { Input, type InputOptions } from './core/input';
import { randomSeed } from './core/rng';
import { Viewport } from './core/viewport';
import { mapFor } from './maps';
import type { Point } from './maps/types';
import { DEFAULT_SPOTS } from './maps/valley';
import { DebugOverlay } from './render/debug';
import { minimapRect } from './render/terrain';
import { FxSystem } from './render/fx';
import { COLORBLIND, STANDARD } from './render/palette';
import { Renderer } from './render/renderer';
import { clearEvents, createState, enemyAt, stepSim, summarize, type SimState } from './sim';
import { desktop } from './desktop';
import { setupDesktopUi } from './ui/desktop-ui';
import { byId } from './ui/dom';
import { Menu } from './ui/menu';
import { PauseOverlay } from './ui/pause';
import { ResultsOverlay } from './ui/results';
import { SettingsPanel } from './ui/settings-panel';
import {
  loadBest,
  loadHistory,
  loadSettings,
  saveBest,
  saveHistory,
  saveSettings,
} from './ui/storage';
import { addRun, makeRecord } from './history';
import { focusOf } from './report';
import { historyKey, type SimModeKey } from './modes';
import { createRunLog, recordEvents, recordPath } from './review';
import { clampMouseSpeed, mouseSlider, type Settings } from './settings';

let settings: Settings = loadSettings();
/** Big map: where each drill plays, if moved from its default spot (this session). */
const drillSpots: Partial<Record<SimModeKey, Point>> = {};
/** The map for a mode, at its chosen spot on the big map. */
const mapForMode = (mode: SimModeKey): ReturnType<typeof mapFor> =>
  mapFor(settings.map, mode, drillSpots[mode]);
/** The map for the chosen map and mode (Aim has none: the menu shows the kiting area). */
const chosenMap = (): ReturnType<typeof mapFor> =>
  mapForMode(settings.mode === 'aim' ? 'kite' : settings.mode);
let map = chosenMap();
const canvas = byId('game', HTMLCanvasElement);
const view = new Viewport(canvas, map.world.w, map.world.h);
view.setTilt(settings.camera);
const renderer = new Renderer(canvas, view, map);
renderer.centreOnArea();
const fx = new FxSystem();
const debug = new DebugOverlay();
const audio = new SoundPlayer();

let state: SimState | null = null;
/** The first-person aim run, if one is on (then `state` is null). */
let aim: AimState | null = null;
/** Aim run started but the pointer isn't locked yet: the clock waits for a click. */
let aimWaiting = false;
const aimRenderer = new AimRenderer();
let paused = false;
let endHandled = false;
let showRange = true;
let ticksThisFrame = 0;
/** This run's clicks, mistakes and path, for the results-screen click map. */
let runLog = createRunLog();

const inputOptions: InputOptions = {
  leftClickAttackMove: settings.leftClickAttackMove,
  keys: settings.keys,
};

const isActive = (): boolean =>
  !paused &&
  ((state !== null && state.status === 'running') ||
    (aim !== null && aim.status === 'running' && !aimWaiting));

const aimPointer = new AimPointer(canvas, {
  onLook: (dx, dy) => {
    if (aim && isActive()) aimLook(aim, dx, dy, turnMultiplier(mouseSlider(settings)));
  },
  onShoot: () => {
    if (aim && isActive()) aimShoot(aim);
  },
  onLockChange: (locked) => {
    if (!aim || aim.status !== 'running') return;
    if (locked) {
      // Starting, or resuming from pause.
      aimWaiting = false;
      if (paused) setPaused(false);
      loop.resetClock();
    } else if (!aimWaiting && !paused) {
      setPaused(true);
    }
  },
});
/** Clicking near a drill's default spot on the minimap goes back to it (world units). */
const SNAP_TO_DEFAULT = 220;

// Big map: clicking the minimap during a drill moves the drill there and restarts it.
// Capture phase, so the click never reaches the game as a move or attack.
canvas.addEventListener(
  'pointerdown',
  (e) => {
    const s = state;
    const t = map.terrain;
    if (!s || !t || paused || s.status !== 'running' || e.pointerType === 'touch') return;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * view.dpr;
    const y = (e.clientY - r.top) * view.dpr;
    const mm = minimapRect(canvas.width, canvas.height, view.dpr);
    if (x < mm.x || y < mm.y || x > mm.x + mm.size || y > mm.y + mm.size) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const wx = ((x - mm.x) / mm.size) * t.size;
    const wy = ((y - mm.y) / mm.size) * t.size;
    const home = DEFAULT_SPOTS[s.mode].at;
    if (Math.hypot(wx - home.x, wy - home.y) < SNAP_TO_DEFAULT) delete drillSpots[s.mode];
    else drillSpots[s.mode] = { x: wx, y: wy };
    startGame();
  },
  { capture: true },
);

// Before the first lock (or if it was refused), clicking the view starts the run.
canvas.addEventListener('mousedown', (e) => {
  if (aim && aim.status === 'running' && aimWaiting && e.button === 0) aimPointer.lock();
});

const input = new Input(canvas, view, inputOptions, {
  getState: () => state,
  isActive,
  onPauseToggle: () => {
    if (settingsPanel.visible) return;
    if (state && state.status === 'running') setPaused(!paused);
    // Aim: Esc pauses. Resuming needs a click (pointer lock can't be taken on Esc).
    else if (aim && aim.status === 'running' && !aimWaiting && !paused) setPaused(true);
  },
  onRestart: () => {
    const over = (state && state.status !== 'running') || (aim && aim.status !== 'running');
    if (over && results.visible) startGame();
  },
  onToggleRange: () => {
    showRange = !showRange;
  },
  onToggleDebug: () => {
    debug.visible = !debug.visible;
  },
  onFocusLost: () => {
    if (isActive()) setPaused(true);
  },
});

/** Applies and saves new settings. Takes effect immediately, even mid-run. */
function applySettings(next: Settings): void {
  settings = next;
  saveSettings(settings);
  inputOptions.keys = settings.keys;
  inputOptions.leftClickAttackMove = settings.leftClickAttackMove;
  audio.setVolume(settings.volume, settings.muted);
  applyPalette();
  desktop?.setMouseSpeed(settings.mouseSpeed);
  view.setTilt(settings.camera);
  if (!state) {
    // The menu draws the chosen map behind it.
    map = chosenMap();
    renderer.setMap(map);
    renderer.centreOnArea();
  }
  menu.update(settings);
}

function applyPalette(): void {
  renderer.palette = fx.palette = settings.colorblind ? COLORBLIND : STANDARD;
}

const settingsPanel = new SettingsPanel(() => settings, applySettings);
const menu = new Menu(
  startGame,
  () => {
    menu.hide();
    settingsPanel.open(() => menu.show());
  },
  (choice) => applySettings({ ...settings, ...choice }),
);
menu.update(settings);
audio.setVolume(settings.volume, settings.muted);
applyPalette();
const pauseUi = new PauseOverlay(
  // Aim: resume once the pointer is locked again (see onLockChange).
  () => (aim ? aimPointer.lock() : setPaused(false)),
  () => {
    pauseUi.setVisible(false);
    settingsPanel.open(() => pauseUi.setVisible(true));
  },
  quitToMenu,
);
const results = new ResultsOverlay(startGame, () => {
  results.hide();
  state = null;
  aim = null;
  menu.show();
});
const pauseHint = byId('pauseHint');
if (desktop) {
  setupDesktopUi(desktop);
  desktop.setMouseSpeed(settings.mouseSpeed);
  // First launch with the slider: start it at the player's own pointer speed, so nothing
  // changes until they move it.
  if (settings.mouseSpeed === null) {
    void desktop.getMouseSpeed().then((level) => {
      if (settings.mouseSpeed === null && typeof level === 'number' && level >= 1) {
        applySettings({ ...settings, mouseSpeed: clampMouseSpeed(level * 5) });
      }
    });
  }
}

function startGame(): void {
  if (settings.mode === 'aim') {
    startAim();
    return;
  }
  aim = null;
  showRange = settings.showRange;
  map = mapForMode(settings.mode);
  renderer.setMap(map);
  renderer.centreOnArea();
  state = createState({
    seed: randomSeed(),
    mode: settings.mode,
    difficulty: settings.difficulty,
    attackSpeed: settings.attackSpeed,
    extraEnemies: settings.extraEnemies,
    map,
  });
  paused = false;
  endHandled = false;
  runLog = createRunLog();
  recordPath(runLog, 0, state.player.x, state.player.y);
  fx.clear();
  input.reset();
  menu.hide();
  results.hide();
  pauseUi.setVisible(false);
  loop.resetClock();
}

function startAim(): void {
  state = null;
  aim = createAimState({ seed: randomSeed(), difficulty: settings.difficulty });
  aimWaiting = true;
  paused = false;
  endHandled = false;
  aimRenderer.clear();
  input.reset();
  menu.hide();
  results.hide();
  pauseUi.setVisible(false);
  loop.resetClock();
  // Start and Play again are clicks, so this usually locks at once and the clock starts;
  // otherwise the view shows "Click to start".
  aimPointer.lock();
}

function setPaused(v: boolean): void {
  const running = (state && state.status === 'running') || (aim && aim.status === 'running');
  if (!running) return;
  paused = v;
  pauseHint.textContent = aim
    ? 'Click Resume to pick the mouse back up.'
    : 'Press Esc or click Resume.';
  if (aim) {
    if (v) aimPointer.unlock();
    pauseUi.setVisible(v);
    loop.resetClock();
    return;
  }
  // Pausing releases a held right button, like the prototype.
  input.releaseHeld();
  input.armed = false;
  pauseUi.setVisible(v);
  loop.resetClock();
}

function quitToMenu(): void {
  paused = false;
  pauseUi.setVisible(false);
  state = null;
  aim = null;
  aimPointer.unlock();
  menu.show();
}

function endRun(s: SimState): void {
  endHandled = true;
  input.reset();
  const key = historyKey(s.mode, s.difficultyKey);
  const best = loadBest();
  const previousBest = best[key] ?? 0;
  if (s.score > previousBest) {
    best[key] = s.score;
    saveBest(best);
  }
  const survived = s.status === 'won';
  const summary = summarize(s.stats, s.tick, s.attack.interval);
  const record = makeRecord(
    {
      at: Date.now(),
      score: s.score,
      survived,
      attackSpeed: s.attack.attackSpeed,
      extraEnemies: s.extraEnemies,
      mode: s.mode,
      map: s.map.id,
      focus: focusOf(s.mode, summary),
    },
    summary,
  );
  const history = addRun(loadHistory(), key, record);
  saveHistory(history);
  results.show({
    mode: s.mode,
    survived,
    score: s.score,
    difficulty: s.difficultyKey,
    attackSpeed: s.attack.attackSpeed,
    extraEnemies: s.extraEnemies,
    summary,
    previousBest,
    history: history[key] ?? [],
    log: runLog,
    map: s.map,
  });
}

function endAim(a: AimState): void {
  endHandled = true;
  aimPointer.unlock();
  const key = historyKey('aim', a.difficulty);
  const summary = aimSummary(a);
  const best = loadBest();
  const previousBest = best[key] ?? 0;
  if (summary.score > previousBest) {
    best[key] = summary.score;
    saveBest(best);
  }
  const history = addRun(loadHistory(), key, aimRecord(Date.now(), summary));
  saveHistory(history);
  results.showAim({
    difficulty: a.difficulty,
    summary,
    previousBest,
    history: history[key] ?? [],
  });
}

// Windows app: confine the cursor while a run is active (sent only on change).
let cursorLocked = false;
function updateCursorLock(active: boolean): void {
  const want = active && settings.lockCursor;
  if (desktop && want !== cursorLocked) {
    cursorLocked = want;
    desktop.setCursorLock(want);
  }
}

let cursorStyle = '';
function setCursor(c: string): void {
  if (c !== cursorStyle) {
    canvas.style.cursor = c;
    cursorStyle = c;
  }
}

/** The current drill's default spot, marked on the minimap. */
const spotMarker: Point[] = [{ x: 0, y: 0 }];
const renderOpts = {
  showRange: true,
  hover: null as ReturnType<typeof enemyAt>,
  minimapSpots: null as readonly { x: number; y: number }[] | null,
  minimapHint: null as string | null,
  armed: false,
  leftClickAttackMove: false,
};

const loop = startLoop(DT, {
  shouldStep: isActive,
  step: () => {
    if (aim) {
      aimTick(aim, DT);
      ticksThisFrame++;
      return;
    }
    if (!state) return;
    stepSim(state, input.takeCommands());
    ticksThisFrame++;
  },
  render: (alpha, frameDt) => {
    if (aim) {
      renderAim(aim, frameDt);
      return;
    }
    const s = state;
    if (s) {
      fx.consume(s.events, s.eventCount);
      audio.consume(s.events, s.eventCount);
      recordEvents(runLog, s.events, s.eventCount);
      recordPath(runLog, s.tick, s.player.x, s.player.y);
      clearEvents(s);
      if (s.status !== 'running' && !endHandled) endRun(s);
    }
    fx.update(frameDt);

    const active = isActive();
    const hover =
      s && active && input.cursorInside
        ? enemyAt(s, input.cursor.x, input.cursor.y, CLICK.targetTolerance, view.bodyLift)
        : null;
    renderOpts.showRange = showRange;
    renderOpts.hover = hover;
    if (s && map.terrain) {
      spotMarker[0] = DEFAULT_SPOTS[s.mode].at;
      renderOpts.minimapSpots = spotMarker;
      renderOpts.minimapHint = 'Click the minimap to move this drill';
    } else {
      renderOpts.minimapSpots = null;
      renderOpts.minimapHint = null;
    }
    renderOpts.armed = input.armed;
    renderOpts.leftClickAttackMove = inputOptions.leftClickAttackMove;
    renderer.draw(s, alpha, fx, renderOpts);
    // The camera may have moved under a still mouse.
    input.refreshCursor();

    debug.sample(frameDt, ticksThisFrame);
    ticksThisFrame = 0;
    debug.draw(renderer.context, canvas.width, view.dpr);

    updateCursorLock(active);

    // Real OS cursor only; just swap its style for armed / hover states.
    setCursor(active ? (input.armed ? 'cell' : hover ? 'pointer' : 'default') : 'default');
  },
});

function renderAim(a: AimState, frameDt: number): void {
  const events = takeAimEvents(a);
  aimRenderer.consume(events);
  for (const e of events) {
    if (e.type === 'shot') audio.play('shot');
    else if (e.type === 'hit') audio.play('pop');
  }
  if (a.status !== 'running' && !endHandled) endAim(a);
  aimRenderer.update(frameDt);
  aimRenderer.draw(renderer.context, a, { waiting: aimWaiting });
  debug.sample(frameDt, ticksThisFrame);
  ticksThisFrame = 0;
  debug.draw(renderer.context, canvas.width, view.dpr);
  // Pointer lock confines the mouse; the Windows cursor clip would only fight it.
  updateCursorLock(false);
  setCursor(aimWaiting || paused ? 'default' : 'none');
}

// Keep the backing store matched to the window and device-pixel ratio.
function watchDpr(): void {
  const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
  mq.addEventListener(
    'change',
    () => {
      view.resize();
      watchDpr();
    },
    { once: true },
  );
}
window.addEventListener('resize', () => view.resize());
watchDpr();

// Dev-only handle for poking at the running game from the browser console.
if (import.meta.env.DEV) {
  Object.assign(window, {
    __kite: {
      get state() {
        return state;
      },
      get aim() {
        return aim;
      },
      aimPointer,
      view,
      input,
      renderer,
      fx,
      renderOpts,
      audio,
    },
  });
}
