// Results-screen click map: the arena with where you clicked, cancelled autos and got
// hit, plus your path; and a timeline of the mistakes below it. Hovering the timeline
// (or a mark) scrubs: the map shows where you were then and fades everything else.

import { RUN, TICK_HZ } from '../config';
import type { MapDef } from '../maps/types';
import { countMarks, positionAt, type Mark, type MarkKind, type RunLog } from '../review';

export interface ReviewSpec {
  log: RunLog;
  map: MapDef;
  /** Seconds survived (the timeline greys out the rest of the minute). */
  timeSurvived: number;
}

type LayerKey = MarkKind | 'path';

interface Layer {
  key: LayerKey;
  label: string;
  on: boolean;
}

// Validated as a set on the dark surface (all pairs): yellow, blue, magenta.
// Each also has its own shape, so colour never carries the meaning alone.
const COLOR = {
  nearMiss: '#d28e05',
  cancel: '#338ced',
  hit: '#e24d8b',
  target: '#c9d1d9',
  move: '#5b6878',
  path: 'rgba(201,209,217,0.28)',
  pathNow: 'rgba(201,209,217,0.85)',
  surface: '#0e141c',
} as const;

/** Bottom to top. */
const DRAW_ORDER: readonly MarkKind[] = ['move', 'target', 'cancel', 'nearMiss', 'hit'];
/** Timeline lanes, top to bottom. */
const LANES: readonly MarkKind[] = ['nearMiss', 'cancel', 'hit'];

const NAMES: Record<MarkKind, string> = {
  nearMiss: 'Near-miss',
  cancel: 'Cancelled auto',
  hit: 'Hit taken',
  target: 'Click on an enemy',
  move: 'Move click',
};

/** Marks within this many seconds of the scrub time stay bright. */
const SCRUB_WINDOW = 1;
const TIME_H = 70;
const TIME_PAD = 10;
const LANE_Y = [12, 30, 48];

function div(cls: string, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  return d;
}

function shape(ctx: CanvasRenderingContext2D, kind: MarkKind, x: number, y: number): void {
  switch (kind) {
    case 'move':
    case 'target':
      ctx.fillStyle = COLOR[kind];
      ctx.beginPath();
      ctx.arc(x, y, kind === 'move' ? 2 : 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'nearMiss':
      ctx.beginPath();
      ctx.moveTo(x - 4.5, y - 4.5);
      ctx.lineTo(x + 4.5, y + 4.5);
      ctx.moveTo(x + 4.5, y - 4.5);
      ctx.lineTo(x - 4.5, y + 4.5);
      ctx.strokeStyle = COLOR.surface; // 2px surface ring where marks overlap
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = COLOR.nearMiss;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      break;
    case 'cancel':
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.strokeStyle = COLOR.surface;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = COLOR.cancel;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      break;
    case 'hit':
      ctx.beginPath();
      ctx.moveTo(x, y - 6);
      ctx.lineTo(x + 6, y);
      ctx.lineTo(x, y + 6);
      ctx.lineTo(x - 6, y);
      ctx.closePath();
      ctx.fillStyle = COLOR.hit;
      ctx.fill();
      ctx.strokeStyle = COLOR.surface;
      ctx.lineWidth = 2;
      ctx.stroke();
      break;
  }
}

/** The legend swatch: the same shape, drawn on a tiny canvas. */
function swatch(key: LayerKey): HTMLCanvasElement {
  const c = document.createElement('canvas');
  const dpr = window.devicePixelRatio || 1;
  c.width = c.height = Math.round(16 * dpr);
  c.className = 'review-swatch';
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (key === 'path') {
      ctx.strokeStyle = COLOR.pathNow;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(2, 12);
      ctx.quadraticCurveTo(8, 0, 14, 8);
      ctx.stroke();
    } else {
      shape(ctx, key, 8, 8);
    }
  }
  return c;
}

const fmtTime = (tick: number): string => `${(tick / TICK_HZ).toFixed(1)}s`;

function describe(m: Mark): string {
  const name = m.kind === 'hit' ? `${NAMES.hit} (−${m.value})` : NAMES[m.kind];
  return `${name} at ${fmtTime(m.tick)}`;
}

export interface ReviewPanel {
  root: HTMLElement;
  /** Stops watching the panel's size. Call before throwing the panel away. */
  dispose: () => void;
}

export function reviewPanel(spec: ReviewSpec): ReviewPanel {
  const { log, map } = spec;
  const counts = countMarks(log);
  const layers: Layer[] = [
    { key: 'nearMiss', label: 'Near-misses', on: true },
    { key: 'cancel', label: 'Cancelled autos', on: true },
    { key: 'hit', label: 'Hits taken', on: true },
    { key: 'target', label: 'Clicks on enemies', on: true },
    { key: 'move', label: 'Move clicks', on: false },
    { key: 'path', label: 'Your path', on: true },
  ];
  const isOn = (k: LayerKey): boolean => layers.find((l) => l.key === k)?.on ?? false;

  const root = div('review');
  const heading = document.createElement('h2');
  heading.textContent = 'Where it happened';

  // Legend doubles as the layer filter.
  const legend = div('review-legend');
  for (const layer of layers) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'review-chip';
    b.setAttribute('aria-pressed', String(layer.on));
    const text = document.createElement('span');
    text.textContent = layer.key === 'path' ? layer.label : `${layer.label} ${counts[layer.key]}`;
    b.append(swatch(layer.key), text);
    b.addEventListener('click', () => {
      layer.on = !layer.on;
      b.setAttribute('aria-pressed', String(layer.on));
      draw();
    });
    legend.append(b);
  }

  const mapWrap = div('review-map-wrap');
  const mapCanvas = document.createElement('canvas');
  mapCanvas.className = 'review-map';
  mapCanvas.setAttribute('role', 'img');
  mapCanvas.setAttribute(
    'aria-label',
    `Arena map: ${counts.nearMiss} near-misses, ${counts.cancel} cancelled autos, ` +
      `${counts.hit} hits taken, ${counts.target} clicks on enemies.`,
  );
  const tip = div('review-tip hidden');
  mapWrap.append(mapCanvas, tip);

  const timeCanvas = document.createElement('canvas');
  timeCanvas.className = 'review-time';
  timeCanvas.setAttribute('role', 'img');
  timeCanvas.setAttribute('aria-label', 'Timeline of near-misses, cancelled autos and hits taken');

  const hint = div('hint', 'Hover the timeline or a mark to see where you were at that moment.');
  root.append(heading, legend, mapWrap, timeCanvas, hint);

  // ---- geometry -------------------------------------------------------------
  const b = map.bounds;
  let cssW = 0;
  let scale = 1;
  const mx = (x: number): number => (x - b.x) * scale;
  const my = (y: number): number => (y - b.y) * scale;
  const runTicks = RUN.duration * TICK_HZ;
  const tx = (tick: number): number => TIME_PAD + (tick / runTicks) * (cssW - 2 * TIME_PAD);

  /** Tick being scrubbed, or null. */
  let scrub: number | null = null;

  function resize(): void {
    const w = Math.floor(mapWrap.clientWidth);
    if (w <= 0 || w === cssW) return;
    cssW = w;
    scale = w / b.w;
    const dpr = window.devicePixelRatio || 1;
    const h = Math.round(b.h * scale);
    mapCanvas.width = Math.round(w * dpr);
    mapCanvas.height = Math.round(h * dpr);
    mapCanvas.style.height = `${h}px`;
    timeCanvas.width = Math.round(w * dpr);
    timeCanvas.height = Math.round(TIME_H * dpr);
    timeCanvas.style.height = `${TIME_H}px`;
    draw();
  }

  const near = (m: Mark): boolean =>
    scrub === null || Math.abs(m.tick - scrub) <= SCRUB_WINDOW * TICK_HZ;

  function drawMap(): void {
    const ctx = mapCanvas.getContext('2d');
    if (!ctx) return;
    const dpr = mapCanvas.width / cssW;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = map.colors.floor;
    ctx.fillRect(0, 0, cssW, b.h * scale);
    ctx.fillStyle = map.colors.pillar;
    ctx.strokeStyle = map.colors.pillarEdge;
    ctx.lineWidth = 1.5;
    for (const pl of map.pillars) {
      ctx.beginPath();
      ctx.arc(mx(pl.x), my(pl.y), pl.r * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (isOn('path')) {
      const p = log.path;
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = COLOR.path;
      ctx.beginPath();
      for (let i = 0; i < p.length; i += 3) {
        if (i === 0) ctx.moveTo(mx(p[1]), my(p[2]));
        else ctx.lineTo(mx(p[i + 1]), my(p[i + 2]));
      }
      ctx.stroke();
      if (scrub !== null) {
        // The last couple of seconds before the scrub time, brighter.
        ctx.strokeStyle = COLOR.pathNow;
        ctx.lineWidth = 2;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < p.length; i += 3) {
          if (p[i] < scrub - 2 * TICK_HZ || p[i] > scrub) continue;
          if (!started) ctx.moveTo(mx(p[i + 1]), my(p[i + 2]));
          else ctx.lineTo(mx(p[i + 1]), my(p[i + 2]));
          started = true;
        }
        ctx.stroke();
      }
    }

    for (const kind of DRAW_ORDER) {
      if (!isOn(kind)) continue;
      for (const m of log.marks) {
        if (m.kind !== kind) continue;
        ctx.globalAlpha = near(m) ? 1 : 0.18;
        shape(ctx, kind, mx(m.x), my(m.y));
      }
    }
    ctx.globalAlpha = 1;

    if (scrub !== null) {
      const pos = positionAt(log, scrub);
      if (pos) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx(pos.x), my(pos.y), Math.max(5, 16 * scale), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawTimeline(): void {
    const ctx = timeCanvas.getContext('2d');
    if (!ctx) return;
    const dpr = timeCanvas.width / cssW;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, TIME_H);

    // Lane guides and the part of the minute you didn't reach.
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    for (const y of LANE_Y) {
      ctx.beginPath();
      ctx.moveTo(TIME_PAD, y);
      ctx.lineTo(cssW - TIME_PAD, y);
      ctx.stroke();
    }
    const end = Math.min(runTicks, spec.timeSurvived * TICK_HZ);
    if (end < runTicks) {
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(tx(end), 0, cssW - TIME_PAD - tx(end), LANE_Y[2] + 8);
      ctx.fillStyle = '#6b7a8c';
      ctx.font = '11px system-ui,sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('caught', tx(end) + 6, LANE_Y[1] + 4);
    }

    // Axis: every 10 s.
    ctx.fillStyle = '#6b7a8c';
    ctx.font = '11px system-ui,sans-serif';
    ctx.textAlign = 'center';
    for (let s = 0; s <= RUN.duration; s += 10) {
      ctx.fillText(`${s}s`, Math.min(cssW - 14, Math.max(10, tx(s * TICK_HZ))), TIME_H - 4);
    }

    LANES.forEach((kind, lane) => {
      if (!isOn(kind)) return;
      for (const m of log.marks) {
        if (m.kind === kind) shape(ctx, kind, tx(m.tick), LANE_Y[lane]);
      }
    });

    if (scrub !== null) {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx(scrub), 2);
      ctx.lineTo(tx(scrub), LANE_Y[2] + 8);
      ctx.stroke();
    }
  }

  function draw(): void {
    if (cssW <= 0) return;
    drawMap();
    drawTimeline();
  }

  function showTip(text: string, x: number, y: number): void {
    tip.textContent = text;
    tip.style.left = `${Math.min(cssW - 60, Math.max(60, x))}px`;
    tip.style.top = `${y}px`;
    tip.classList.remove('hidden');
  }

  function clearScrub(): void {
    scrub = null;
    tip.classList.add('hidden');
    draw();
  }

  // Hover a mark on the map: name and time, and scrub to it.
  mapCanvas.addEventListener('pointermove', (e) => {
    const r = mapCanvas.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    let best: Mark | null = null;
    let bestD = 10;
    for (const m of log.marks) {
      if (!isOn(m.kind)) continue;
      const d = Math.hypot(mx(m.x) - px, my(m.y) - py);
      if (d <= bestD) {
        bestD = d;
        best = m;
      }
    }
    if (best) {
      scrub = best.tick;
      showTip(describe(best), mx(best.x), my(best.y));
      draw();
    } else if (scrub !== null) {
      clearScrub();
    }
  });
  mapCanvas.addEventListener('pointerleave', clearScrub);

  // Hover the timeline: scrub, and name the closest mistake within half a second.
  timeCanvas.addEventListener('pointermove', (e) => {
    const r = timeCanvas.getBoundingClientRect();
    const t = ((e.clientX - r.left - TIME_PAD) / (cssW - 2 * TIME_PAD)) * runTicks;
    scrub = Math.max(0, Math.min(runTicks, t));
    let best: Mark | null = null;
    let bestD = 0.5 * TICK_HZ;
    for (const m of log.marks) {
      if (!LANES.includes(m.kind) || !isOn(m.kind)) continue;
      const d = Math.abs(m.tick - scrub);
      if (d <= bestD) {
        bestD = d;
        best = m;
      }
    }
    const pos = positionAt(log, scrub);
    const label = best ? describe(best) : fmtTime(scrub);
    showTip(label, pos ? mx(pos.x) : tx(scrub), pos ? my(pos.y) - 14 : 0);
    draw();
  });
  timeCanvas.addEventListener('pointerleave', clearScrub);

  // Size to the panel once it's laid out, and whenever it changes.
  const ro = new ResizeObserver(resize);
  ro.observe(mapWrap);
  return { root, dispose: () => ro.disconnect() };
}
