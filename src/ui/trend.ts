// A stat tile with a sparkline: this run's value, its change against the average
// of earlier runs, and the last runs as a line (earlier runs in a muted grey, this
// run marked in the accent). Hovering shows each run's value.

import { trendOf } from '../history';

export interface TrendSpec {
  label: string;
  values: readonly number[];
  /** Formats a value, e.g. 1450 -> "1,450" or 62 -> "62%". */
  format: (v: number) => string;
  /** Formats a difference, e.g. +12 -> "+12 pts". */
  formatDelta: (d: number) => string;
  /** Fixed top of the y-scale (e.g. 100 for percentages); otherwise 110% of the max. */
  yMax?: number;
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const W = 200;
const H = 46;
const PAD_X = 6;
const PAD_Y = 6;

function el<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

function div(cls: string, text = ''): HTMLDivElement {
  const d = document.createElement('div');
  d.className = cls;
  d.textContent = text;
  return d;
}

export function trendTile(spec: TrendSpec): HTMLElement {
  const { values } = spec;
  const tile = div('stat trend');
  const head = div('trend-head');
  head.append(div('trend-label', spec.label));
  tile.append(head);

  const t = trendOf(values);
  if (!t) return tile;
  head.append(div('trend-value', spec.format(t.current)));

  if (t.previousAverage === null) {
    tile.append(div('trend-note', 'Your trend line starts after the next run.'));
    return tile;
  }

  const delta = Math.round(t.current - t.previousAverage);
  const dir = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  const arrow = dir === 'up' ? '▲ ' : dir === 'down' ? '▼ ' : '';
  const deltaEl = div(
    `trend-delta ${dir}`,
    `${arrow}${spec.formatDelta(delta)} vs your average (${spec.format(Math.round(t.previousAverage))})`,
  );
  tile.append(deltaEl);

  // Geometry
  const n = values.length;
  const top = spec.yMax ?? Math.max(1, ...values) * 1.1;
  const x = (i: number): number => PAD_X + (i * (W - 2 * PAD_X)) / (n - 1);
  const y = (v: number): number => H - PAD_Y - (Math.min(v, top) / top) * (H - 2 * PAD_Y);

  const svg = el('svg', {
    viewBox: `0 0 ${W} ${H}`,
    class: 'spark',
    role: 'img',
    'aria-label': `${spec.label}, last ${n} runs, oldest first: ${values.map(spec.format).join(', ')}`,
  });
  svg.append(
    el('line', {
      x1: PAD_X,
      x2: W - PAD_X,
      y1: y(t.previousAverage),
      y2: y(t.previousAverage),
      class: 'spark-avg',
    }),
    el('polyline', {
      points: values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '),
      class: 'spark-line',
    }),
    el('circle', { cx: x(n - 1), cy: y(t.current), r: 4, class: 'spark-now' }),
  );
  const focus = el('circle', { cx: 0, cy: 0, r: 3.5, class: 'spark-focus hidden' });
  svg.append(focus);

  const wrap = div('spark-wrap');
  const tip = div('spark-tip hidden');
  wrap.append(svg, tip);
  tile.append(wrap);

  // Hover: snap to the nearest run.
  svg.addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const vx = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((vx - PAD_X) / (W - 2 * PAD_X)) * (n - 1))));
    focus.setAttribute('cx', String(x(i)));
    focus.setAttribute('cy', String(y(values[i])));
    focus.classList.remove('hidden');
    tip.textContent = `${i === n - 1 ? 'This run' : `Run ${i + 1} of ${n}`}: ${spec.format(values[i])}`;
    // Keep the label inside the tile near the ends.
    tip.style.left = `${Math.min(80, Math.max(20, (x(i) / W) * 100))}%`;
    tip.classList.remove('hidden');
  });
  svg.addEventListener('pointerleave', () => {
    focus.classList.add('hidden');
    tip.classList.add('hidden');
  });

  return tile;
}
