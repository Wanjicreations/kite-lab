import type { DifficultyKey } from '../config';
import type { RunRecord } from '../history';
import type { MapDef } from '../maps/types';
import { MODES, type ModeKey } from '../modes';
import { modeTip, resultTiles } from '../report';
import type { RunLog } from '../review';
import type { StatsSummary } from '../sim';
import { byId, setVisible } from './dom';
import { attackSpeedLabel } from '../settings';
import { reviewPanel } from './review-map';
import { trendTile } from './trend';

export interface RunResult {
  mode: ModeKey;
  survived: boolean;
  score: number;
  difficulty: DifficultyKey;
  /** Attacks per second used for this run. */
  attackSpeed: number;
  /** Dashers and spitters were on. */
  extraEnemies: boolean;
  summary: StatsSummary;
  /** Best score for this mode and difficulty before this run. */
  previousBest: number;
  /** Recent runs on this mode and difficulty, oldest first, ending with this one. */
  history: readonly RunRecord[];
  /** Clicks, mistakes and path, for the click map. */
  log: RunLog;
  map: MapDef;
}

const fmtInt = (v: number): string => Math.round(v).toLocaleString('en-US');
const signed = (d: number, unit: string): string => `${d > 0 ? '+' : ''}${fmtInt(d)}${unit}`;

function tile(value: string | number, label: string, hint?: string): string {
  return `<div class="stat"><b>${value}</b><span>${label}</span>${hint ? `<small>${hint}</small>` : ''}</div>`;
}

export class ResultsOverlay {
  private readonly root = byId('over');
  private readonly title = byId('overTitle');
  private readonly box = byId('statsBox');
  private readonly coach = byId('coachTip');
  private readonly trends = byId('trendBox');
  private readonly review = byId('reviewBox');
  private disposeReview: (() => void) | null = null;

  constructor(onAgain: () => void, onMenu: () => void) {
    byId('againBtn', HTMLButtonElement).addEventListener('click', onAgain);
    byId('menuBtn', HTMLButtonElement).addEventListener('click', onMenu);
  }

  show(r: RunResult): void {
    const s = r.summary;
    const mode = MODES[r.mode];
    const isBest = r.score > r.previousBest;
    this.title.textContent = mode.hasHp
      ? r.survived
        ? 'Survived! 🏹'
        : 'You got caught'
      : `${mode.name}: time!`;
    const classic = r.mode === 'survival' && !r.extraEnemies ? ' · classic enemies' : '';
    const speed = mode.attacks ? ` · ${attackSpeedLabel(r.attackSpeed)} attacks` : '';
    this.box.innerHTML =
      `<div class="stat big"><b>${r.score}</b><span>${isBest ? 'NEW BEST' : `Best: ${r.previousBest}`} · ${mode.name} · ${r.difficulty} · ${r.map.name}${speed}${classic}</span></div>` +
      resultTiles(r.mode, s)
        .map((t) => tile(t.value, t.label, t.hint))
        .join('');
    this.showTrends(r);
    this.disposeReview?.();
    const panel = reviewPanel({ log: r.log, map: r.map, timeSurvived: s.timeSurvived });
    this.disposeReview = panel.dispose;
    this.review.replaceChildren(panel.root);
    const tip = modeTip(r.mode, s, r.survived, 1 / r.attackSpeed);
    const label = document.createElement('b');
    label.textContent = tip.area === 'none' ? 'Nice: ' : 'Coach: ';
    this.coach.replaceChildren(label, tip.text);
    setVisible(this.root, true);
  }

  private showTrends(r: RunResult): void {
    const runs = r.history;
    const heading = document.createElement('h2');
    const where = `${MODES[r.mode].name.toLowerCase()} on ${r.difficulty}`;
    heading.textContent =
      runs.length > 1 ? `Your last ${runs.length} runs: ${where}` : `Progress: ${where}`;
    const grid = document.createElement('div');
    grid.className = 'stats';
    grid.append(
      trendTile({
        label: 'Score',
        values: runs.map((x) => x.score),
        format: fmtInt,
        formatDelta: (d) => signed(d, ''),
      }),
      trendTile({
        label: MODES[r.mode].focusLabel,
        values: runs.map((x) => x.focus),
        format: (v) => `${fmtInt(v)}%`,
        formatDelta: (d) => signed(d, ' pts'),
        yMax: 100,
      }),
    );
    this.trends.replaceChildren(heading, grid);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }
}
