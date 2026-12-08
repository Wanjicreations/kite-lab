import type { DifficultyKey } from '../config';
import { attackSpeedLabel, keyLabel, type KeyAction, type Settings } from '../settings';
import { byId, setVisible } from './dom';

export class Menu {
  private readonly root = byId('menu');
  private readonly diff = byId('optDiff', HTMLSelectElement);
  private readonly summary = byId('optSummary');

  constructor(
    onStart: () => void,
    onSettings: () => void,
    onDifficulty: (d: DifficultyKey) => void,
  ) {
    byId('startBtn', HTMLButtonElement).addEventListener('click', onStart);
    byId('settingsBtn', HTMLButtonElement).addEventListener('click', onSettings);
    this.diff.addEventListener('change', () => onDifficulty(this.diff.value as DifficultyKey));
  }

  /** Shows the current settings: difficulty, key bindings and a one-line summary. */
  update(s: Settings): void {
    this.diff.value = s.difficulty;
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-key]')) {
      el.textContent = keyLabel(s.keys[el.dataset.key as KeyAction]);
    }
    const sound = s.muted ? 'muted' : `${Math.round(s.volume * 100)}%`;
    this.summary.textContent =
      `Attack speed ${attackSpeedLabel(s.attackSpeed)} · ` +
      `dashers & spitters ${s.extraEnemies ? 'on' : 'off'} · ` +
      `range circle ${s.showRange ? 'on' : 'off'} · ` +
      `left-click attack-move ${s.leftClickAttackMove ? 'on' : 'off'} · sound ${sound}`;
  }

  show(): void {
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }
}
