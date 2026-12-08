import type { DifficultyKey } from '../config';
import type { StatsSummary } from '../sim';
import { byId, setVisible } from './dom';

export interface RunResult {
  survived: boolean;
  score: number;
  difficulty: DifficultyKey;
  summary: StatsSummary;
  /** Best score for this difficulty before this run. */
  previousBest: number;
}

function tile(value: string | number, label: string, hint?: string): string {
  return `<div class="stat"><b>${value}</b><span>${label}</span>${hint ? `<small>${hint}</small>` : ''}</div>`;
}

export class ResultsOverlay {
  private readonly root = byId('over');
  private readonly title = byId('overTitle');
  private readonly box = byId('statsBox');

  constructor(onAgain: () => void, onMenu: () => void) {
    byId('againBtn', HTMLButtonElement).addEventListener('click', onAgain);
    byId('menuBtn', HTMLButtonElement).addEventListener('click', onMenu);
  }

  show(r: RunResult): void {
    const s = r.summary;
    const isBest = r.score > r.previousBest;
    this.title.textContent = r.survived ? 'Survived! 🏹' : 'You got caught';
    this.box.innerHTML =
      `<div class="stat big"><b>${r.score}</b><span>${isBest ? 'NEW BEST' : `Best: ${r.previousBest}`} · ${r.difficulty}</span></div>` +
      tile(s.kills, 'Kills') +
      tile(`${s.timeSurvived.toFixed(1)}s`, 'Survived') +
      tile(`${s.accuracy}%`, 'Target-click accuracy', 'Right-clicks on enemies vs. near-misses') +
      tile(`${s.kiteEfficiency}%`, 'Kite efficiency', 'Time spent moving between autos') +
      tile(`${s.uptime}%`, 'Attack uptime', 'How close you got to max DPS') +
      tile(s.cancels, 'Cancelled autos', 'Moved during wind-up') +
      tile(s.damageTaken, 'Damage taken') +
      tile(s.apm, 'APM');
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }
}
