import type { DifficultyKey, KeyBindings } from '../config';
import { byId, setVisible } from './dom';

export interface RunOptions {
  leftClickAttackMove: boolean;
  showRange: boolean;
  difficulty: DifficultyKey;
}

export class Menu {
  private readonly root = byId('menu');
  private readonly lcam = byId('optLcam', HTMLInputElement);
  private readonly range = byId('optRange', HTMLInputElement);
  private readonly diff = byId('optDiff', HTMLSelectElement);

  constructor(onStart: () => void) {
    byId('startBtn', HTMLButtonElement).addEventListener('click', onStart);
  }

  read(): RunOptions {
    return {
      leftClickAttackMove: this.lcam.checked,
      showRange: this.range.checked,
      difficulty: this.diff.value as DifficultyKey,
    };
  }

  /** Shows the current key bindings in the controls list. */
  showKeys(keys: KeyBindings): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-key],[data-key-label]')) {
      const action = (el.dataset.key ?? el.dataset.keyLabel) as keyof KeyBindings;
      const key = keys[action];
      if (key) el.textContent = key.length === 1 ? key.toUpperCase() : key;
    }
  }

  show(): void {
    setVisible(this.root, true);
  }

  hide(): void {
    setVisible(this.root, false);
  }
}
