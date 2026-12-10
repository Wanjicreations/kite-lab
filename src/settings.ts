// Player preferences: pure data and validation (no DOM), so it can be unit-tested.
// Loading and saving live in ui/storage.ts.

import {
  ATTACK_SPEED,
  DEFAULT_KEYS,
  DIFFICULTIES,
  type DifficultyKey,
  type KeyBindings,
} from './config';
import { AIM_DPI, AIM_SENS } from './aim/config';
import { DEFAULT_MAP_ID, isMapId } from './maps';
import { DEFAULT_MODE, isModeKey, type ModeKey } from './modes';

export interface Settings {
  /** Training mode for the next run. */
  mode: ModeKey;
  /** Map id for the next run. */
  map: string;
  keys: KeyBindings;
  leftClickAttackMove: boolean;
  showRange: boolean;
  difficulty: DifficultyKey;
  /** Attacks per second (ATTACK_SPEED.min..max, in ATTACK_SPEED.step steps). */
  attackSpeed: number;
  /** Dashers and spitters join the enemy mix. */
  extraEnemies: boolean;
  /** Colours that stay distinct with colour blindness, plus a shape in every enemy. */
  colorblind: boolean;
  /** Master volume, 0..1. */
  volume: number;
  muted: boolean;
  /** Windows app: keep the cursor inside the window during a run. */
  lockCursor: boolean;
  /** Windows app: mouse sensitivity while the game is focused (MOUSE_SPEED.min..max in
   *  steps), or null to keep your Windows pointer speed. */
  mouseSpeed: number | null;
  /** Aim mode: degrees per mouse count, as a multiple of 0.022 (AIM_SENS.min..max). */
  aimSensitivity: number;
  /** Aim mode: mouse DPI, only used to show the sensitivity as cm per 360°. */
  aimDpi: number;
}

/** Mouse sensitivity slider. 50 is Windows' default pointer speed; each step of 5 is one
 *  of Windows' 20 speed levels. */
export const MOUSE_SPEED = { min: 0, max: 100, step: 5, default: 50 } as const;

/** Rounds to the nearest step and clamps to the slider. */
export function clampMouseSpeed(v: number): number {
  const { min, max, step } = MOUSE_SPEED;
  return Math.round(Math.min(max, Math.max(min, v)) / step) * step;
}

/** Clamps an aim sensitivity to the allowed range, to 3 decimal places. */
export function clampAimSensitivity(v: number): number {
  const c = Math.min(AIM_SENS.max, Math.max(AIM_SENS.min, v));
  return Math.round(c * 1000) / 1000;
}

/** Clamps a mouse DPI to the allowed range, as a whole number. */
export function clampAimDpi(v: number): number {
  return Math.round(Math.min(AIM_DPI.max, Math.max(AIM_DPI.min, v)));
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  mode: DEFAULT_MODE,
  map: DEFAULT_MAP_ID,
  keys: DEFAULT_KEYS,
  leftClickAttackMove: false,
  showRange: true,
  difficulty: 'normal',
  attackSpeed: ATTACK_SPEED.default,
  extraEnemies: true,
  colorblind: false,
  volume: 0.6,
  muted: false,
  lockCursor: true,
  mouseSpeed: null,
  aimSensitivity: AIM_SENS.default,
  aimDpi: AIM_DPI.default,
};

export type KeyAction = keyof KeyBindings;
export const KEY_ACTIONS: readonly KeyAction[] = ['attackMove', 'stop', 'toggleRange'];

/** Keys with a fixed meaning (restart, pause, debug) that can't be rebound. */
export const RESERVED_KEYS: ReadonlySet<string> = new Set(['r', 'escape', 'f3', ' ']);

/**
 * Normalises a `KeyboardEvent.key` for binding: single printable characters only,
 * lower-cased. Returns null for keys that can't be bound.
 */
export function bindableKey(key: string): string | null {
  if (key.length !== 1) return null;
  const k = key.toLowerCase();
  return RESERVED_KEYS.has(k) ? null : k;
}

/** How a bound key is shown in the UI. */
export const keyLabel = (key: string): string => key.toUpperCase();

/**
 * Binds `key` to `action`. If another action already uses that key, the two
 * swap, so every action always keeps a unique key.
 */
export function rebindKey(keys: KeyBindings, action: KeyAction, key: string): KeyBindings {
  const next = { ...keys };
  for (const other of KEY_ACTIONS) {
    if (other !== action && next[other] === key) next[other] = keys[action];
  }
  next[action] = key;
  return next;
}

/** Clamps an attack speed to the allowed range and rounds it to the slider step. */
export function clampAttackSpeed(v: number): number {
  const { min, max, step } = ATTACK_SPEED;
  const stepped = Math.round(Math.min(max, Math.max(min, v)) / step) * step;
  return Number(stepped.toFixed(2));
}

/** How an attack speed is shown, e.g. "0.90/s". */
export const attackSpeedLabel = (v: number): string => `${v.toFixed(2)}/s`;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** Builds valid settings from anything (e.g. parsed localStorage), falling back to defaults. */
export function sanitizeSettings(raw: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  const r = isObject(raw) ? raw : {};
  const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

  let keys: KeyBindings = { ...d.keys };
  if (isObject(r.keys)) {
    const stored = r.keys;
    for (const action of KEY_ACTIONS) {
      const v = stored[action];
      const k = typeof v === 'string' ? bindableKey(v) : null;
      if (k) keys = rebindKey(keys, action, k);
    }
  }

  const volume =
    typeof r.volume === 'number' && Number.isFinite(r.volume)
      ? Math.min(1, Math.max(0, r.volume))
      : d.volume;
  const difficulty =
    typeof r.difficulty === 'string' && Object.hasOwn(DIFFICULTIES, r.difficulty)
      ? (r.difficulty as DifficultyKey)
      : d.difficulty;
  const attackSpeed =
    typeof r.attackSpeed === 'number' && Number.isFinite(r.attackSpeed)
      ? clampAttackSpeed(r.attackSpeed)
      : d.attackSpeed;

  return {
    mode: isModeKey(r.mode) ? r.mode : d.mode,
    map: isMapId(r.map) ? r.map : d.map,
    keys,
    leftClickAttackMove: bool(r.leftClickAttackMove, d.leftClickAttackMove),
    showRange: bool(r.showRange, d.showRange),
    difficulty,
    attackSpeed,
    extraEnemies: bool(r.extraEnemies, d.extraEnemies),
    colorblind: bool(r.colorblind, d.colorblind),
    volume,
    muted: bool(r.muted, d.muted),
    lockCursor: bool(r.lockCursor, d.lockCursor),
    mouseSpeed:
      typeof r.mouseSpeed === 'number' && Number.isFinite(r.mouseSpeed)
        ? clampMouseSpeed(r.mouseSpeed)
        : null,
    aimSensitivity:
      typeof r.aimSensitivity === 'number' && Number.isFinite(r.aimSensitivity)
        ? clampAimSensitivity(r.aimSensitivity)
        : d.aimSensitivity,
    aimDpi:
      typeof r.aimDpi === 'number' && Number.isFinite(r.aimDpi) ? clampAimDpi(r.aimDpi) : d.aimDpi,
  };
}
