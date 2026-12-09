import type { DifficultyKey } from '../config';
import { MAPS } from '../maps';
import { MODES, MODE_LIST, type ModeKey } from '../modes';
import { attackSpeedLabel, keyLabel, type KeyAction, type Settings } from '../settings';
import { byId, setVisible } from './dom';

export interface MenuChoice {
  mode?: ModeKey;
  map?: string;
  difficulty?: DifficultyKey;
}

function fillSelect(select: HTMLSelectElement, items: readonly { value: string; label: string }[]) {
  select.replaceChildren(
    ...items.map(({ value, label }) => {
      const o = document.createElement('option');
      o.value = value;
      o.textContent = label;
      return o;
    }),
  );
}

export class Menu {
  private readonly root = byId('menu');
  private readonly diff = byId('optDiff', HTMLSelectElement);
  private readonly mode = byId('optMode', HTMLSelectElement);
  private readonly map = byId('optMap', HTMLSelectElement);
  private readonly blurb = byId('modeBlurb');
  private readonly tip = byId('menuTip');
  private readonly summary = byId('optSummary');

  constructor(onStart: () => void, onSettings: () => void, onChoice: (c: MenuChoice) => void) {
    fillSelect(
      this.mode,
      MODE_LIST.map((k) => ({ value: k, label: MODES[k].name })),
    );
    fillSelect(
      this.map,
      MAPS.map((m) => ({ value: m.id, label: m.name })),
    );
    byId('startBtn', HTMLButtonElement).addEventListener('click', onStart);
    byId('settingsBtn', HTMLButtonElement).addEventListener('click', onSettings);
    this.mode.addEventListener('change', () => onChoice({ mode: this.mode.value as ModeKey }));
    this.map.addEventListener('change', () => onChoice({ map: this.map.value }));
    this.diff.addEventListener('change', () =>
      onChoice({ difficulty: this.diff.value as DifficultyKey }),
    );
  }

  /** Shows the current settings: mode, map, difficulty, key bindings and a summary line. */
  update(s: Settings): void {
    this.mode.value = s.mode;
    this.map.value = s.map;
    this.blurb.textContent = MODES[s.mode].blurb;
    setVisible(this.tip, MODES[s.mode].attacks);
    this.diff.value = s.difficulty;
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-key]')) {
      el.textContent = keyLabel(s.keys[el.dataset.key as KeyAction]);
    }
    const sound = s.muted ? 'muted' : `${Math.round(s.volume * 100)}%`;
    this.summary.textContent =
      `Attack speed ${attackSpeedLabel(s.attackSpeed)} · ` +
      (s.mode === 'survival' ? `dashers & spitters ${s.extraEnemies ? 'on' : 'off'} · ` : '') +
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
