import { cmPer360 } from '../aim/config';
import type { DifficultyKey } from '../config';
import { MAP_CHOICES } from '../maps';
import { MODES, MODE_LIST, type ModeKey } from '../modes';
import {
  attackSpeedLabel,
  keyLabel,
  mouseSlider,
  type KeyAction,
  type Settings,
} from '../settings';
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
  private readonly keys = byId('menuKeys');
  private readonly mapRow = byId('optMapRow');

  constructor(onStart: () => void, onSettings: () => void, onChoice: (c: MenuChoice) => void) {
    fillSelect(
      this.mode,
      MODE_LIST.map((k) => ({ value: k, label: MODES[k].name })),
    );
    fillSelect(
      this.map,
      MAP_CHOICES.map((m) => ({ value: m.id, label: m.name })),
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
    const aim = s.mode === 'aim';
    setVisible(this.tip, MODES[s.mode].attacks);
    setVisible(this.keys, !aim);
    setVisible(this.mapRow, !aim);
    this.diff.value = s.difficulty;
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-key]')) {
      el.textContent = keyLabel(s.keys[el.dataset.key as KeyAction]);
    }
    const sound = s.muted ? 'muted' : `${Math.round(s.volume * 100)}%`;
    if (aim) {
      const sens = mouseSlider(s);
      const cm = cmPer360(sens, s.aimDpi).toFixed(1);
      this.summary.textContent = `Mouse sensitivity ${sens} (${cm} cm per 360° at ${s.aimDpi} DPI) · sound ${sound}`;
      return;
    }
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
