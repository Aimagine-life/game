// Набор для панелей интерфейса: зоны нажатия и общие детали (окно, кнопки, значки валют, строка награды).
// Правило (docs/architecture.md): панель рисует себя и тут же регистрирует свои зоны через zone().
// Обработчик нажатия лежит рядом с рисунком — отдельного списка прямоугольников и разбора тапов панель не заводит.
import { blueprintSheet } from '../render/blueprint';
import { COLORS, FONT } from '../config';
import { WEAPONS } from '../arsenal';
import { GADGET_BY_ID } from '../content/gadgets';
import type { Reward } from '../economy/wallet';
import { PRESS_SINK, amberIcon, coin, isPressed, panelBody, plate, solidBody, text, UI_LINE, UI_TEXT_LW } from '../render/util';
import { drawSolid } from '../render/solid';
import { bump, shown, walletTarget } from './fx';

export { amberIcon };
import { fmt } from '../util';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Кадр интерфейса: куда рисовать и сколько места. t — время в секундах для анимаций. */
export interface Frame {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  dpr: number;
  t: number;
}

// ---------- зоны нажатия ----------
interface Zone {
  id: string;
  r: Rect;
  fn: () => void;
}

let zones: Zone[] = [];
/** идёт отрисовка уходящего окна (src/ui/window.ts): оно только рисуется, зон не ставит и чужих не снимает */
let muted = false;

export function muteZones(on: boolean): void {
  muted = on;
}

/** Начало кадра интерфейса: зоны прошлого кадра больше не действуют. */
export function resetZones(): void {
  zones = [];
}

/** Открылось окно поверх всего: то, что под ним, нажать нельзя. */
export function blockZones(): void {
  if (muted) return;
  zones = [];
}

/** Зарегистрировать зону нажатия. id нужен тестам и журналу; у зон одного кадра id разные. */
export function zone(id: string, r: Rect, fn: () => void): void {
  if (muted) return;
  zones.push({ id, r, fn });
}

/** Тап по экрану: срабатывает верхняя (нарисованная последней) зона под точкой. true — тап обработан. */
export function tapZones(x: number, y: number): boolean {
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i];
    if (x >= z.r.x && x <= z.r.x + z.r.w && y >= z.r.y && y <= z.r.y + z.r.h) {
      z.fn();
      return true;
    }
  }
  return false;
}

/** Зоны текущего кадра (для тестов: найти кнопку по id и нажать). */
export function listZones(): { id: string; r: Rect }[] {
  return zones.map((z) => ({ id: z.id, r: z.r }));
}

// ---------- значки ----------
/** Значок «за рекламу»: экранчик с треугольником. */
export function adIcon(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x - r, y - r * 0.72, r * 2, r * 1.44, r * 0.3);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = Math.max(1.4, r * 0.18);
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - r * 0.3, y - r * 0.4);
  ctx.lineTo(x + r * 0.45, y);
  ctx.lineTo(x - r * 0.3, y + r * 0.4);
  ctx.closePath();
  ctx.fillStyle = '#ff5a4a';
  ctx.fill();
}

/** Красный значок «есть что забрать». */
export function redBadge(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, r = 9): void {
  const k = 1 + Math.sin(t * 7) * 0.12;
  ctx.beginPath();
  ctx.arc(x, y, r * k, 0, Math.PI * 2);
  ctx.fillStyle = '#ff5a4a';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  text(ctx, '!', x, y + 0.5, r * 1.4, '#ffffff', { stroke: null, maxW: r * 1.3 });
}

// ---------- текст ----------
/** Разбить текст на строки по ширине. */
export function wrapLines(ctx: CanvasRenderingContext2D, s: string, maxW: number, size: number, weight = 700): string[] {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const lines: string[] = [];
  let cur = '';
  for (const w of s.split(' ')) {
    const next = cur ? cur + ' ' + w : w;
    if (cur && ctx.measureText(next).width > maxW) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Абзац: строки по ширине, не длиннее maxLines; если не влезает — шрифт уменьшается. Возвращает занятую высоту. */
export function paragraph(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, size: number, color: string, maxLines = 3, weight = 700, align: CanvasTextAlign = 'left'): number {
  let fs = size;
  let lines = wrapLines(ctx, s, maxW, fs, weight);
  while (lines.length > maxLines && fs > 8) {
    fs -= 0.5;
    lines = wrapLines(ctx, s, maxW, fs, weight);
  }
  const step = fs + 3;
  lines.forEach((ln, i) => text(ctx, ln, x, y + fs / 2 + i * step, fs, color, { align, stroke: null, weight, maxW }));
  return lines.length * step;
}

// ---------- кнопки ----------
/**
 * Виды кнопок: go — главное действие; pick — второе действие; ad — награда за просмотр ролика (значок ролика
 * рисуется сам, слов «за рекламу» на кнопке нет); free — та же награда без ролика (у «Бобра-премиум»);
 * amber — за янтарь; poor — не хватает (нажать можно, действия нет); off — недоступно; on — уже выбрано.
 */
export type BtnStyle = 'go' | 'pick' | 'ad' | 'free' | 'amber' | 'poor' | 'off' | 'on';

const BTN: Record<BtnStyle, { fill: string; shade: string; ink: string; stroke: boolean }> = {
  go: { fill: '#58c25a', shade: '#2f7a32', ink: '#ffffff', stroke: true },
  pick: { fill: '#f0a03a', shade: '#a8661c', ink: '#ffffff', stroke: true },
  ad: { fill: '#7a6ae0', shade: '#4a3ea0', ink: '#ffffff', stroke: true },
  free: { fill: '#7a6ae0', shade: '#4a3ea0', ink: '#ffffff', stroke: true },
  amber: { fill: '#ff9a2e', shade: '#b0601a', ink: '#ffffff', stroke: true },
  poor: { fill: '#e0d2b2', shade: '#b9a885', ink: '#8a7a62', stroke: false },
  off: { fill: '#d3ccbb', shade: '#aaa290', ink: '#8a8272', stroke: false },
  on: { fill: '#cfe8b8', shade: '#9cc082', ink: '#3f7a32', stroke: false },
};

/** Что написать во второй строке кнопки: цена монетами, янтарём или пометка. */
export type BtnSub = { coins: number } | { amber: number } | { note: string } | null;

/**
 * Объёмная кнопка: подпись и, если есть, вторая строка. Под пальцем садится на тень (правило оформления).
 * Только рисует — зону нажатия ставит uiBtn().
 */
export function actBtn(ctx: CanvasRenderingContext2D, r: Rect, label: string, sub: BtnSub, style: BtnStyle, pulse = 1): void {
  const c = BTN[style];
  const down = style !== 'off' && style !== 'on' && isPressed(ctx, r.x, r.y, r.w, r.h + 4);
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  if (down) ctx.translate(0, PRESS_SINK);
  else ctx.scale(pulse, pulse);
  solidBody(ctx, r.w, r.h, 14, c.fill, c.shade, down, c.stroke);
  const o = c.stroke ? { lw: UI_TEXT_LW, maxW: r.w - 16 } : { stroke: null, maxW: r.w - 16 };
  // подпись; у кнопки «за ролик» слева от неё значок ролика
  const label1 = (y: number, size: number): void => {
    if (style !== 'ad') {
      text(ctx, label, 0, y, size, c.ink, o);
      return;
    }
    const iw = size * 1.7;
    text(ctx, label, iw / 2, y, size, c.ink, { ...o, maxW: r.w - 20 - iw });
    // text() оставляет в ctx.font шрифт, которым подпись реально нарисована
    const tw = ctx.measureText(label).width;
    adIcon(ctx, iw / 2 - tw / 2 - iw * 0.52, y - 1, size * 0.62);
  };
  if (!sub) label1(1, Math.min(21, r.h * 0.35));
  else {
    label1(-r.h * 0.18, Math.min(18, r.h * 0.3));
    const s = 'coins' in sub ? fmt(sub.coins) : 'amber' in sub ? fmt(sub.amber) : sub.note;
    const hasIcon = !('note' in sub);
    const fs = Math.min(16, r.h * 0.28);
    ctx.font = `900 ${fs}px ${FONT}`;
    const tw = Math.min(r.w - (hasIcon ? 44 : 16), ctx.measureText(s).width);
    const y = r.h * 0.24;
    if ('coins' in sub) coin(ctx, -tw / 2 - 6, y - 1, fs * 0.5);
    else if ('amber' in sub) amberIcon(ctx, -tw / 2 - 6, y - 1, fs * 0.55);
    text(ctx, s, hasIcon ? -tw / 2 + 8 : 0, y, fs, c.ink, { ...o, align: hasIcon ? 'left' : 'center', maxW: r.w - (hasIcon ? 44 : 16) });
  }
  ctx.restore();
}

/** Кнопка с зоной нажатия. Неактивные (off, on) не нажимаются. */
export function uiBtn(f: Frame, id: string, r: Rect, label: string, style: BtnStyle, fn: () => void, sub: BtnSub = null, pulse = 1): void {
  actBtn(f.ctx, r, label, sub, style, pulse);
  if (style !== 'off' && style !== 'on') zone(id, { x: r.x, y: r.y, w: r.w, h: r.h + 4 }, fn);
}

// ---------- окно ----------
export interface Sheet {
  /** левый край, верх, ширина и высота окна */
  x: number;
  y: number;
  w: number;
  h: number;
  /** область содержимого под заголовком */
  top: number;
  bottom: number;
  /** внутренние поля по горизонтали */
  px: number;
  inner: number;
}

/**
 * Окно панели: карточка, заголовок и крестик. Высота h — желаемая, на низком экране ужимается.
 * onClose — что сделать по крестику (и только по нему: тап мимо окна ничего не закрывает).
 * Затемнение экрана, появление и уход — дело win() из src/ui/window.ts: окно рисуется внутри него.
 */
export function sheet(f: Frame, title: string, h: number, onClose: (() => void) | null): Sheet {
  const { ctx, W, H } = f;
  ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
  const w = Math.min(384, W - 14);
  const hh = Math.min(H - 70, h);
  const x = W / 2 - w / 2;
  const y = Math.max(62, H / 2 - hh / 2);
  panelBody(ctx, x, y, w, hh, 22);
  text(ctx, title, x + 18, y + 28, 21, COLORS.outline, { align: 'left', stroke: null, maxW: w - (onClose ? 74 : 36) });
  if (onClose) {
    const r: Rect = { x: x + w - 50, y: y + 8, w: 40, h: 40 };
    ctx.beginPath();
    ctx.arc(r.x + 20, r.y + 20, 16, 0, Math.PI * 2);
    ctx.fillStyle = isPressed(ctx, r.x, r.y, r.w, r.h) ? '#c9b98f' : '#ecdcb8';
    ctx.fill();
    ctx.lineWidth = UI_LINE;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8a6a3b';
    ctx.beginPath();
    ctx.moveTo(r.x + 14, r.y + 14);
    ctx.lineTo(r.x + 26, r.y + 26);
    ctx.moveTo(r.x + 26, r.y + 14);
    ctx.lineTo(r.x + 14, r.y + 26);
    ctx.stroke();
    zone('close', r, onClose);
  }
  return { x, y, w, h: hh, top: y + 54, bottom: y + hh - 14, px: x + 14, inner: w - 28 };
}

/**
 * Плашка валюты: значок и число. Возвращает прямоугольник (если нужна зона нажатия).
 * Число — то, что уже «долетело» (src/ui/fx.ts), значок подпрыгивает на каждый прилёт.
 * Янтарь — главная ценность: камень крупнее плашки и золотая кайма.
 */
export function currencyPlate(ctx: CanvasRenderingContext2D, kind: 'coins' | 'amber', n: number, right: number, y: number, w = 96): Rect {
  const r: Rect = { x: right - w, y, w, h: 30 };
  const amber = kind === 'amber';
  plate(ctx, r.x, r.y, r.w, r.h, 15, amber ? 'rgba(52,30,10,0.92)' : 'rgba(30,22,14,0.88)');
  if (amber) {
    ctx.beginPath();
    ctx.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 14);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#ffb84a';
    ctx.stroke();
  }
  const k = bump(kind);
  // dpr — из текущего transform: плашки рисуются без дополнительного масштаба
  const dpr = ctx.getTransform().a;
  const t = performance.now() / 1000;
  if (amber) drawSolid(ctx, dpr, 'amber:plate', r.x + 14, r.y + 15, 32, 32, (c, w, h) => amberIcon(c, w / 2, h / 2, 13.5), t, { turn: 0.35, depth: 2.4, shadow: false, scale: k });
  else drawSolid(ctx, dpr, 'coin:plate', r.x + 15, r.y + 15, 24, 24, (c, w, h) => coin(c, w / 2, h / 2, 9.5), t, { turn: 0, depth: 1.8, shadow: false, shine: false, scale: k });
  if (!muted) walletTarget(kind, r.x + 15, r.y + 15);
  text(ctx, fmt(shown(kind, n)), r.x + (amber ? 33 : 30), r.y + 16, amber ? 17 : 16, amber ? '#ffd27a' : '#ffe14a', { align: 'left', lw: 3.5, maxW: w - (amber ? 42 : 38) });
  return r;
}

/** Полоса прогресса. */
export function progressBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, frac: number, color = '#58ad5a'): void {
  plate(ctx, x, y, w, h, h / 2, '#dccba6');
  const k = Math.max(0, Math.min(1, frac));
  if (k > 0) plate(ctx, x, y, Math.max(h, w * k), h, h / 2, color);
}

/**
 * Награда значками в одну строку по центру (cx): монеты, янтарь, названия вещей. Не шире maxW.
 * Возвращает высоту строки.
 */
export function rewardRow(ctx: CanvasRenderingContext2D, r: Reward, cx: number, y: number, size: number, maxW: number, ink: string = COLORS.outline): number {
  const parts: { icon: 'coin' | 'amber' | 'bp' | null; s: string }[] = [];
  if (r.coins) parts.push({ icon: 'coin', s: fmt(r.coins) });
  if (r.amber) parts.push({ icon: 'amber', s: fmt(r.amber) });
  if (r.weapon) parts.push({ icon: null, s: WEAPONS[r.weapon].short });
  for (const id of r.gadgets ?? []) parts.push({ icon: null, s: GADGET_BY_ID[id]?.name ?? id });
  if (r.premium) parts.push({ icon: null, s: 'Премиум' });
  // чертежи: в превью неизвестно, чьи выпадут, поэтому только число
  const bp = (r.bpAny ?? 0) + Object.values(r.bp ?? {}).reduce((a, n) => a + (n ?? 0), 0);
  if (bp > 0) parts.push({ icon: 'bp', s: fmt(bp) });
  if (!parts.length) return 0;
  let fs = size;
  const measure = (): number => {
    ctx.font = `900 ${fs}px ${FONT}`;
    return parts.reduce((a, p) => a + ctx.measureText(p.s).width + (p.icon ? fs * 1.3 : 0), 0) + (parts.length - 1) * fs * 0.8;
  };
  let total = measure();
  while (total > maxW && fs > 8) {
    fs -= 0.5;
    total = measure();
  }
  let x = cx - total / 2;
  for (const p of parts) {
    if (p.icon === 'coin') coin(ctx, x + fs * 0.5, y, fs * 0.5);
    else if (p.icon === 'amber') amberIcon(ctx, x + fs * 0.5, y, fs * 0.55);
    else if (p.icon === 'bp') blueprintSheet(ctx, x + fs * 0.5, y, fs * 0.8);
    if (p.icon) x += fs * 1.3;
    ctx.font = `900 ${fs}px ${FONT}`;
    const w = ctx.measureText(p.s).width;
    text(ctx, p.s, x, y + 1, fs, ink, { align: 'left', stroke: null, maxW: w + 2 });
    x += w + fs * 0.8;
  }
  return fs + 6;
}
