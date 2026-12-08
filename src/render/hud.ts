import { PLAYER, RUN } from '../config';
import type { MapDef } from '../maps/types';
import type { SimState } from '../sim';

export interface HudInfo {
  armed: boolean;
  leftClickAttackMove: boolean;
}

/** Top bar: time left, score, kills, HP bar, attack-move indicator. Same layout as the prototype. */
export function drawHud(
  ctx: CanvasRenderingContext2D,
  s: SimState,
  map: MapDef,
  info: HudInfo,
): void {
  const ax = map.bounds.x;
  const p = s.player;
  const left = Math.max(0, RUN.duration - s.time);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10,14,20,0.75)';
  ctx.fillRect(ax, 10, 520, 40);
  ctx.font = 'bold 20px system-ui,sans-serif';
  ctx.fillStyle = '#e6edf3';
  ctx.fillText(`${left.toFixed(1)}s`, ax + 12, 37);
  ctx.fillStyle = '#c89b3c';
  ctx.fillText(`Score ${s.score}`, ax + 100, 37);
  ctx.fillStyle = '#e6edf3';
  ctx.fillText(`Kills ${s.stats.kills}`, ax + 250, 37);

  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(ax + 350, 22, 160, 16);
  const hpk = p.hp / PLAYER.maxHp;
  ctx.fillStyle = hpk > 0.5 ? '#3fb950' : hpk > 0.25 ? '#d29922' : '#f85149';
  ctx.fillRect(ax + 350, 22, 160 * hpk, 16);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.ceil(p.hp)} / ${PLAYER.maxHp}`, ax + 430, 34);

  if (info.armed || info.leftClickAttackMove) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff8080';
    ctx.font = 'bold 14px system-ui,sans-serif';
    ctx.fillText(
      info.leftClickAttackMove ? 'Left-click attack-move ON' : 'ATTACK-MOVE ARMED',
      ax + map.bounds.w,
      37,
    );
  }
}
