// Служебные окна поверх всего: «Получено», тестовая реклама, «реклама не засчитана», тестовая покупка.
// Каждое перекрывает нажатия под собой (blockZones) и закрывается только своей кнопкой.
// Появление и уход — через win() (src/ui/window.ts); отрисовка окна получает свои данные аргументом,
// а не читает очередь: уходящее окно доигрывает, когда в очереди уже следующее.
import { LOOK_NEW, WEAPONS, type WeaponId } from '../../arsenal';
import { sfx } from '../../audio';
import { COLORS } from '../../config';
import { GADGET_BY_ID } from '../../content/gadgets';
import { MOCK_AD_SEC, adState, dismissAdFail, finishMockAd } from '../../economy/ads';
import { PRODUCT_BY_ID, finishMockPurchase, priceOf, storeState, type Product } from '../../economy/store';
import type { Reward } from '../../economy/wallet';
import { blueprintIcon } from '../../render/blueprint';
import { drawGadgetIcon } from '../../render/gadgets';
import { drawWeaponIcon } from '../../render/icons';
import { drawSolid } from '../../render/solid';
import { amberIcon, coin, text } from '../../render/util';
import type { Game } from '../../state';
import { now } from '../../time';
import { fmt } from '../../util';
import { burst, flyToWallet, rays, sparkle, type Currency } from '../fx';
import { blockZones, paragraph, sheet, uiBtn, type Frame } from '../kit';
import { noticeQueue, rewardQueue, type NoticeItem, type RewardItem } from '../panels';
import { DIM, win, winAge, winBorn } from '../window';

export function drawOverlays(f: Frame, _g: Game): void {
  const notice = noticeQueue[0];
  if (notice) {
    blockZones();
    win(f, `notice:${notice.id}`, DIM, (ctx) => drawNotice({ ...f, ctx }, notice));
  }
  const reward = rewardQueue[0];
  if (reward) {
    blockZones();
    const key = `reward:${reward.id}`;
    win(f, key, DIM, (ctx) => drawReward({ ...f, ctx }, reward, key));
  }
  if (adState.phase === 'showing') {
    blockZones();
    // отрисовка рекламы сама завершает показ по таймеру, поэтому уход не доигрывается
    win(f, 'ad', 0, (ctx) => drawMockAd({ ...f, ctx }), { ghost: false, pop: false });
  } else if (adState.phase === 'failed') {
    blockZones();
    const closed = adState.reason === 'closed';
    win(f, 'adfail', DIM, (ctx) => drawAdFail({ ...f, ctx }, closed));
  }
  if (storeState.pending) {
    blockZones();
    const p = PRODUCT_BY_ID[storeState.pending];
    win(f, 'buy', DIM, (ctx) => drawMockBuy({ ...f, ctx }, p));
  }
}

/** Короткое сообщение с одной кнопкой. */
function drawNotice(f: Frame, item: NoticeItem): void {
  const s = sheet(f, item.title, 210, null);
  paragraph(f.ctx, item.text, s.px + 6, s.top + 6, s.inner - 12, 14.5, '#6b4a2b', 4);
  uiBtn(f, 'notice.ok', { x: s.px + 20, y: s.bottom - 52, w: s.inner - 40, h: 46 }, 'Понятно', 'go', () => {
    noticeQueue.shift();
  });
}

// ---------- «Получено» ----------
type PrizeKind = Currency | 'weapon' | 'gadget' | 'premium' | 'bp';

interface Prize {
  kind: PrizeKind;
  n: number;
  id: string;
  label: string;
}

/** Что в награде, главное — первым: янтарь, затем вещи, затем монеты. */
function prizesOf(r: Reward): Prize[] {
  const out: Prize[] = [];
  if (r.amber) out.push({ kind: 'amber', n: r.amber, id: '', label: 'янтарь' });
  if (r.weapon) out.push({ kind: 'weapon', n: 0, id: r.weapon, label: WEAPONS[r.weapon].name });
  for (const id of r.gadgets ?? []) out.push({ kind: 'gadget', n: 0, id, label: GADGET_BY_ID[id]?.name ?? id });
  if (r.premium) out.push({ kind: 'premium', n: 0, id: '', label: 'Бобёр-премиум' });
  for (const [id, n] of Object.entries(r.bp ?? {}) as [WeaponId, number][]) if (n > 0) out.push({ kind: 'bp', n, id, label: `чертежи: ${WEAPONS[id].short}` });
  if (r.coins) out.push({ kind: 'coins', n: r.coins, id: '', label: 'монеты' });
  return out;
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const backOut = (k: number): number => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);
const cubicOut = (k: number): number => 1 - Math.pow(1 - k, 3);

/**
 * Приз в точке: объёмный предмет под светом. size — поперечник, scale — масштаб появления («подскок»):
 * он не меняет размер запечённого рисунка. turn — размах поворота (главный приз вращается, остальные едва).
 */
function prizeIcon(f: Frame, p: Prize, x: number, y: number, size: number, scale: number, turn: number): void {
  const { ctx, dpr, t } = f;
  const o = { turn, scale, depth: Math.max(2.5, size * 0.09), shadow: false };
  if (p.kind === 'amber') drawSolid(ctx, dpr, 'amber', x, y, size * 1.1, size * 1.1, (c, w, h) => amberIcon(c, w / 2, h / 2, size / 2), t, o);
  else if (p.kind === 'coins') drawSolid(ctx, dpr, 'coin', x, y, size * 1.1, size * 1.1, (c, w, h) => coin(c, w / 2, h / 2, size * 0.46), t, o);
  else if (p.kind === 'bp') {
    const id = p.id as WeaponId;
    drawSolid(ctx, dpr, `bpsheet:${id}`, x, y, size * 1.5, size * 1.2, (c, w, h) => blueprintIcon(c, id, w / 2, h / 2, size * 0.8, dpr), t, o);
  } else if (p.kind === 'weapon') {
    const id = p.id as keyof typeof WEAPONS;
    drawSolid(ctx, dpr, `weapon:${id}:0`, x, y, size * 1.7, size * 1.1, (c, w, h) => drawWeaponIcon(c, id, LOOK_NEW, w / 2, h / 2, size * 1.5, dpr, 0), t, o);
  } else if (p.kind === 'gadget') {
    drawSolid(ctx, dpr, `gadget:${p.id}`, x, y, size * 1.2, size * 1.2, (c, w, h) => drawGadgetIcon(c, p.id, w / 2, h / 2, size, dpr, 0), t, o);
  } else {
    // премиум: золотая медаль со звездой
    drawSolid(ctx, dpr, 'premium', x, y, size * 1.1, size * 1.1, (c, w, h) => {
      coin(c, w / 2, h / 2, size * 0.46);
      sparkle(c, w / 2, h / 2, size * 0.3, 1);
    }, t, o);
  }
}

/** Откуда приз полетит в кошелёк после «Забрать» (заполняется при отрисовке окна). */
const flyFrom: Partial<Record<Currency, { x: number; y: number }>> = {};

/**
 * «Получено»: главный приз крупно, в лучах и искрах, число набегает; остальное — рядом пониже.
 * Янтарь — главная ценность игры, поэтому он всегда главный и показан богаче всего.
 */
function drawReward(f: Frame, item: RewardItem, key: string): void {
  const { ctx, t } = f;
  const list = prizesOf(item.reward);
  const hero = list[0];
  const rest = list.slice(1);
  const amber = hero.kind === 'amber';
  const HERO_H = amber ? 190 : 164;
  const REST_H = rest.length ? 84 : 0;
  const s = sheet(f, item.title, 54 + HERO_H + REST_H + 46 + 26, null);
  const cx = s.x + s.w / 2;
  const age = winAge(key);
  const hy = s.top + (amber ? 78 : 66);

  if (winBorn(key)) {
    burst(cx, hy, amber ? 52 : 30, amber);
    if (amber) sfx.gem();
  }

  // лучи и свечение за главным призом — в пределах окна
  const pop = backOut(clamp01((age - 0.1) / 0.36));
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(s.x + 3, s.y + 3, s.w - 6, s.h - 6, 19);
  ctx.clip();
  rays(ctx, cx, hy, (amber ? 150 : 118) * clamp01(age / 0.4), t, amber ? '255,176,46' : '255,214,110', amber ? 0.62 : 0.42);
  const glow = ctx.createRadialGradient(cx, hy, 4, cx, hy, amber ? 70 : 56);
  glow.addColorStop(0, amber ? 'rgba(255,236,170,0.95)' : 'rgba(255,246,210,0.85)');
  glow.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.restore();

  // главный приз: выскакивает и слегка покачивается
  const bob = Math.sin(t * 2.2) * 2.5;
  prizeIcon(f, hero, cx, hy + bob, hero.kind === 'amber' ? 92 : hero.kind === 'coins' ? 76 : 84, pop, 0.7);
  if (hero.kind === 'amber' || hero.kind === 'coins') flyFrom[hero.kind] = { x: cx, y: hy };
  if (amber) {
    // искры вокруг камня: вспыхивают по очереди
    const SPOTS = [
      [-58, -38, 9],
      [54, -46, 7],
      [70, 8, 8],
      [-66, 22, 6],
      [-22, -62, 6],
      [30, 50, 6],
      [-40, 54, 5],
    ];
    SPOTS.forEach(([dx, dy, r], i) => sparkle(ctx, cx + dx, hy + dy, r, clamp01(age / 0.5) * Math.max(0, Math.sin(t * 3.1 + i * 1.9))));
    sparkle(ctx, cx - 16, hy - 22 + bob, 7, 0.5 + 0.5 * Math.sin(t * 4.3), '#fffbe6');
  }

  // число набегает; у вещи вместо числа — название
  const ty = hy + (amber ? 78 : 66);
  if (hero.n > 0) {
    const n = Math.round(hero.n * cubicOut(clamp01((age - 0.2) / 0.7)));
    text(ctx, `+${fmt(n)}`, cx, ty, amber ? 40 : 32, amber ? '#ffb238' : '#ffd23f', { lw: 6.5, maxW: s.inner - 20 });
    text(ctx, hero.label, cx, ty + (amber ? 30 : 26), 14.5, '#8a6a3b', { stroke: null, weight: 800, maxW: s.inner - 20 });
  } else text(ctx, hero.label, cx, ty, 21, COLORS.outline, { stroke: null, maxW: s.inner - 16 });

  // остальные призы — ряд плиток, появляются по очереди
  if (rest.length) {
    const y = s.top + HERO_H + 6;
    const tw = Math.min(104, (s.inner - 8) / rest.length);
    const x0 = cx - (tw * (rest.length - 1)) / 2;
    rest.forEach((p, i) => {
      const k = backOut(clamp01((age - 0.34 - i * 0.1) / 0.3));
      const x = x0 + i * tw;
      ctx.beginPath();
      ctx.roundRect(x - tw / 2 + 4, y, tw - 8, 72, 12);
      ctx.fillStyle = '#f3e3bd';
      ctx.fill();
      prizeIcon(f, p, x, y + 26, 38, k, 0.3);
      if (p.kind === 'amber' || p.kind === 'coins') flyFrom[p.kind] = { x, y: y + 26 };
      const cap = p.n > 0 ? `+${fmt(Math.round(p.n * cubicOut(clamp01((age - 0.4 - i * 0.1) / 0.6))))}` : p.label;
      text(ctx, cap, x, y + 58, p.n > 0 ? 15 : 11.5, COLORS.outline, { stroke: null, maxW: tw - 14 });
    });
  }

  uiBtn(f, 'reward.ok', { x: s.px + 20, y: s.bottom - 50, w: s.inner - 40, h: 46 }, 'Забрать', 'go', () => {
    rewardQueue.shift();
    // монеты и янтарь летят в кошелёк; число на плашке растёт по мере прилёта
    for (const kind of ['amber', 'coins'] as const) {
      const from = flyFrom[kind] ?? { x: cx, y: hy };
      flyToWallet(kind, from.x, from.y, item.reward[kind] ?? 0, f.W);
      delete flyFrom[kind];
    }
  });
}

/**
 * Тестовая реклама: экран-заглушка с отсчётом. Ведёт себя как настоящая: досмотрел — награда,
 * закрыл раньше — награды нет.
 */
function drawMockAd(f: Frame): void {
  const { ctx, W, H } = f;
  ctx.setTransform(f.dpr, 0, 0, f.dpr, 0, 0);
  ctx.fillStyle = '#14110d';
  ctx.fillRect(0, 0, W, H);
  const left = adState.instant ? 0 : MOCK_AD_SEC - (now() - adState.t0) / 1000;
  if (left <= 0) {
    finishMockAd(true);
    return;
  }
  const cx = W / 2;
  const cy = H / 2;
  text(ctx, 'Тестовая реклама', cx, cy - 120, 24, '#ffffff', { stroke: null, maxW: W - 40 });
  paragraph(ctx, 'Здесь будет ролик рекламной сети. Досмотри до конца — и получишь награду.', cx, cy - 92, Math.min(320, W - 48), 14, '#b9b2a4', 3, 700, 'center');
  // круг с отсчётом
  ctx.beginPath();
  ctx.arc(cx, cy + 20, 46, 0, Math.PI * 2);
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#3a342c';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy + 20, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - left / MOCK_AD_SEC));
  ctx.strokeStyle = '#7a6ae0';
  ctx.lineCap = 'round';
  ctx.stroke();
  text(ctx, String(Math.ceil(left)), cx, cy + 22, 38, '#ffffff', { stroke: null, maxW: 70 });
  uiBtn(f, 'ad.close', { x: cx - 110, y: cy + 110, w: 220, h: 44 }, 'Закрыть без награды', 'poor', () => finishMockAd(false));
}

/** Реклама не загрузилась или закрыта раньше времени: игра идёт дальше, награды нет. */
function drawAdFail(f: Frame, closed: boolean): void {
  const s = sheet(f, closed ? 'Реклама закрыта' : 'Реклама не загрузилась', 220, null);
  const msg = closed ? 'Ролик не досмотрен до конца, поэтому награда не засчитана. Можно попробовать ещё раз.' : 'Похоже, нет сети. Играть можно и так — просто награда за рекламу сейчас недоступна.';
  paragraph(f.ctx, msg, s.px + 6, s.top + 6, s.inner - 12, 14.5, '#6b4a2b', 4);
  uiBtn(f, 'adfail.ok', { x: s.px + 20, y: s.bottom - 52, w: s.inner - 40, h: 46 }, 'Понятно', 'go', dismissAdFail);
}

/** Тестовая покупка: вместо оплаты — подтверждение. Деньги не списываются. */
function drawMockBuy(f: Frame, p: Product): void {
  const s = sheet(f, 'Тестовая покупка', 300, null);
  const { ctx } = f;
  text(ctx, p.name, s.px + 6, s.top + 14, 18, COLORS.outline, { align: 'left', stroke: null, maxW: s.inner - 12 });
  let y = s.top + 34;
  y += paragraph(ctx, p.desc, s.px + 6, y, s.inner - 12, 13.5, '#6b4a2b', 3);
  paragraph(ctx, 'Магазин приложений ещё не подключён: это проверка покупки, деньги не списываются.', s.px + 6, y + 8, s.inner - 12, 12.5, '#a05a3a', 3);
  const half = (s.inner - 40 - 8) / 2;
  uiBtn(f, 'buy.cancel', { x: s.px + 20, y: s.bottom - 54, w: half, h: 48 }, 'Отмена', 'poor', () => finishMockPurchase(false));
  uiBtn(f, 'buy.ok', { x: s.px + 20 + half + 8, y: s.bottom - 54, w: half, h: 48 }, 'Купить', 'go', () => finishMockPurchase(true), { note: priceOf(p) });
}
