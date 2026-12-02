// Панель «Каждый день»: календарь входа (семь наград по кругу) и сундук янтаря за рекламу по таймеру.
// Вся логика в economy/daily.ts и economy/ads.ts; здесь только показ состояния и вызовы.
import { COLORS } from '../../config';
import { CALENDAR, CHEST_AMBER, claimDaily, dailyState } from '../../economy/daily';
import { adOffer, requestAd } from '../../economy/ads';
import { grant } from '../../economy/wallet';
import { text } from '../../render/util';
import type { Game } from '../../state';
import { fmtLeft, msToMidnight } from '../../time';
import { amberIcon, paragraph, rewardRow, sheet, uiBtn, type Frame, type Rect } from '../kit';
import { closePanel, showReward } from '../panels';

const GAP = 6;
const CELL_H = 62;

/** Галочка «уже получено». */
function tick(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#58c25a';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.45, cy + r * 0.02);
  ctx.lineTo(cx - r * 0.1, cy + r * 0.4);
  ctx.lineTo(cx + r * 0.5, cy - r * 0.36);
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

/** Одна ячейка календаря: номер дня и награда. */
function drawCell(f: Frame, r: Rect, i: number, done: boolean, today: boolean): void {
  const { ctx } = f;
  const big = i === CALENDAR.length - 1;
  ctx.save();
  if (today) {
    const k = 1 + Math.sin(f.t * 5) * 0.025;
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.scale(k, k);
    ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
  }
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 12);
  ctx.fillStyle = today ? '#ffe9a8' : big ? '#fbdca0' : '#f1e3c0';
  ctx.fill();
  ctx.lineWidth = today ? 4 : 2.5;
  ctx.strokeStyle = today ? '#f0a03a' : '#c9b58a';
  ctx.stroke();
  // у полученной ячейки подпись жмётся влево: справа галочка
  const cap = big ? 'День 7 — главный' : `День ${i + 1}`;
  text(ctx, cap, done ? r.x + 10 : r.x + r.w / 2, r.y + 14, 12, today ? COLORS.outline : '#8a6a3b', { align: done ? 'left' : 'center', stroke: null, weight: 800, maxW: done ? r.w - 38 : r.w - 10 });
  rewardRow(ctx, CALENDAR[i], r.x + r.w / 2, r.y + r.h - 22, big ? 17 : 15, r.w - 12);
  if (done) {
    // приглушаем ячейку плоской плёнкой поверх и ставим галочку
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 12);
    ctx.fillStyle = 'rgba(236,224,196,0.72)';
    ctx.fill();
    tick(ctx, r.x + r.w - 15, r.y + 15, 10);
  }
  ctx.restore();
}

/** Сундук: коричневый короб с железом; когда его можно открыть, из-под крышки выглядывает янтарь. */
function drawChest(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, open: boolean, t: number): void {
  const h = w * 0.78;
  const bob = open ? Math.sin(t * 4) * 1.5 : 0;
  const by = y + h * 0.42 + bob;
  const bh = h * 0.58;
  ctx.lineJoin = 'round';
  if (open) {
    amberIcon(ctx, x + w * 0.3, by - h * 0.12, w * 0.13);
    amberIcon(ctx, x + w * 0.56, by - h * 0.2, w * 0.16);
    amberIcon(ctx, x + w * 0.78, by - h * 0.1, w * 0.11);
  }
  // короб
  ctx.beginPath();
  ctx.roundRect(x, by, w, bh, 6);
  ctx.fillStyle = '#9a5f2e';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  // шов между досками
  ctx.beginPath();
  ctx.moveTo(x + 3, by + bh * 0.5);
  ctx.lineTo(x + w - 3, by + bh * 0.5);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#6d3f1c';
  ctx.stroke();
  // железные полосы
  ctx.fillStyle = '#7d8896';
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = COLORS.outline;
  for (const k of [0.14, 0.76]) {
    ctx.beginPath();
    ctx.rect(x + w * k, by, w * 0.1, bh);
    ctx.fill();
    ctx.stroke();
  }
  // крышка
  const ly = by - h * (open ? 0.34 : 0.3);
  ctx.beginPath();
  ctx.moveTo(x, ly + h * 0.3);
  ctx.quadraticCurveTo(x + w / 2, ly - h * 0.1, x + w, ly + h * 0.3);
  ctx.lineTo(x + w, ly + h * 0.38);
  ctx.lineTo(x, ly + h * 0.38);
  ctx.closePath();
  ctx.fillStyle = '#b06d34';
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.outline;
  ctx.fill();
  ctx.stroke();
  // замок
  ctx.beginPath();
  ctx.roundRect(x + w * 0.42, by - 2, w * 0.16, bh * 0.4, 3);
  ctx.fillStyle = '#ffd24a';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.stroke();
}

export function drawDaily(f: Frame, g: Game): void {
  const { ctx } = f;
  const s = sheet(f, 'Каждый день', 430, closePanel);
  const st = dailyState(g.save);
  let y = s.top;

  // календарь: 4 + 3, седьмая ячейка вдвое шире
  const cw = (s.inner - GAP * 3) / 4;
  for (let i = 0; i < CALENDAR.length; i++) {
    const row = i < 4 ? 0 : 1;
    const col = i < 4 ? i : i - 4;
    const r: Rect = { x: s.px + col * (cw + GAP), y: y + row * (CELL_H + GAP), w: i === 6 ? cw * 2 + GAP : cw, h: CELL_H };
    drawCell(f, r, i, i < st.index, st.ready && i === st.index);
  }
  y += CELL_H * 2 + GAP + 12;

  // что можно сделать с наградой дня
  const cx = s.x + s.w / 2;
  if (st.blocked) {
    paragraph(ctx, 'Часы на устройстве убежали назад, и календарь подождёт, пока время их догонит. Награды никуда не денутся.', cx, y, s.inner - 8, 13.5, '#a05a3a', 3, 700, 'center');
    y += 62;
  } else if (st.ready) {
    const half = (s.inner - 8) / 2;
    const claim = (doubled: boolean): void => showReward('Награда дня', claimDaily(g.save, doubled));
    uiBtn(f, 'daily.claim', { x: s.px, y, w: half, h: 52 }, 'Забрать', 'go', () => claim(false));
    const offer = adOffer(g.save, 'daily');
    uiBtn(f, 'daily.double', { x: s.px + half + 8, y, w: half, h: 52 }, '×2', offer.ok ? 'ad' : 'off', () => requestAd(g.save, 'daily', () => claim(true)), g.save.premium ? { note: 'бесплатно' } : { ad: 'за рекламу' });
    y += 62;
  } else {
    text(ctx, `Следующая награда через ${fmtLeft(msToMidnight())}`, cx, y + 16, 15, '#6b4a2b', { stroke: null, weight: 800, maxW: s.inner });
    y += 40;
  }

  drawChestBlock(f, g, s.px, y, s.inner, Math.min(130, s.bottom - y));
}

/** Сундук янтаря по таймеру: рисунок, награда и кнопка (или таймер, или «кончились»). */
function drawChestBlock(f: Frame, g: Game, x: number, y: number, w: number, h: number): void {
  const { ctx } = f;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.fillStyle = '#f1e3c0';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#c9b58a';
  ctx.stroke();
  const offer = adOffer(g.save, 'chest');
  drawChest(ctx, x + 14, y + h / 2 - 30, 74, offer.ok, f.t);
  const rx = x + 104;
  const rw = w - 104 - 12;
  text(ctx, 'Сундук без хозяина', rx, y + 20, 15, '#8a6a3b', { align: 'left', stroke: null, weight: 800, maxW: rw });
  amberIcon(ctx, rx + 12, y + 46, 12);
  text(ctx, `+${CHEST_AMBER} янтаря`, rx + 30, y + 47, 19, '#ff9a2e', { align: 'left', lw: 4, maxW: rw - 30 });
  const by = y + h - 52;
  const r: Rect = { x: rx, y: by, w: rw, h: 42 };
  if (offer.ok) {
    const open = (): void => requestAd(g.save, 'chest', () => showReward('Сундук', grant(g.save, { amber: CHEST_AMBER }, 'ad:chest')));
    if (g.save.premium) uiBtn(f, 'daily.chest', r, 'Открыть бесплатно', 'ad', open);
    else uiBtn(f, 'daily.chest', r, 'Открыть за рекламу', 'ad', open);
  } else if (offer.reason === 'cooldown') {
    uiBtn(f, 'daily.chest', r, `Откроется через ${fmtLeft(offer.wait)}`, 'off', () => undefined);
  } else {
    paragraph(ctx, 'На сегодня сундуки кончились. Завтра завезут.', rx, by - 2, rw, 13, '#a05a3a', 3, 700, 'left');
  }
}
