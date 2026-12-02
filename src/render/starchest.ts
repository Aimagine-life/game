// Шкала звёзд мира на карте: сколько звёзд набрано и сундуки на долях шкалы (src/economy/starchest.ts).
// Готовый сундук подпрыгивает в лучах с красным значком — тап забирает награду окном «Получено».
// Забранный стоит открытым и пустым, до остальных видно, сколько звёзд осталось.
import { COLORS } from '../config';
import type { WorldDef } from '../content/worlds';
import { chestNeed, chestsClaimed, chestReady, claimStarChest, worldStars } from '../economy/starchest';
import type { Save } from '../meta';
import { sfx } from '../audio';
import { rays } from '../ui/fx';
import { zone } from '../ui/kit';
import { showReward } from '../ui/panels';
import { drawSolid } from './solid';
import { text, UI_LINE } from './util';

/** Сундучок для шкалы: деревянный, с золотыми полосами; open — крышка откинута, внутри пусто. size — ширина. */
export function chestIcon(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, open: boolean): void {
  const w = size;
  const bh = size * 0.5;
  const lh = size * 0.32;
  const lw = Math.max(0.8, size * 0.035);
  ctx.lineWidth = lw;
  ctx.strokeStyle = COLORS.outline;
  ctx.lineJoin = 'round';
  const top = y - bh / 2 + size * 0.08;
  if (open) {
    // крышка откинута назад, видно тёмное нутро
    ctx.beginPath();
    ctx.roundRect(x - w / 2 + 1, top - lh * 0.9, w - 2, lh * 0.9, [lh * 0.5, lh * 0.5, 2, 2]);
    ctx.fillStyle = '#8a4f22';
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, top, w / 2 - 1, lh * 0.28, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3a2412';
    ctx.fill();
  }
  // корпус
  ctx.beginPath();
  ctx.roundRect(x - w / 2, top, w, bh, 3);
  ctx.fillStyle = open ? '#9a6a3e' : '#b06a2e';
  ctx.fill();
  ctx.stroke();
  // доски
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + 2, top + bh * 0.5);
  ctx.lineTo(x + w / 2 - 2, top + bh * 0.5);
  ctx.strokeStyle = 'rgba(60,30,10,0.45)';
  ctx.lineWidth = lw * 0.8;
  ctx.stroke();
  // золотые полосы
  ctx.fillStyle = open ? '#c9a24a' : '#f2c23a';
  for (const k of [-0.32, 0.32]) ctx.fillRect(x + k * w - size * 0.05, top, size * 0.1, bh);
  if (!open) {
    // крышка-полукруг и замок
    ctx.beginPath();
    ctx.moveTo(x - w / 2, top);
    ctx.lineTo(x - w / 2, top - lh * 0.45);
    ctx.quadraticCurveTo(x - w / 2, top - lh, x, top - lh);
    ctx.quadraticCurveTo(x + w / 2, top - lh, x + w / 2, top - lh * 0.45);
    ctx.lineTo(x + w / 2, top);
    ctx.closePath();
    ctx.fillStyle = '#c47a36';
    ctx.fill();
    ctx.lineWidth = lw;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.fillStyle = '#f2c23a';
    for (const k of [-0.32, 0.32]) ctx.fillRect(x + k * w - size * 0.05, top - lh * 0.8, size * 0.1, lh * 0.8);
    ctx.beginPath();
    ctx.roundRect(x - size * 0.09, top - size * 0.08, size * 0.18, size * 0.2, 2);
    ctx.fillStyle = '#ffe08a';
    ctx.fill();
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
  }
}

/**
 * Шкала звёзд мира в шапке карты на высоте y.
 * tap — можно ли нажимать (открыта панель — нельзя).
 */
export function drawStarTrack(ctx: CanvasRenderingContext2D, s: Save, w: WorldDef, W: number, y: number, t: number, dpr: number, tap: boolean): void {
  const max = w.levels.length * 3;
  const have = worldStars(s, w);
  const claimed = chestsClaimed(s, w);
  const ready = chestReady(s, w);
  const label = `★ ${have}/${max}`;
  text(ctx, label, 16, y, 15, '#ffe14a', { align: 'left', lw: 3.5, maxW: 74 });
  const bx = 92;
  const bw = W - bx - 30;
  const bh = 10;
  ctx.beginPath();
  ctx.roundRect(bx, y - bh / 2, bw, bh, bh / 2);
  ctx.fillStyle = 'rgba(20,14,8,0.6)';
  ctx.fill();
  const k = Math.min(1, have / max);
  if (k > 0) {
    ctx.beginPath();
    ctx.roundRect(bx, y - bh / 2, Math.max(bh, bw * k), bh, bh / 2);
    const gr = ctx.createLinearGradient(0, y - bh / 2, 0, y + bh / 2);
    gr.addColorStop(0, '#ffe46a');
    gr.addColorStop(1, '#e8a422');
    ctx.fillStyle = gr;
    ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(bx, y - bh / 2, bw, bh, bh / 2);
  ctx.lineWidth = UI_LINE;
  ctx.strokeStyle = 'rgba(255,240,200,0.5)';
  ctx.stroke();
  w.chests.forEach((_, i) => {
    const x = bx + (bw * chestNeed(w, i)) / max;
    const open = i < claimed;
    const now = i === claimed && ready;
    const size = now ? 30 : 24;
    const cy = y - 4 + (now ? -Math.abs(Math.sin(t * 5)) * 4 : 0);
    if (now) rays(ctx, x, cy, 30, t, '255,214,110', 0.7);
    drawSolid(ctx, dpr, `starchest:${open ? 1 : 0}:${size}`, x, cy, size * 1.3, size * 1.25, (c, ww, hh) => chestIcon(c, ww / 2, hh / 2 + size * 0.08, size, open), t, { turn: now ? 0.35 : 0, depth: 2.2, shine: now, shadow: false, phase: i });
    // под сундуком: сколько звёзд нужно, у забранного — галочка
    if (open) text(ctx, '✓', x, cy + size * 0.55, 12, '#7fe07a', { lw: 2.6, maxW: 26 });
    else if (!now) text(ctx, String(chestNeed(w, i)), x, cy + size * 0.55, 10.5, '#ffffff', { lw: 2.6, maxW: 26 });
    if (now) {
      // красный значок: можно забрать прямо сейчас
      const bxx = x + size * 0.5;
      const byy = cy - size * 0.45;
      ctx.beginPath();
      ctx.arc(bxx, byy, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#ff5a4a';
      ctx.fill();
      ctx.lineWidth = UI_LINE;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
      text(ctx, '!', bxx, byy + 1, 12, '#ffffff', { stroke: null, maxW: 10 });
      if (tap) {
        zone(`map.chest.${w.id}`, { x: x - 24, y: cy - 24, w: 48, h: 44 }, () => {
          const got = claimStarChest(s, w);
          if (got) showReward(`Сундук звёзд · ${w.name}`, got);
          else sfx.card();
        });
      }
    }
  });
}
