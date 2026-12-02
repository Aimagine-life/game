// Панель «Лесопилка»: сцена (сарай, пила, бревно на ленте, штабель досок растёт со складом), склад,
// выработка и кнопки «Забрать» и «Улучшить». Логика — в src/economy/sawmill.ts.
import { COLORS } from '../../config';
import { MILL, canUpgradeMill, collectMill, millCap, millFullIn, millRate, millStored, millUpCost, upgradeMill } from '../../economy/sawmill';
import { sfx } from '../../audio';
import { coin, ctaPulse, text, UI_LINE } from '../../render/util';
import type { Game } from '../../state';
import { fmtLeft } from '../../time';
import { fmt } from '../../util';
import { sparkle } from '../fx';
import { sheet, uiBtn, type Frame } from '../kit';
import { closePanel, showReward } from '../panels';

/** Дисковая пила: зубья по кругу, крутится. */
function blade(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  const n = 14;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    ctx.lineTo(Math.cos(a0) * r * 0.86, Math.sin(a0) * r * 0.86);
    ctx.lineTo(Math.cos(a0 + 0.12) * r, Math.sin(a0 + 0.12) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#d7dde4';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.25, 0, Math.PI * 2);
  ctx.fillStyle = '#8a929c';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Доска штабеля. */
function plank(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tone: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 2);
  ctx.fillStyle = ['#e2b071', '#d6a062', '#ebbe82'][tone % 3];
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = '#7a4a22';
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + w * 0.3, y + h / 2, 2.2, h * 0.25, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(122,74,34,0.5)';
  ctx.stroke();
}

/**
 * Сцена лесопилки в рамке (x, y, w, h). fill 0..1 — заполненность склада: штабель досок растёт.
 * С уровнем сарай обрастает: вторая пила (с 3-го), труба с дымом (с 5-го), золотая вывеска (с 7-го).
 */
function drawMillScene(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, lvl: number, fill: number, t: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#bfe3f2');
  sky.addColorStop(0.65, '#e8f4dc');
  sky.addColorStop(1, '#e8f4dc');
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);
  // земля
  const gy = y + h * 0.8;
  ctx.fillStyle = '#9cc46a';
  ctx.fillRect(x, gy, w, h - (gy - y));
  ctx.fillStyle = '#86b058';
  ctx.fillRect(x, gy, w, 3);
  // сарай
  const sx = x + w * 0.08;
  const sw = w * 0.5;
  const sh = h * 0.48;
  const sy = gy - sh;
  if (lvl >= 5) {
    // труба и дым
    ctx.fillStyle = '#7a5a48';
    ctx.fillRect(sx + sw * 0.72, sy - sh * 0.4, sw * 0.09, sh * 0.36);
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.5 + i / 3) % 1;
      ctx.beginPath();
      ctx.arc(sx + sw * 0.765 + k * 22, sy - sh * 0.44 - k * 16, 4 + k * 7, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(150,150,156,${(0.7 * (1 - k)).toFixed(3)})`;
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.moveTo(sx - 8, sy);
  ctx.lineTo(sx + sw / 2, sy - sh * 0.45);
  ctx.lineTo(sx + sw + 8, sy);
  ctx.closePath();
  ctx.fillStyle = '#a0442e';
  ctx.fill();
  ctx.lineWidth = UI_LINE;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(sx, sy, sw, sh);
  ctx.fillStyle = '#c98a4a';
  ctx.fill();
  ctx.stroke();
  // доски стены
  ctx.strokeStyle = 'rgba(90,50,20,0.35)';
  ctx.beginPath();
  for (let i = 1; i < 6; i++) {
    ctx.moveTo(sx + (sw * i) / 6, sy + 2);
    ctx.lineTo(sx + (sw * i) / 6, sy + sh - 2);
  }
  ctx.stroke();
  // ворота с темнотой и пилы в них
  const dx = sx + sw * 0.18;
  const dw = sw * 0.64;
  const dh = sh * 0.72;
  ctx.beginPath();
  ctx.rect(dx, gy - dh, dw, dh);
  ctx.fillStyle = '#3a2614';
  ctx.fill();
  ctx.lineWidth = UI_LINE;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  const br = Math.min(dh * 0.36, dw * 0.24);
  blade(ctx, dx + dw * (lvl >= 3 ? 0.3 : 0.5), gy - dh * 0.5, br, t * 9);
  if (lvl >= 3) blade(ctx, dx + dw * 0.72, gy - dh * 0.5, br, -t * 9);
  // вывеска
  const signW = sw * 0.86;
  ctx.beginPath();
  ctx.roundRect(sx + (sw - signW) / 2, sy - sh * 0.3, signW, 18, 4);
  ctx.fillStyle = lvl >= 7 ? '#f2c23a' : '#f3e2ba';
  ctx.fill();
  ctx.lineWidth = UI_LINE;
  ctx.stroke();
  text(ctx, '«Опилки и сыновья»', sx + sw / 2, sy - sh * 0.3 + 9.5, 10.5, '#5a3a1c', { stroke: null, weight: 800, maxW: signW - 8 });
  // бревно едет по ленте и уходит в стену сарая: рисуется только справа от стены, иначе оно оказывалось
  // поверх сарая, будто плывёт перед ним
  const lx = x + w * 0.62 - ((t * 22) % (w * 0.22));
  ctx.fillStyle = '#6b6f75';
  ctx.fillRect(sx + sw, gy - 6, w * 0.22, 4);
  ctx.save();
  ctx.beginPath();
  ctx.rect(sx + sw + 1, y, w, h);
  ctx.clip();
  ctx.beginPath();
  ctx.roundRect(lx, gy - 18, 44, 12, 6);
  ctx.fillStyle = '#9a6234';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(lx + 44, gy - 12, 3.5, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e8c08a';
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  // штабель досок справа: растёт со складом
  const px = x + w * 0.66;
  const pw = w * 0.28;
  const rows = Math.round(fill * 9);
  for (let i = 0; i < rows; i++) {
    const off = i % 2 ? 4 : 0;
    plank(ctx, px + off, gy - 8 - i * 8, pw - 4, 7, i);
  }
  if (fill >= 1) {
    // склад полон: монеты поверх штабеля и искры
    for (let i = 0; i < 3; i++) coin(ctx, px + pw * (0.25 + i * 0.25), gy - 8 - rows * 8 - 6, 6);
    [[0.1, -30], [0.8, -50], [0.5, -70]].forEach(([k, dy], i) => sparkle(ctx, px + pw * k, gy + dy - rows * 4, 6, Math.max(0, Math.sin(t * 3 + i * 2)), '#fff4c2'));
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 16);
  ctx.lineWidth = UI_LINE;
  ctx.strokeStyle = '#c9b58a';
  ctx.stroke();
}

export function drawSawmill(f: Frame, g: Game): void {
  const { ctx, t } = f;
  const sv = g.save;
  const s = sheet(f, 'Лесопилка', 450, closePanel);
  const stored = millStored(sv);
  const cap = millCap(sv);
  const rate = millRate(sv);
  const lvl = sv.mill.lvl;
  let y = s.top - 6;
  text(ctx, 'Пилит, пока ты спишь. Профсоюз бобров в курсе и против.', s.px + 2, y + 6, 12, '#8a6a3b', { align: 'left', stroke: null, weight: 700, maxW: s.inner - 4 });
  y += 18;
  const sceneH = Math.max(110, Math.min(170, s.bottom - y - 200));
  drawMillScene(ctx, s.px, y, s.inner, sceneH, lvl, stored / cap, t);
  text(ctx, `Ур. ${lvl}`, s.px + s.inner - 12, y + 16, 13, '#ffffff', { align: 'right', lw: 3, maxW: 60 });
  y += sceneH + 12;

  // склад
  const bh = 22;
  coin(ctx, s.px + 11, y + bh / 2, 10);
  const bx = s.px + 28;
  const bw = s.inner - 28;
  ctx.beginPath();
  ctx.roundRect(bx, y, bw, bh, bh / 2);
  ctx.fillStyle = '#dccba6';
  ctx.fill();
  const k = Math.min(1, stored / cap);
  if (k > 0) {
    ctx.beginPath();
    ctx.roundRect(bx, y, Math.max(bh, bw * k), bh, bh / 2);
    ctx.fillStyle = k >= 1 ? '#e8a422' : '#f2c23a';
    ctx.fill();
  }
  ctx.beginPath();
  ctx.roundRect(bx, y, bw, bh, bh / 2);
  ctx.lineWidth = UI_LINE;
  ctx.strokeStyle = '#a8916a';
  ctx.stroke();
  text(ctx, `Склад ${fmt(stored)} / ${fmt(cap)}`, bx + bw / 2, y + bh / 2 + 0.5, 12.5, '#ffffff', { lw: 2.6, maxW: bw - 12 });
  y += bh + 14;
  const full = stored >= cap;
  text(ctx, full ? 'Склад полон — лесопилка простаивает. Забирай!' : `${fmt(rate)} монет в час · полон через ${fmtLeft(millFullIn(sv))}`, s.x + s.w / 2, y, 12.5, full ? '#c0392b' : '#6b4a2b', { stroke: null, weight: 800, maxW: s.inner });
  y += 18;

  // забрать — главное действие
  const pulse = ctaPulse(t);
  const take = (): void => {
    const got = collectMill(sv);
    if (got) showReward('Лесопилка', got);
  };
  uiBtn(f, 'mill.collect', { x: s.px, y, w: s.inner, h: 54 }, stored > 0 ? `Забрать +${fmt(stored)}` : 'Склад пуст', stored > 0 ? 'go' : 'off', take, null, stored >= rate ? pulse : 1);
  y += 64;

  // улучшение: что даст следующий уровень
  const cost = millUpCost(sv);
  if (cost > 0) {
    const nx = MILL[lvl];
    text(ctx, `Ур. ${lvl + 1}: ${fmt(rate)} → ${fmt(nx.rate)} в час, склад на ${nx.capH} ч`, s.x + s.w / 2, y + 4, 12.5, '#2f7a32', { stroke: null, weight: 800, maxW: s.inner });
    y += 14;
    const can = canUpgradeMill(sv);
    uiBtn(f, 'mill.upgrade', { x: s.px + s.inner * 0.15, y, w: s.inner * 0.7, h: 50 }, 'Улучшить', can ? 'pick' : 'poor', () => {
      if (upgradeMill(sv)) sfx.purchase();
    }, { coins: cost });
  } else {
    text(ctx, 'Лесопилка на высшем уровне. Опилки — тоже.', s.x + s.w / 2, y + 16, 13, '#8a6a3b', { stroke: null, weight: 800, maxW: s.inner });
  }
}
