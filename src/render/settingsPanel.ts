// Панель настроек: два бегунка громкости. Открывается шестерёнкой в левом верхнем углу, игра на паузе.
import { COLORS } from '../config';
import { settings, type VolumeKind } from '../settings';
import { text } from './util';
import type { Rect, UiRects } from './hud';

const ROWS: { kind: VolumeKind; label: string; color: string }[] = [
  { kind: 'sfx', label: 'Звуки', color: '#58ad5a' },
  { kind: 'music', label: 'Музыка', color: '#4aa3e0' },
];

/** Шестерёнка в круге (кнопка настроек). */
export function drawGear(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + Math.PI / 16;
    const r = i % 2 ? 8.5 : 12.5;
    for (const da of [-0.11, 0.11]) ctx.lineTo(cx + Math.cos(a + da) * r, cy + Math.sin(a + da) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(30,22,14,0.95)';
  ctx.fill();
}

/** Нарисовать панель и заполнить зоны нажатия (дорожки бегунков и «Готово»). */
export function drawSettings(ctx: CanvasRenderingContext2D, ui: UiRects, W: number, H: number, dpr: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = 'rgba(10,14,8,0.66)';
  ctx.fillRect(0, 0, W, H);
  const cw = Math.min(340, W - 28);
  const ch = 286;
  const x0 = W / 2 - cw / 2;
  const y0 = Math.max(70, H / 2 - ch / 2);
  ctx.beginPath();
  ctx.roundRect(x0, y0, cw, ch, 22);
  ctx.fillStyle = '#fff6e0';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  text(ctx, 'Настройки', W / 2, y0 + 32, 22, COLORS.outline, { stroke: null, maxW: cw - 40 });

  ROWS.forEach((row, i) => {
    const y = y0 + 66 + i * 78;
    const v = settings[row.kind];
    text(ctx, row.label, x0 + 24, y + 6, 16, COLORS.outline, { align: 'left', stroke: null, maxW: cw / 2 });
    text(ctx, v <= 0.005 ? 'выкл' : `${Math.round(v * 100)}%`, x0 + cw - 24, y + 6, 15, '#8a6a3b', { align: 'right', stroke: null, maxW: 70 });
    // дорожка и ручка; зона нажатия выше дорожки, чтобы попадать пальцем
    const tx = x0 + 34;
    const tw = cw - 68;
    const ty = y + 38;
    ctx.beginPath();
    ctx.roundRect(tx, ty - 6, tw, 12, 6);
    ctx.fillStyle = '#dccba6';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(tx, ty - 6, Math.max(12, tw * v), 12, 6);
    ctx.fillStyle = row.color;
    ctx.fill();
    const kx = tx + tw * v;
    const big = settings.drag === row.kind ? 16 : 13;
    ctx.beginPath();
    ctx.arc(kx, ty, big, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    const r: Rect = { x: tx - 20, y: ty - 26, w: tw + 40, h: 52 };
    ui.volume.push({ r, kind: row.kind, x: tx, w: tw });
  });

  const bw = cw - 60;
  const br: Rect = { x: W / 2 - bw / 2, y: y0 + ch - 64, w: bw, h: 48 };
  ctx.beginPath();
  ctx.roundRect(br.x, br.y + 4, br.w, br.h, 14);
  ctx.fillStyle = '#2f7a32';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(br.x, br.y, br.w, br.h, 14);
  ctx.fillStyle = '#58c25a';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  text(ctx, 'Готово', W / 2, br.y + br.h / 2 + 1, 18, '#ffffff', { lw: 4, maxW: bw - 20 });
  ui.settingsClose = br;
}
