// Ряд кнопок на карте мира: панели («Каждый день», «Задания», «Событие», «Лавка») и режимы из реестра MODES.
// Кнопка — запись: значок, подпись, что открыть и когда показать красный значок.
import { MODES } from '../content/modes';
import { isPressed, solidOrb, text } from '../render/util';
import type { Game } from '../state';
import { redBadge, zone, type Frame } from './kit';
import { PANELS, openPanel, type PanelId } from './panels';

/** Действия карты, которые выполняет не интерфейс, а игра (их подставляет main.ts). */
export const mapActions: { startMode: (id: string) => void; showWorld: (index: number) => void } = { startMode: () => {}, showWorld: () => {} };

type Icon = (ctx: CanvasRenderingContext2D, x: number, y: number) => void;

interface MapButton {
  id: string;
  label: string;
  color: string;
  icon: Icon;
  panel?: PanelId;
  act?: () => void;
}

const stroke = (ctx: CanvasRenderingContext2D, w = 2.4): void => {
  ctx.lineWidth = w;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
};

const calendar: Icon = (ctx, x, y) => {
  ctx.beginPath();
  ctx.roundRect(x - 10, y - 8, 20, 18, 3);
  stroke(ctx);
  ctx.beginPath();
  ctx.moveTo(x - 10, y - 2);
  ctx.lineTo(x + 10, y - 2);
  ctx.moveTo(x - 5, y - 12);
  ctx.lineTo(x - 5, y - 6);
  ctx.moveTo(x + 5, y - 12);
  ctx.lineTo(x + 5, y - 6);
  stroke(ctx);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 5, y + 2, 4, 4);
};

const checklist: Icon = (ctx, x, y) => {
  for (const dy of [-7, 0, 7]) {
    ctx.beginPath();
    ctx.moveTo(x - 10, y + dy);
    ctx.lineTo(x - 7.5, y + dy + 2.5);
    ctx.lineTo(x - 3.5, y + dy - 2.5);
    ctx.moveTo(x + 1, y + dy);
    ctx.lineTo(x + 10, y + dy);
    stroke(ctx, 2.2);
  }
};

const flag: Icon = (ctx, x, y) => {
  ctx.beginPath();
  ctx.moveTo(x - 7, y + 11);
  ctx.lineTo(x - 7, y - 11);
  stroke(ctx);
  ctx.beginPath();
  ctx.moveTo(x - 7, y - 10);
  ctx.lineTo(x + 10, y - 5);
  ctx.lineTo(x - 7, y + 1);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
};

const bag: Icon = (ctx, x, y) => {
  ctx.beginPath();
  ctx.roundRect(x - 10, y - 4, 20, 15, 3);
  stroke(ctx);
  ctx.beginPath();
  ctx.arc(x, y - 4, 5.5, Math.PI, 0);
  stroke(ctx);
};

/** Лист — знак покоя. */
const leaf: Icon = (ctx, x, y) => {
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 9);
  ctx.quadraticCurveTo(x - 12, y - 10, x + 10, y - 10);
  ctx.quadraticCurveTo(x + 10, y + 12, x - 9, y + 9);
  ctx.closePath();
  stroke(ctx);
  ctx.beginPath();
  ctx.moveTo(x - 9, y + 9);
  ctx.lineTo(x + 4, y - 4);
  stroke(ctx, 2);
};

/** Дисковая пила — лесопилка. */
const saw: Icon = (ctx, x, y) => {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    ctx.lineTo(x + Math.cos(a) * 8.5, y + Math.sin(a) * 8.5);
    ctx.lineTo(x + Math.cos(a + 0.2) * 11.5, y + Math.sin(a + 0.2) * 11.5);
  }
  ctx.closePath();
  stroke(ctx, 2.2);
  ctx.beginPath();
  ctx.arc(x, y, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
};

const MODE_ICONS: Record<string, Icon> = { zen: leaf };

/** Кнопки ряда. Функция, а не константа: вызов MODES.map() на уровне модуля затащил бы режимы в рекламное демо. */
const buttons = (): MapButton[] => [
  { id: 'daily', label: 'Каждый день', color: '#4aa3e0', icon: calendar, panel: 'daily' },
  { id: 'quests', label: 'Задания', color: '#58ad5a', icon: checklist, panel: 'quests' },
  { id: 'event', label: 'Событие', color: '#b06be0', icon: flag, panel: 'event' },
  { id: 'store', label: 'Лавка', color: '#ff9a2e', icon: bag, panel: 'store' },
  { id: 'mill', label: 'Лесопилка', color: '#c0703a', icon: saw, panel: 'mill' },
  // режимы: значок по id режима, у нового режима без своего значка — лист
  ...MODES.map((m) => ({ id: m.id, label: m.name, color: m.color, icon: MODE_ICONS[m.id] ?? leaf, act: () => mapActions.startMode(m.id) })),
];

/** Высота ряда кнопок с подписями. */
export const MAPBAR_H = 68;

/** Нарисовать ряд кнопок; y — верх ряда. Зоны: map.daily, map.quests, map.event, map.store, map.mill, map.zen. */
export function drawMapBar(f: Frame, g: Game, y: number): void {
  const { ctx, W, t } = f;
  const BUTTONS = buttons().filter((b) => !(b.panel && PANELS[b.panel].closed?.()));
  const step = Math.min(74, (W - 16) / BUTTONS.length);
  const x0 = W / 2 - (step * (BUTTONS.length - 1)) / 2;
  const R = 22;
  BUTTONS.forEach((b, i) => {
    const cx = x0 + i * step;
    const cy = y + R + 2;
    const down = isPressed(ctx, cx - R, cy - R, R * 2, R * 2);
    solidOrb(ctx, cx, cy, R, b.color, down);
    b.icon(ctx, cx, cy + (down ? 3.5 : 0));
    text(ctx, b.label, cx, cy + R + 11, 10.5, '#ffffff', { lw: 3, weight: 800, maxW: step - 4 });
    if (b.panel && PANELS[b.panel].badge(g)) redBadge(ctx, cx + R - 5, cy - R + 5, t, 8);
    zone(`map.${b.id}`, { x: cx - step / 2, y, w: step, h: MAPBAR_H }, () => {
      if (b.panel) openPanel(b.panel);
      else b.act?.();
    });
  });
}
