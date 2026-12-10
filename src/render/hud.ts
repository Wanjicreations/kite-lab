import { PLAYER, RUN } from '../config';
import type { MapDef } from '../maps/types';
import { MODES } from '../modes';
import type { SimState } from '../sim';
import type { Palette } from './palette';

export interface HudInfo {
  armed: boolean;
  leftClickAttackMove: boolean;
}

/** Caches the string for a number, so text is only rebuilt when the value changes. */
class NumberText {
  private value = NaN;
  private text = '';
  constructor(private readonly format: (v: number) => string) {}
  get(v: number): string {
    if (v !== this.value) {
      this.value = v;
      this.text = this.format(v);
    }
    return this.text;
  }
}

// Time is shown in tenths of a second: only 601 strings ever occur, so each is built
// once and reused for the rest of the session.
const timeStrings: string[] = [];
function timeText(tenths: number): string {
  let t = timeStrings[tenths];
  if (t === undefined) {
    t = `${(tenths / 10).toFixed(1)}s`;
    timeStrings[tenths] = t;
  }
  return t;
}
const scoreText = new NumberText((v) => `Score ${v}`);
const killsText = new NumberText((v) => `Kills ${v}`);
const dodgedText = new NumberText((v) => `Dodged ${v}`);
const goldText = new NumberText((v) => `Gold ${v}`);
// Last hits and misses packed into one number, so one cached string covers both.
const csText = new NumberText((v) => `CS ${Math.floor(v / 10000)} · missed ${v % 10000}`);
const marksText = new NumberText((v) => `Marks ${Math.floor(v / 10000)} · wrong ${v % 10000}`);
const hpText = new NumberText((v) => `${v} / ${PLAYER.maxHp}`);

const FONT_BIG = 'bold 20px system-ui,sans-serif';
const FONT_SMALL = 'bold 12px system-ui,sans-serif';
const FONT_ARMED = 'bold 14px system-ui,sans-serif';

/** The mode's counter next to the score (kiting: kills). */
function counterText(s: SimState): string {
  const st = s.stats;
  switch (s.mode) {
    case 'kite':
    case 'survival':
      return killsText.get(st.kills);
    case 'lasthit':
      return csText.get(st.kills * 10000 + st.missed);
    case 'dodge':
      return dodgedText.get(st.dodgeChances - st.dodgeFails);
    case 'target':
      return marksText.get(st.marks * 10000 + st.wrongTargets);
  }
}

/** Top bar: time left, score, the mode's counter, HP bar, attack-move indicator.
 *  Same layout as the prototype. */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  s: SimState,
  map: MapDef,
  info: HudInfo,
  pal: Palette,
): void {
  // Screen space, scaled like the classic 1600×900 view so sizes stay familiar.
  const cw = ctx.canvas.width;
  const ui = Math.min(cw / 1600, ctx.canvas.height / 900);
  ctx.setTransform(ui, 0, 0, ui, 0, 0);
  const ax = 20;
  const right = cw / ui - 20;
  const p = s.player;
  const left = Math.max(0, RUN.duration - s.time);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10,14,20,0.75)';
  ctx.fillRect(ax, 10, 520, 40);
  ctx.font = FONT_BIG;
  ctx.fillStyle = '#e6edf3';
  ctx.fillText(timeText(Math.round(left * 10)), ax + 12, 37);
  ctx.fillStyle = '#c89b3c';
  ctx.fillText(s.mode === 'lasthit' ? goldText.get(s.score) : scoreText.get(s.score), ax + 100, 37);
  ctx.fillStyle = '#e6edf3';
  ctx.fillText(counterText(s), ax + 250, 37);

  if (MODES[s.mode].hasHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(ax + 350, 22, 160, 16);
    const hpk = p.hp / PLAYER.maxHp;
    ctx.fillStyle = hpk > 0.5 ? pal.hpHigh : hpk > 0.25 ? pal.hpMid : pal.hpLow;
    ctx.fillRect(ax + 350, 22, 160 * hpk, 16);
    ctx.fillStyle = '#fff';
    ctx.font = FONT_SMALL;
    ctx.textAlign = 'center';
    ctx.fillText(hpText.get(Math.ceil(p.hp)), ax + 430, 34);
  }

  if (info.armed || info.leftClickAttackMove) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff8080';
    ctx.font = FONT_ARMED;
    ctx.fillText(
      info.leftClickAttackMove ? 'Left-click attack-move ON' : 'ATTACK-MOVE ARMED',
      right,
      37,
    );
  }

  if (map.area) {
    ctx.textAlign = 'left';
    ctx.font = FONT_SMALL;
    ctx.fillStyle = 'rgba(230,237,243,0.7)';
    ctx.fillText(`${map.name} · ${map.area}`, ax + 12, 66);
  }
}
