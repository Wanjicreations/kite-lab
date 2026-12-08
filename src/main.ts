// Boot: wires the fixed-step loop, input, simulation, renderer and DOM overlays.

import './style.css';
import { CLICK, DEFAULT_KEYS, DT, type KeyBindings } from './config';
import { startLoop } from './core/loop';
import { Input, type InputOptions } from './core/input';
import { randomSeed } from './core/rng';
import { Viewport } from './core/viewport';
import { ARENA } from './maps/arena';
import { DebugOverlay } from './render/debug';
import { FxSystem } from './render/fx';
import { Renderer } from './render/renderer';
import { clearEvents, createState, enemyAt, stepSim, summarize, type SimState } from './sim';
import { byId } from './ui/dom';
import { Menu } from './ui/menu';
import { PauseOverlay } from './ui/pause';
import { ResultsOverlay } from './ui/results';
import { loadBest, saveBest } from './ui/storage';

const map = ARENA;
const canvas = byId('game', HTMLCanvasElement);
const view = new Viewport(canvas, map.world.w, map.world.h);
const renderer = new Renderer(canvas, view, map);
const fx = new FxSystem();
const debug = new DebugOverlay();

let state: SimState | null = null;
let paused = false;
let endHandled = false;
let showRange = true;
let ticksThisFrame = 0;

const keys: KeyBindings = { ...DEFAULT_KEYS };
const inputOptions: InputOptions = { leftClickAttackMove: false, keys };

const isActive = (): boolean => state !== null && state.status === 'running' && !paused;

const input = new Input(canvas, view, inputOptions, {
  getState: () => state,
  isActive,
  onPauseToggle: () => {
    if (state && state.status === 'running') setPaused(!paused);
  },
  onRestart: () => {
    if (state && state.status !== 'running' && results.visible) startGame();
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

const menu = new Menu(startGame);
menu.showKeys(keys);
const pauseUi = new PauseOverlay(() => setPaused(false), quitToMenu);
const results = new ResultsOverlay(startGame, () => {
  results.hide();
  state = null;
  menu.show();
});

function startGame(): void {
  const opts = menu.read();
  inputOptions.leftClickAttackMove = opts.leftClickAttackMove;
  showRange = opts.showRange;
  state = createState({ seed: randomSeed(), difficulty: opts.difficulty, map });
  paused = false;
  endHandled = false;
  fx.clear();
  input.reset();
  menu.hide();
  results.hide();
  pauseUi.setVisible(false);
  loop.resetClock();
}

function setPaused(v: boolean): void {
  if (!state || state.status !== 'running') return;
  paused = v;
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
  menu.show();
}

function endRun(s: SimState): void {
  endHandled = true;
  input.reset();
  const best = loadBest();
  const previousBest = best[s.difficultyKey] ?? 0;
  if (s.score > previousBest) {
    best[s.difficultyKey] = s.score;
    saveBest(best);
  }
  results.show({
    survived: s.status === 'won',
    score: s.score,
    difficulty: s.difficultyKey,
    summary: summarize(s.stats, s.tick),
    previousBest,
  });
}

let cursorStyle = '';
function setCursor(c: string): void {
  if (c !== cursorStyle) {
    canvas.style.cursor = c;
    cursorStyle = c;
  }
}

const renderOpts = {
  showRange: true,
  hover: null as ReturnType<typeof enemyAt>,
  armed: false,
  leftClickAttackMove: false,
};

const loop = startLoop(DT, {
  shouldStep: isActive,
  step: () => {
    if (!state) return;
    stepSim(state, input.takeCommands());
    ticksThisFrame++;
  },
  render: (alpha, frameDt) => {
    const s = state;
    if (s) {
      fx.consume(s.events, s.eventCount);
      clearEvents(s);
      if (s.status !== 'running' && !endHandled) endRun(s);
    }
    fx.update(frameDt);

    const active = isActive();
    const hover =
      s && active && input.cursorInside
        ? enemyAt(s, input.cursor.x, input.cursor.y, CLICK.targetTolerance)
        : null;
    renderOpts.showRange = showRange;
    renderOpts.hover = hover;
    renderOpts.armed = input.armed;
    renderOpts.leftClickAttackMove = inputOptions.leftClickAttackMove;
    renderer.draw(s, alpha, fx, renderOpts);

    debug.sample(frameDt, ticksThisFrame);
    ticksThisFrame = 0;
    debug.draw(renderer.context, canvas.width, view.dpr);

    // Real OS cursor only; just swap its style for armed / hover states.
    setCursor(active ? (input.armed ? 'cell' : hover ? 'pointer' : 'default') : 'default');
  },
});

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
      view,
      input,
      renderer,
      fx,
      renderOpts,
    },
  });
}
