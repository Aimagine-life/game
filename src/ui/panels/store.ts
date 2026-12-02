// Панель «Лавка»: набор молодого бобра (пока можно), бобёр-премиум и четыре кучки янтаря.
// Покупка идёт через purchase(): тестовое окно рисует overlays.ts, выдачу делает экономика.
import { COLORS, FONT } from '../../config';
import { PRODUCT_BY_ID, canBuy, priceOf, purchase, starterLeft, type Product } from '../../economy/store';
import { plate, text, UI_LINE } from '../../render/util';
import type { Game } from '../../state';
import { fmtLeft } from '../../time';
import { amberIcon, currencyPlate, paragraph, rewardRow, sheet, uiBtn, type Frame, type Rect } from '../kit';
import { closePanel, showReward } from '../panels';

const AMBER_IDS = ['amber_s', 'amber_m', 'amber_l', 'amber_xl'];
const H_STARTER = 128;
const H_PREMIUM = 90;
const H_AMBER = 114;
const GAP = 8;
const FOOT = 16;

/** Купить товар; если выдали — показать окно «Получено». */
function buy(g: Game, id: string): void {
  purchase(g.save, id, (got) => {
    if (got) showReward('Покупка', got);
  });
}

/** Карточка: светлая плашка с обводкой. */
function card(f: Frame, r: Rect, fill: string, stroke: string = COLORS.outline): void {
  const { ctx } = f;
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 16);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = UI_LINE;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

/** Ярлык-пилюля с текстом (выгода, «хит»). */
function tagPill(f: Frame, s: string, x: number, y: number, maxW: number, fill: string): void {
  const { ctx } = f;
  const fs = 11.5;
  ctx.font = `900 ${fs}px ${FONT}`;
  const w = Math.min(maxW, ctx.measureText(s).width * 1.05 + 16);
  plate(ctx, x, y, w, 19, 9.5, fill);
  text(ctx, s, x + w / 2, y + 10, fs, '#ffffff', { stroke: null, maxW: w - 8 });
}

/** Кучка янтаря: чем дороже товар, тем больше пирамида. */
function amberPile(f: Frame, tier: number, cx: number, cy: number): void {
  const rows = tier + 2;
  const r = [11, 9.5, 8.5, 7.5][tier];
  const step = r * 1.3;
  const top = cy - ((rows - 1) * step) / 2;
  for (let i = 0; i < rows; i++) {
    const n = i + 1;
    for (let j = 0; j < n; j++) amberIcon(f.ctx, cx + (j - (n - 1) / 2) * r * 1.55, top + i * step, r);
  }
}

/** Набор молодого бобра: главный оффер с таймером. */
function drawStarter(f: Frame, g: Game, p: Product, x: number, y: number, w: number): void {
  const { ctx } = f;
  const r: Rect = { x, y, w, h: H_STARTER };
  card(f, r, '#ffe9b0', '#c9811c');
  text(ctx, p.name, x + 14, y + 20, 17, COLORS.outline, { align: 'left', stroke: null, maxW: w - 28 });
  if (p.tag) tagPill(f, p.tag, x + 14, y + 36, w - 28, '#e0522c');
  text(ctx, `Осталось ${fmtLeft(starterLeft(g.save))}`, x + w - 14, y + 45, 12.5, '#a05a3a', { align: 'right', stroke: null, maxW: w - 190 });
  rewardRow(ctx, p.reward, x + w / 2, y + 68, 14, w - 24);
  uiBtn(f, 'store.buy.starter', { x: x + 14, y: y + H_STARTER - 40, w: w - 28, h: 32 }, `Взять за ${priceOf(p)}`, 'go', () => buy(g, p.id));
}

/** Бобёр-премиум: объяснение простыми словами и кнопка. */
function drawPremium(f: Frame, g: Game, p: Product, x: number, y: number, w: number): void {
  const { ctx } = f;
  card(f, { x, y, w, h: H_PREMIUM }, '#e9e4ff', '#5b4cc0');
  text(ctx, p.name, x + 14, y + 19, 17, COLORS.outline, { align: 'left', stroke: null, maxW: w - 28 });
  const bw = 104;
  paragraph(ctx, 'Награды «за рекламу» приходят сразу, без просмотра. Принудительной рекламы нет и не будет.', x + 14, y + 32, w - bw - 36, 12, '#4a3a7a', 3);
  const owned = !!g.save.bought[p.id];
  const b: Rect = { x: x + w - bw - 12, y: y + H_PREMIUM / 2 - 8, w: bw, h: 36 };
  if (owned) uiBtn(f, 'store.buy.premium', b, 'Уже твой', 'on', () => {});
  else uiBtn(f, 'store.buy.premium', b, priceOf(p), 'go', () => buy(g, p.id));
}

/** Товар-кучка янтаря: рисунок, количество, ярлык, кнопка. */
function drawAmber(f: Frame, g: Game, p: Product, tier: number, x: number, y: number, w: number): void {
  const { ctx } = f;
  card(f, { x, y, w, h: H_AMBER }, '#fff0cf');
  amberPile(f, tier, x + w / 2, y + 32);
  text(ctx, `${p.reward.amber!.toLocaleString('ru-RU')} янтаря`, x + w / 2, y + 69, 14, COLORS.outline, { stroke: null, maxW: w - 16 });
  if (p.tag) tagPill(f, p.tag, x + 6, y + 6, w / 2 - 6, '#58ad5a');
  uiBtn(f, 'store.buy.' + p.id, { x: x + 10, y: y + H_AMBER - 34, w: w - 20, h: 28 }, priceOf(p), 'amber', () => buy(g, p.id));
}

export function drawStore(f: Frame, g: Game): void {
  const starter = PRODUCT_BY_ID.starter;
  const showStarter = canBuy(g.save, starter);
  const need = 54 + 14 + (showStarter ? H_STARTER + GAP : 0) + H_PREMIUM + GAP + H_AMBER * 2 + GAP + GAP + FOOT;
  const s = sheet(f, 'Лавка', need, closePanel);
  const { ctx } = f;
  currencyPlate(ctx, 'amber', g.save.amber, s.x + s.w - 54, s.y + 10, 84);

  let y = s.top;
  if (showStarter) {
    drawStarter(f, g, starter, s.px, y, s.inner);
    y += H_STARTER + GAP;
  }
  drawPremium(f, g, PRODUCT_BY_ID.premium, s.px, y, s.inner);
  y += H_PREMIUM + GAP;
  const cw = (s.inner - GAP) / 2;
  AMBER_IDS.forEach((id, i) => {
    drawAmber(f, g, PRODUCT_BY_ID[id], i, s.px + (i % 2) * (cw + GAP), y + Math.floor(i / 2) * (H_AMBER + GAP), cw);
  });
  y += H_AMBER * 2 + GAP * 2;
  text(ctx, 'Всё, что влияет на игру, можно получить и без покупок.', s.x + s.w / 2, Math.min(y + 4, s.bottom - 4), 11.5, '#8a6a3b', { stroke: null, weight: 800, maxW: s.inner });
}
