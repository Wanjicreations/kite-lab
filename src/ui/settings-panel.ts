// Settings overlay: difficulty, attack speed, enemy mix, attack-move on left-click, range circle, key
// rebinding and sound. Every change applies and saves immediately.

import { cmPer360 } from '../aim/config';
import type { DifficultyKey } from '../config';
import { desktop } from '../desktop';
import {
  DEFAULT_SETTINGS,
  attackSpeedLabel,
  bindableKey,
  clampAimDpi,
  clampAttackSpeed,
  clampMouseSpeed,
  keyLabel,
  mouseSlider,
  rebindKey,
  type KeyAction,
  type Settings,
} from '../settings';
import { byId, setVisible } from './dom';

const HINT = 'Click a key, then press the new one. Esc cancels. R, Esc, Space and F3 are reserved.';

export class SettingsPanel {
  private readonly root = byId('settings');
  private readonly diff = byId('setDiff', HTMLSelectElement);
  private readonly atkSpd = byId('setAtkSpd', HTMLInputElement);
  private readonly atkSpdOut = byId('setAtkSpdOut', HTMLOutputElement);
  private readonly extra = byId('setExtra', HTMLInputElement);
  private readonly lcam = byId('setLcam', HTMLInputElement);
  private readonly range = byId('setRange', HTMLInputElement);
  private readonly colorblind = byId('setColorblind', HTMLInputElement);
  private readonly camera = byId('setCamera', HTMLInputElement);
  private readonly vol = byId('setVol', HTMLInputElement);
  private readonly volOut = byId('setVolOut', HTMLOutputElement);
  private readonly mute = byId('setMute', HTMLInputElement);
  /** In the Display section, which is shown only in the Windows app. */
  private readonly lockCursor = byId('setLockCursor', HTMLInputElement);
  private readonly mouse = byId('setMouse', HTMLInputElement);
  private readonly mouseOut = byId('setMouseOut', HTMLOutputElement);
  private readonly mouseHint = byId('setMouseHint');
  private readonly aimDpi = byId('setAimDpi', HTMLInputElement);
  private readonly hint = byId('bindHint');
  private readonly bindButtons: HTMLButtonElement[];
  /** Action waiting for a key press, if any. */
  private listening: KeyAction | null = null;
  private onClose: (() => void) | null = null;

  constructor(
    private readonly get: () => Settings,
    private readonly set: (s: Settings) => void,
  ) {
    this.bindButtons = Array.from(this.root.querySelectorAll<HTMLButtonElement>('[data-bind]'));

    const update = (patch: Partial<Settings>): void => {
      this.set({ ...this.get(), ...patch });
      this.refresh();
    };
    this.diff.addEventListener('change', () =>
      update({ difficulty: this.diff.value as DifficultyKey }),
    );
    this.atkSpd.addEventListener('input', () =>
      update({ attackSpeed: clampAttackSpeed(Number(this.atkSpd.value)) }),
    );
    this.extra.addEventListener('change', () => update({ extraEnemies: this.extra.checked }));
    this.lcam.addEventListener('change', () => update({ leftClickAttackMove: this.lcam.checked }));
    this.range.addEventListener('change', () => update({ showRange: this.range.checked }));
    this.colorblind.addEventListener('change', () =>
      update({ colorblind: this.colorblind.checked }),
    );
    this.camera.addEventListener('change', () =>
      update({ camera: this.camera.checked ? 'angled' : 'top' }),
    );
    this.vol.addEventListener('input', () => update({ volume: Number(this.vol.value) / 100 }));
    this.mute.addEventListener('change', () => update({ muted: this.mute.checked }));
    this.lockCursor.addEventListener('change', () =>
      update({ lockCursor: this.lockCursor.checked }),
    );
    this.mouse.addEventListener('input', () =>
      update({ mouseSpeed: clampMouseSpeed(Number(this.mouse.value)) }),
    );

    // DPI: save while typing only when the value is usable; tidy it on blur.
    this.aimDpi.addEventListener('input', () => {
      const v = Number(this.aimDpi.value);
      if (this.aimDpi.value !== '' && Number.isFinite(v) && v >= 100) {
        this.set({ ...this.get(), aimDpi: clampAimDpi(v) });
        this.refreshMouseHint();
      }
    });
    this.aimDpi.addEventListener('change', () => this.refresh());

    for (const b of this.bindButtons) {
      b.addEventListener('click', () => this.listen(b.dataset.bind as KeyAction));
    }
    byId('settingsDone', HTMLButtonElement).addEventListener('click', () => this.close());
    byId('settingsReset', HTMLButtonElement).addEventListener('click', () => {
      this.listening = null;
      this.set({ ...DEFAULT_SETTINGS, keys: { ...DEFAULT_SETTINGS.keys } });
      this.refresh();
    });

    // Capture phase on window: runs before the game's key handler and can stop it.
    window.addEventListener('keydown', (e) => this.keyDown(e), { capture: true });
  }

  get visible(): boolean {
    return !this.root.classList.contains('hidden');
  }

  /** Opens the panel; `onClose` runs when it is closed (Done or Esc). */
  open(onClose: () => void): void {
    this.onClose = onClose;
    this.listening = null;
    this.refresh();
    setVisible(this.root, true);
  }

  close(): void {
    if (!this.visible) return;
    this.listening = null;
    setVisible(this.root, false);
    const cb = this.onClose;
    this.onClose = null;
    cb?.();
  }

  private listen(action: KeyAction): void {
    this.listening = this.listening === action ? null : action;
    this.refresh();
  }

  private keyDown(e: KeyboardEvent): void {
    if (!this.visible) return;
    if (this.listening) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.key === 'Escape') {
        this.listening = null;
        this.refresh();
        return;
      }
      const key = bindableKey(e.key);
      if (!key) {
        this.refresh(`“${e.key === ' ' ? 'Space' : e.key}” can't be bound. Try another key.`);
        return;
      }
      const s = this.get();
      this.set({ ...s, keys: rebindKey(s.keys, this.listening, key) });
      this.listening = null;
      this.refresh();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopImmediatePropagation();
      this.close();
    }
  }

  private refreshMouseHint(): void {
    const s = this.get();
    const cm = cmPer360(mouseSlider(s), s.aimDpi).toFixed(1);
    const cursor = desktop
      ? 'Sets your cursor speed while the game is in front (your usual speed comes back ' +
        'when you switch away or quit) and how fast you turn in Aim mode'
      : 'In the browser the game can’t change your cursor speed, so this sets how fast you ' +
        'turn in Aim mode';
    this.mouseHint.textContent =
      `0–100 in steps of 5; 50 is the default. ${cursor}: ${cm} cm of mouse travel per ` +
      `full turn at ${s.aimDpi} DPI.`;
  }

  private refresh(warning?: string): void {
    const s = this.get();
    this.diff.value = s.difficulty;
    this.atkSpd.value = String(s.attackSpeed);
    this.atkSpdOut.value = attackSpeedLabel(s.attackSpeed);
    this.extra.checked = s.extraEnemies;
    this.lcam.checked = s.leftClickAttackMove;
    this.range.checked = s.showRange;
    this.colorblind.checked = s.colorblind;
    this.camera.checked = s.camera === 'angled';
    const pct = Math.round(s.volume * 100);
    this.vol.value = String(pct);
    this.volOut.value = `${pct}%`;
    this.mute.checked = s.muted;
    this.lockCursor.checked = s.lockCursor;
    const speed = mouseSlider(s);
    this.mouse.value = String(speed);
    this.mouseOut.value = String(speed);
    if (document.activeElement !== this.aimDpi) this.aimDpi.value = String(s.aimDpi);
    this.refreshMouseHint();
    for (const b of this.bindButtons) {
      const action = b.dataset.bind as KeyAction;
      const on = this.listening === action;
      b.classList.toggle('listening', on);
      b.textContent = on ? 'Press a key…' : keyLabel(s.keys[action]);
    }
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-key-label]')) {
      el.textContent = keyLabel(s.keys[el.dataset.keyLabel as KeyAction]);
    }
    this.hint.textContent = warning ?? HINT;
    this.hint.classList.toggle('warn', warning !== undefined);
  }
}
