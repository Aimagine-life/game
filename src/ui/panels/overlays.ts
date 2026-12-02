// Служебные окна поверх всего: «Получено», тестовая реклама, «реклама не засчитана», тестовая покупка.
// Каждое перекрывает нажатия под собой (blockZones) и закрывается только своей кнопкой.
import { COLORS } from '../../config';
import { MOCK_AD_SEC, adState, dismissAdFail, finishMockAd } from '../../economy/ads';
import { PRODUCT_BY_ID, finishMockPurchase, priceOf, storeState } from '../../economy/store';
import { text } from '../../render/util';
import type { Game } from '../../state';
import { now } from '../../time';
import { blockZones, paragraph, rewardRow, sheet, uiBtn, type Frame } from '../kit';
import { noticeQueue, rewardQueue } from '../panels';

export function drawOverlays(f: Frame, _g: Game): void {
  if (noticeQueue.length) drawNotice(f);
  if (rewardQueue.length) drawReward(f);
  if (adState.phase === 'showing') drawMockAd(f);
  else if (adState.phase === 'failed') drawAdFail(f);
  if (storeState.pending) drawMockBuy(f);
}

/** Короткое сообщение с одной кнопкой. */
function drawNotice(f: Frame): void {
  blockZones();
  const item = noticeQueue[0];
  const s = sheet(f, item.title, 210, null);
  paragraph(f.ctx, item.text, s.px + 6, s.top + 6, s.inner - 12, 14.5, '#6b4a2b', 4);
  uiBtn(f, 'notice.ok', { x: s.px + 20, y: s.bottom - 52, w: s.inner - 40, h: 46 }, 'Понятно', 'go', () => {
    noticeQueue.shift();
  });
}

/** «Получено!»: что именно выдали. */
function drawReward(f: Frame): void {
  blockZones();
  const item = rewardQueue[0];
  const s = sheet(f, item.title, 210, null);
  const { ctx } = f;
  const cx = s.x + s.w / 2;
  text(ctx, 'Получено', cx, s.top + 18, 15, '#8a6a3b', { stroke: null, weight: 800, maxW: s.inner });
  rewardRow(ctx, item.reward, cx, s.top + 56, 24, s.inner - 10);
  uiBtn(f, 'reward.ok', { x: s.px + 20, y: s.bottom - 52, w: s.inner - 40, h: 46 }, 'Забрать', 'go', () => {
    rewardQueue.shift();
  });
}

/**
 * Тестовая реклама: экран-заглушка с отсчётом. Ведёт себя как настоящая: досмотрел — награда,
 * закрыл раньше — награды нет.
 */
function drawMockAd(f: Frame): void {
  blockZones();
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
function drawAdFail(f: Frame): void {
  blockZones();
  const closed = adState.reason === 'closed';
  const s = sheet(f, closed ? 'Реклама закрыта' : 'Реклама не загрузилась', 220, null);
  const msg = closed ? 'Ролик не досмотрен до конца, поэтому награда не засчитана. Можно попробовать ещё раз.' : 'Похоже, нет сети. Играть можно и так — просто награда за рекламу сейчас недоступна.';
  paragraph(f.ctx, msg, s.px + 6, s.top + 6, s.inner - 12, 14.5, '#6b4a2b', 4);
  uiBtn(f, 'adfail.ok', { x: s.px + 20, y: s.bottom - 52, w: s.inner - 40, h: 46 }, 'Понятно', 'go', dismissAdFail);
}

/** Тестовая покупка: вместо оплаты — подтверждение. Деньги не списываются. */
function drawMockBuy(f: Frame): void {
  blockZones();
  const p = PRODUCT_BY_ID[storeState.pending!];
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
