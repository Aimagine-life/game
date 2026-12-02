import { WEAPONS, type WeaponId } from '../arsenal';
import { CFG, COLORS, FONT } from '../config';
import { hintTarget, revive, runMeters, type Game } from '../state';
import { hasHp } from '../entities/hero';
import { CARDS, cardView, rollStationCards, type BoostPerk } from '../entities/perks';
import { drawAllyIcon, drawPerkIcon, drawWeaponIcon } from './icons';
import { LEVELS } from '../levels';
import { WORLDS, worldUnlocked, type WorldDef } from '../content/worlds';
import { LEVEL_DMG, LEVEL_HP, shopHasOffer, unlocked, xpNeed, type UpgId } from '../meta';
import { drawShop, type ShopAct, type ShopTab } from './shop';
import { drawGear } from './settingsPanel';
import { actBtn, currencyPlate, redBadge, uiBtn, zone } from '../ui/kit';
import { PLACEMENTS, adOffer, buyOut, requestAd } from '../economy/ads';
import { grant } from '../economy/wallet';
import { MAPBAR_H, drawMapBar, mapActions } from '../ui/mapbar';
import { openPanel } from '../ui/panels';
import { DIM, win } from '../ui/window';
import type { VolumeKind } from '../settings';
import type { Input } from '../input';
import { sfx } from '../audio';
import { fmt, easeOutBack } from '../util';
import { PRESS_SINK, button, coin, ctaPulse, isPressed, plate, pressTint, solidOrb, text, UI_LINE } from './util';
import { drawBill, type SpriteBank } from './sprites';
import { drawChest } from './characters';
import { drawStarTrack } from './starchest';
import { chestReady } from '../economy/starchest';
import { drawInfoCard, drawWaveButtons } from './info';
import type { WaveKind } from '../entities/waves';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface UiRects {
  sound: Rect;
  replay: Rect | null;
  revive: Rect | null;
  cards: Rect[];
  /** «Дальше», «Карта», домик в игре */
  next: Rect | null;
  /** квадратная кнопка мастерской на карточке победы или поражения */
  workshop: Rect | null;
  home: Rect | null;
  /** карта мира */
  levels: { r: Rect; id: string }[];
  shopBtn: Rect | null;
  /** мастерская: строки прокачки бобра, вкладки, плитки оружия, кнопки действия, счётчик монет */
  shopRows: { r: Rect; id: UpgId }[];
  shopTabs: { r: Rect; id: ShopTab }[];
  shopWeapons: { r: Rect; id: WeaponId }[];
  shopActs: { r: Rect; act: ShopAct }[];
  shopCoins: Rect | null;
  shopClose: Rect | null;
  /** настройки: дорожки бегунков громкости (x, w — сама дорожка) и «Готово» */
  volume: { r: Rect; kind: VolumeKind; x: number; w: number }[];
  settingsClose: Rect | null;
  /** «Понятно» в окне-подсказке */
  info: Rect | null;
  /** кнопки волн */
  waves: { r: Rect; kind: WaveKind }[];
}

/** Полная игра (не рекламное демо): есть настройки, карта, мастерская. */
export function isGame(g: Game): boolean {
  return __GAME__ && g.level.heroHp !== null;
}

export function hit(r: Rect | null, x: number, y: number): boolean {
  return !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}


export function drawHud(ctx: CanvasRenderingContext2D, g: Game, input: Input, ui: UiRects, bank: SpriteBank, dpr: number): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = g.cam.W;
  const H = g.cam.H;
  const t = g.time;

  // Красная виньетка при уроне, фиолетовая — когда Поросль рядом
  const h = g.hero;
  if (hasHp(g)) {
    const hurt = Math.min(1, h.hurtT / 0.35);
    const near = g.level.wall && g.wall.active && !h.dead ? Math.max(0, 1 - (h.u - g.wall.u) / 220) : 0;
    if (hurt > 0) vignette(ctx, W, H, `rgba(255,40,30,${0.5 * hurt})`);
    // Поросль рядом: края экрана наливаются её цветом — у каждого мира своим
    if (near > 0) vignette(ctx, W, H, hexA(g.level.biome.wall.edge, 0.6 * near * (0.8 + 0.2 * Math.sin(t * 8))));
  }

  // Вспышка экрана
  if (g.flash > 0) {
    ctx.globalAlpha = Math.min(0.5, g.flash * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
  }

  // Джойстик
  if (input.active && g.phase === 'play') {
    const J = CFG.joystick;
    const k = input.knob();
    ctx.beginPath();
    ctx.arc(input.ox, input.oy, J.ring, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(input.ox + k.x, input.oy + k.y, J.knob, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(59,42,26,0.35)';
    ctx.stroke();
  }

  // Карта мира и мастерская
  ui.levels = [];
  ui.shopBtn = null;
  ui.shopRows = [];
  ui.shopTabs = [];
  ui.shopWeapons = [];
  ui.shopActs = [];
  ui.shopCoins = null;
  ui.shopClose = null;
  ui.volume = [];
  ui.settingsClose = null;
  if (__GAME__ && g.phase === 'menu') {
    drawMap(ctx, g, ui, W, H, dpr);
    if (g.panel === 'shop') win({ ctx, W, H, dpr }, 'shop', DIM, (c) => drawShop(c, g, ui, W, H, dpr));
  }

  // Счётчик денег (правый верх)
  if (g.phase !== 'menu') {
    const pad = 12;
    const hgt = 44;
    const val = fmt(g.moneyShown);
    const size = 25;
    ctx.font = `900 ${size}px ${FONT}`;
    const tw = Math.max(ctx.measureText(val).width, 30);
    const w = tw + 64;
    const x = W - pad - w;
    const y = pad;
    plate(ctx, x, y, w, hgt, hgt / 2, 'rgba(30,22,14,0.78)');
    if (g.level.heroHp !== null) {
      // в игре счётчик — купюры уровня; золотые монеты — постоянная валюта карты
      ctx.save();
      ctx.translate(x + 22, y + hgt / 2);
      ctx.rotate(-0.2);
      ctx.scale(1.45, 1.45);
      drawBill(ctx, 1.8);
      ctx.restore();
    } else coin(ctx, x + 22, y + hgt / 2, 15);
    const pop = 1 + g.moneyPop * 0.14;
    ctx.save();
    ctx.translate(x + 44 + tw / 2, y + hgt / 2 + 1);
    ctx.scale(pop, pop);
    text(ctx, val, 0, 0, size, '#ffffff', { lw: 5, maxW: w - 52 });
    ctx.restore();
  }

  // Левый верх: в игре — шестерёнка настроек (громкость звуков и музыки), в рекламном демо — выключатель звука
  {
    const r = 22;
    const cx = 12 + r;
    const cy = 12 + r;
    ui.sound = { x: cx - r - 6, y: cy - r - 6, w: r * 2 + 12, h: r * 2 + 12 };
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,22,14,0.78)';
    ctx.fill();
    pressTint(ctx, cx - r, cy - r, r * 2, r * 2, r);
    if (isGame(g)) drawGear(ctx, cx, cy);
    else {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx - 11, cy - 5);
      ctx.lineTo(cx - 5, cy - 5);
      ctx.lineTo(cx + 2, cy - 11);
      ctx.lineTo(cx + 2, cy + 11);
      ctx.lineTo(cx - 5, cy + 5);
      ctx.lineTo(cx - 11, cy + 5);
      ctx.closePath();
      ctx.fill();
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.6;
      ctx.strokeStyle = '#ffffff';
      if (sfx.muted) {
        ctx.strokeStyle = '#ff6b5a';
        ctx.beginPath();
        ctx.moveTo(cx + 6, cy - 6);
        ctx.lineTo(cx + 14, cy + 6);
        ctx.moveTo(cx + 14, cy - 6);
        ctx.lineTo(cx + 6, cy + 6);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(cx + 3, cy, 6, -0.8, 0.8);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 3, cy, 11, -0.8, 0.8);
        ctx.stroke();
      }
    }
  }

  // Домик: назад на карту (в прототипе с картой)
  ui.home = null;
  if (g.hasMenu && (g.phase === 'play' || g.phase === 'intro')) {
    const r = 22;
    const cx = 12 + r + 56;
    const cy = 12 + r;
    ui.home = { x: cx - r - 6, y: cy - r - 6, w: r * 2 + 12, h: r * 2 + 12 };
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30,22,14,0.78)';
    ctx.fill();
    pressTint(ctx, cx - r, cy - r, r * 2, r * 2, r);
    ctx.beginPath();
    ctx.moveTo(cx - 11, cy - 1);
    ctx.lineTo(cx, cy - 11);
    ctx.lineTo(cx + 11, cy - 1);
    ctx.lineTo(cx + 8, cy - 1);
    ctx.lineTo(cx + 8, cy + 10);
    ctx.lineTo(cx - 8, cy + 10);
    ctx.lineTo(cx - 8, cy - 1);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }

  // Интро: цель
  if (g.phase === 'intro') {
    const k = Math.min(1, g.introT / 0.3) * Math.min(1, (CFG.intro.duration - g.introT) / 0.3);
    ctx.globalAlpha = Math.max(0, k);
    const y = g.level.heroHp !== null ? 104 : 92;
    if (g.level.heroHp !== null) {
      const title = g.level.boss ? `Босс · ${g.level.name}` : g.level.endless ? g.level.name : `Уровень ${mapWorld(g).number}-${g.level.number} · ${g.level.name}`;
      text(ctx, title, W / 2, 66, Math.min(22, W / 17), '#ffffff', { lw: 5 });
    }
    // цель уровня: босс, сундук за купюры или — у бесконечного забега, где сундука нет, — рекорд в метрах
    const zenBest = g.save.stat.zenBest ?? 0;
    const label = g.level.boss ? 'Цель: победить ' : g.level.endless ? (zenBest > 0 ? 'Цель: побить рекорд ' : 'Цель: уйти как можно дальше') : 'Цель: открыть сундук за ';
    const val = g.level.boss ? g.level.boss.name : g.level.endless ? (zenBest > 0 ? `${fmt(zenBest)} м` : '') : fmt(g.chest.price);
    const bill = !g.level.boss && !g.level.endless;
    // Подбираем кегль, чтобы плашка влезла по ширине экрана.
    ctx.font = `900 100px ${FONT}`;
    const unit = (ctx.measureText(label).width + ctx.measureText(val).width) / 100 + 1.3;
    const size = Math.max(12, Math.min(26, (W - 60) / unit));
    ctx.font = `900 ${size}px ${FONT}`;
    const w1 = ctx.measureText(label).width;
    const w2 = ctx.measureText(val).width;
    const iw = bill ? size * 1.3 : 0;
    const total = w1 + iw + w2;
    const pw = total + 36;
    plate(ctx, W / 2 - pw / 2, y - size, pw, size * 2, size, 'rgba(30,22,14,0.8)');
    let x = W / 2 - total / 2;
    text(ctx, label, x, y + 1, size, '#ffffff', { align: 'left', lw: size * 0.2 });
    x += w1;
    if (bill) {
      ctx.save();
      ctx.translate(x + iw / 2, y);
      const bs = size / 14;
      ctx.scale(bs, bs);
      drawBill(ctx, 2);
      ctx.restore();
    }
    x += iw;
    text(ctx, val, x, y + 1, size, COLORS.gold, { align: 'left', lw: size * 0.2 });
    let yy = y + size + 18;
    if (g.level.subtitle) {
      text(ctx, g.level.subtitle, W / 2, yy + 4, Math.min(18, W / 22), COLORS.yellow, { lw: 4 });
      yy += 30;
    }
    text(ctx, 'Нажми, чтобы пропустить', W / 2, yy, 13, 'rgba(255,255,255,0.85)', { lw: 3 });
    ctx.globalAlpha = 1;
  }

  // Прогресс по уровню: герой, стена, станции, клады, сундук
  // у бесконечного забега финиша нет: вместо полосы до сундука — метры и отставание Поросли (drawMeters)
  if (g.level.wall && !g.level.endless && g.phase !== 'intro' && g.phase !== 'menu' && !(g.boss && g.boss.active)) drawProgress(ctx, g, W);
  if (g.level.endless && (g.phase === 'play' || g.phase === 'cards' || g.phase === 'info')) drawMeters(ctx, g, W);
  // Полоска здоровья босса
  if (g.boss && g.boss.active && g.phase !== 'menu') drawBossBar(ctx, g, W);

  // Совет
  if (g.tip && g.phase === 'play') {
    const k = Math.min(1, g.tip.t / 0.25) * Math.min(1, (3.4 - g.tip.t) / 0.3);
    ctx.globalAlpha = Math.max(0, k);
    ctx.font = `900 100px ${FONT}`;
    const size = Math.max(11, Math.min(18, ((W - 56) / ctx.measureText(g.tip.text).width) * 100));
    ctx.font = `900 ${size}px ${FONT}`;
    const pw = ctx.measureText(g.tip.text).width + 34;
    const y = 128;
    plate(ctx, W / 2 - pw / 2, y - size, pw, size * 2, size, 'rgba(30,22,14,0.82)');
    text(ctx, g.tip.text, W / 2, y + 1, size, COLORS.yellow, { lw: size * 0.2 });
    ctx.globalAlpha = 1;
  }

  // «Нужно улучшение»
  if (g.phase === 'play' && g.needHint && hintTarget(g)?.need) {
    const size = Math.min(19, W / 21);
    const y = g.level.wall ? 128 : 92;
    const l1 = 'Деревья тут крепче!';
    const l2 = 'Вернись и купи улучшение';
    ctx.font = `900 ${size}px ${FONT}`;
    const pw = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 36;
    const pulse = ctaPulse(t);
    ctx.save();
    ctx.translate(W / 2, y);
    ctx.scale(pulse, pulse);
    plate(ctx, -pw / 2, -size * 1.6, pw, size * 3.2, 18, 'rgba(30,22,14,0.8)');
    text(ctx, l1, 0, -size * 0.55, size, '#ffffff', { lw: size * 0.2 });
    text(ctx, l2, 0, size * 0.65, size, COLORS.yellow, { lw: size * 0.2 });
    ctx.restore();
  }

  // Подсказка управления до первого движения
  if (g.phase === 'play' && !g.movedOnce) {
    const size = Math.min(19, W / 21);
    const y = H - 96;
    const a = 0.85 + Math.sin(t * 4) * 0.15;
    ctx.globalAlpha = a;
    const l1 = 'Води пальцем по экрану, чтобы идти.';
    const l2 = 'Герой стреляет сам';
    ctx.font = `900 ${size}px ${FONT}`;
    const pw = Math.max(ctx.measureText(l1).width, ctx.measureText(l2).width) + 36;
    plate(ctx, W / 2 - pw / 2, y - size * 1.6, pw, size * 3.2, 18, 'rgba(30,22,14,0.72)');
    text(ctx, l1, W / 2, y - size * 0.55, size, '#ffffff', { lw: size * 0.2 });
    text(ctx, l2, W / 2, y + size * 0.65, size, COLORS.yellow, { lw: size * 0.2 });
    ctx.globalAlpha = 1;
    // анимированный палец
    const fx = W / 2 + Math.sin(t * 2.4) * 46;
    const fy = y - size * 1.6 - 40;
    ctx.beginPath();
    ctx.arc(W / 2, fy, 30, 0, Math.PI * 2);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(fx, fy, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    if (!input.touchUsed) {
      text(ctx, 'или WASD / стрелки', W / 2, y + size * 2.4, 13, 'rgba(255,255,255,0.85)', { lw: 3 });
    }
  }

  // кнопки волн (правый нижний угол)
  drawWaveButtons(ctx, g, ui.waves, W, H, dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ui.replay = null;
  ui.revive = null;
  ui.cards = [];
  ui.next = null;
  ui.workshop = null;
  ui.info = null;
  if (g.phase === 'won') drawWinCard(ctx, g, ui, dpr, W, H);
  if (g.phase === 'lost') drawLoseCard(ctx, g, ui, W, H);
  if (g.phase === 'cards') drawChoice(ctx, g, ui, W, H, dpr);
  if (g.phase === 'info') ui.info = drawInfoCard(ctx, g, bank, W, H, dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function vignette(ctx: CanvasRenderingContext2D, W: number, H: number, color: string): void {
  const r = Math.hypot(W, H) / 2;
  const gr = ctx.createRadialGradient(W / 2, H / 2, r * 0.55, W / 2, H / 2, r);
  gr.addColorStop(0, 'rgba(0,0,0,0)');
  gr.addColorStop(1, color);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);
}

function fmtTime(sec: number): string {
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function ribbon(ctx: CanvasRenderingContext2D, cw: number, ch: number, label: string, color: string): void {
  ctx.beginPath();
  ctx.roundRect(-cw / 2 + 14, -ch / 2 + 14, cw - 28, 52, 16);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = UI_LINE + 0.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  text(ctx, label, 0, -ch / 2 + 41, 28, '#ffffff', { lw: 6, maxW: cw - 52 });
}

function statRows(ctx: CanvasRenderingContext2D, rows: [string, string, boolean][], cw: number, y0: number): void {
  rows.forEach(([a, b, withCoin], i) => {
    const yy = y0 + i * 32;
    ctx.font = `900 21px ${FONT}`;
    const bWidth = Math.min(ctx.measureText(b).width, (cw - 60) * 0.6);
    // значение справа в приоритете, подпись слева занимает остаток до него (с монеткой и зазором)
    text(ctx, a, -cw / 2 + 30, yy, 19, '#6b4a2b', { align: 'left', stroke: null, maxW: cw - 60 - bWidth - (withCoin ? 36 : 0) - 12 });
    if (withCoin) coin(ctx, cw / 2 - 30 - bWidth - 16, yy, 10);
    text(ctx, b, cw / 2 - 30, yy, 21, COLORS.outline, { align: 'right', stroke: null, maxW: (cw - 60) * 0.6 });
  });
}

function starShape(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, on: boolean, lw = 3): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.46 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = on ? '#ffcc33' : '#e6d9bd';
  ctx.fill();
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = on ? COLORS.outline : '#c9b48a';
  ctx.stroke();
}

function coinsLine(ctx: CanvasRenderingContext2D, n: number, y: number, xp = 0): void {
  const label = `+${fmt(n)} монет` + (xp > 0 ? `   +${xp} опыта` : '');
  ctx.font = `900 17px ${FONT}`;
  const w = ctx.measureText(label).width + 30;
  coin(ctx, -w / 2 + 11, y, 10);
  text(ctx, label, -w / 2 + 28, y + 1, 17, '#b07a10', { align: 'left', stroke: null });
}

/**
 * Строка «Новый уровень бобра» — информация, не кнопка: плоская светлая полоса без обводки и тени,
 * слева значок уровня, тёмный текст.
 */
const LEVELUP_H = 50;
/** Строка итога про клады: сколько открыто из всех (добыча в кошельке уже лежит). Кладов нет — строки нет. */

function lootRow(g: Game): [string, string, boolean][] {
  if (!g.caches.length) return [];
  const opened = g.caches.filter((c) => c.opened).length;
  return [['Клады', `${opened} из ${g.caches.length}`, false]];
}

/** Строка итога про чертежи за забег: сколько и чьи (уже в мастерской). */
function bpRow(g: Game): [string, string, boolean][] {
  const bp = Object.entries(g.result?.bp ?? {}) as [WeaponId, number][];
  if (!bp.length) return [];
  return [['Чертежи', bp.map(([id, n]) => `+${n} ${WEAPONS[id].short}`).join(', '), false]];
}

/** «#rrggbb» с прозрачностью — для заливок, цвет которых приходит из реестра. */
function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`;
}

/** высота кнопки за ролик на карточках итога: она главная и самая крупная */
const AD_H = 62;
const SIDE_GAP = 10;

/**
 * Квадратная кнопка слева от главной на карточках итога: мастерская (молоток; красный значок — есть что купить)
 * или «ещё раз» (круговая стрелка). Возвращает занятую ширину вместе с зазором; kind = null — кнопки нет.
 */
function sideButton(ctx: CanvasRenderingContext2D, g: Game, x: number, y: number, size: number, kind: 'workshop' | 'replay' | null): number {
  if (!kind) return 0;
  const cx = x + size / 2;
  const cy = y + size / 2;
  button(ctx, cx, cy, size, size, '', '#f0a03a', '#a8661c', 1);
  const dy = isPressed(ctx, x, y, size, size + 4) ? PRESS_SINK : 0;
  ctx.save();
  ctx.translate(cx, cy + dy);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = COLORS.outline;
  ctx.fillStyle = '#ffffff';
  if (kind === 'workshop') {
    // молоток: рукоять и боёк
    ctx.rotate(-0.7);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-2.6, -3, 5.2, 17, 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-10, -11, 20, 9, 2.5);
    ctx.fill();
    ctx.stroke();
  } else {
    // круговая стрелка
    ctx.lineWidth = 6.4;
    ctx.beginPath();
    ctx.arc(0, 0, 9, -0.4, Math.PI * 1.45);
    ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(4, -12);
    ctx.lineTo(13, -6);
    ctx.lineTo(3, -2);
    ctx.closePath();
    ctx.strokeStyle = COLORS.outline;
    ctx.lineWidth = 2.2;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  if (kind === 'workshop' && shopHasOffer(g.save)) redBadge(ctx, x + size - 4, y + 4, g.time, 8);
  return size + SIDE_GAP;
}

/** высота кнопки «без рекламы, за янтарь» на карточке поражения */
const BUYOUT_H = 44;
function levelUpBanner(ctx: CanvasRenderingContext2D, g: Game, y: number, cw: number): void {
  const ups = g.result?.levelUps ?? [];
  if (!ups.length) return;
  const lv = ups[ups.length - 1];
  const x0 = -cw / 2 + 22;
  const w = cw - 44;
  plate(ctx, x0, y - LEVELUP_H / 2, w, LEVELUP_H, 14, '#f6e3b4');
  // значок уровня с лучиками
  const bx = x0 + 30;
  ctx.save();
  ctx.translate(bx, y);
  ctx.rotate(g.time * 0.6);
  ctx.fillStyle = 'rgba(255,200,60,0.55)';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-4, -16);
    ctx.lineTo(0, -25);
    ctx.lineTo(4, -16);
    ctx.fill();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(bx, y, 17, 0, Math.PI * 2);
  ctx.fillStyle = '#a8693a';
  ctx.fill();
  ctx.lineWidth = UI_LINE + 0.5;
  ctx.strokeStyle = '#f4c430';
  ctx.stroke();
  text(ctx, String(lv), bx, y + 1, 17, '#ffffff', { lw: 4, maxW: 28 });
  const tx = bx + 28;
  text(ctx, `Бобёр достиг ${lv} уровня`, tx, y - 9, 16, '#6b4a2b', { align: 'left', stroke: null, maxW: x0 + w - tx - 10 });
  text(ctx, `+${LEVEL_HP * ups.length} здоровья · +${Math.round(LEVEL_DMG * 100 * ups.length)}% урона`, tx, y + 11, 13, '#8a6a3b', { align: 'left', stroke: null, weight: 700, maxW: x0 + w - tx - 10 });
}

/** Значок уровня бобра с полоской опыта (карта мира). */
function levelBadge(ctx: CanvasRenderingContext2D, g: Game, x: number, y: number): void {
  const sv = g.save;
  plate(ctx, x, y, 128, 44, 22, 'rgba(30,22,14,0.85)');
  ctx.beginPath();
  ctx.arc(x + 22, y + 22, 17, 0, Math.PI * 2);
  ctx.fillStyle = '#a8693a';
  ctx.fill();
  ctx.lineWidth = UI_LINE + 0.5;
  ctx.strokeStyle = '#f4c430';
  ctx.stroke();
  text(ctx, String(sv.level), x + 22, y + 23, 17, '#ffffff', { lw: 4, maxW: 28 });
  text(ctx, 'Бобёр', x + 46, y + 15, 13, '#ffffff', { align: 'left', stroke: null, weight: 800, maxW: 74 });
  const f = Math.max(0, Math.min(1, sv.xp / xpNeed(sv.level)));
  ctx.beginPath();
  ctx.roundRect(x + 46, y + 25, 70, 9, 4.5);
  ctx.fillStyle = '#3d2f22';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x + 46, y + 25, Math.max(4, 70 * f), 9, 4.5);
  ctx.fillStyle = '#7ee05a';
  ctx.fill();
}

function drawWinCard(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, dpr: number, W: number, H: number): void {
  const t = g.time;
  const k = Math.min(1, g.winT / 0.4);
  ctx.globalAlpha = 0.5 * k;
  ctx.fillStyle = '#10180c';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  const game = hasHp(g);
  const res = g.result;
  const rows: [string, string, boolean][] = game
    ? g.level.endless
      ? [
          ['Пройдено', `${fmt(runMeters(g))} м`, false],
          ['Рекорд', `${fmt(g.save.stat.zenBest ?? 0)} м`, false],
          ['Срублено деревьев', fmt(g.stats.trees), false],
          ...bpRow(g),
        ]
      : [
        ['Время', fmtTime(g.stats.time), false],
        ['Получено урона', String(Math.round(g.stats.dmgTaken)), false],
        // купюры уровня превращаются в монеты: чем больше нарубил, тем больше получил
        ['Собрано купюр', `${fmt(g.earned)} → +${res?.bills ?? 0} монет`, false],
        ...lootRow(g),
        ...bpRow(g),
      ]
    : [
        ['Заработано', fmt(g.earned), true],
        ['Время', fmtTime(g.stats.time), false],
      ];
  const cw = Math.min(330, W - 36);
  const ups = game && res ? res.levelUps.length : 0;
  // по порядку сверху вниз: лента, сундук, звёзды, строки, монеты, уровень бобра, кнопки
  const BTN = 52;
  // в бесконечном забеге звёзд нет
  const starred = game && !g.level.endless;
  const topRows = 166 + (starred ? 44 : 0);
  const afterRows = topRows + rows.length * 32 + 8;
  const coinsY = afterRows + 4;
  // «×2 монеты» за ролик — главная кнопка карточки: во всю ширину и выше остальных. После удвоения место
  // остаётся за ней (карточка не прыгает), кнопка становится отметкой «удвоено».
  const canDouble = isGame(g) && !!res && res.coins > 0 && !g.doubled && adOffer(g.save, 'double').ok;
  const dbl = canDouble || (isGame(g) && g.doubled) ? AD_H + 12 : 0;
  const lvlY = coinsY + 22 + dbl + LEVELUP_H / 2 + 6;
  const btnTop = game ? (ups ? lvlY + LEVELUP_H / 2 + 18 : coinsY + 30 + dbl) : 0;
  const ch = game ? btnTop + BTN + 24 : 300;
  const s = easeOutBack(k);
  const cx = W / 2;
  const cy = H / 2;
  const card = (): void => {
    ctx.beginPath();
    ctx.roundRect(cx - (cw / 2) * s, cy - (ch / 2) * s, cw * s, ch * s, 24 * s);
  };
  card();
  ctx.fillStyle = '#fff6e0';
  ctx.fill();
  // сундук с сиянием, обрезанным по карточке
  ctx.save();
  card();
  ctx.clip();
  drawChest(ctx, cx, cy - (ch / 2) * s + 134 * s, 1.05 * s, dpr, 1, t);
  ctx.restore();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  card();
  ctx.lineWidth = UI_LINE + 0.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  const title = !game ? 'Сундук открыт!' : g.level.endless ? 'Дзен окончен' : g.level.boss ? 'Босс повержен!' : 'Уровень пройден!';
  ribbon(ctx, cw, ch, title, '#58ad5a');
  let y = -ch / 2 + 166;
  if (starred && res) {
    // звёзды появляются по очереди
    for (let i = 0; i < 3; i++) {
      const kk = Math.max(0, Math.min(1, (g.winT - 0.5 - i * 0.22) / 0.25));
      const on = i < res.stars && kk > 0;
      const sc = on ? easeOutBack(kk) : 1;
      starShape(ctx, (i - 1) * 54, y + (i === 1 ? -6 : 4), 22 * Math.max(0.01, sc), on, 3.5);
    }
    y += 44;
  }
  statRows(ctx, rows, cw, y);
  const top = -ch / 2;
  if (game && res) {
    coinsLine(ctx, res.coins, top + coinsY, res.xp);
    if (dbl) {
      const r = { x: -(cw - 60) / 2, y: top + coinsY + 20, w: cw - 60, h: AD_H };
      if (!canDouble) actBtn(ctx, r, 'Монеты удвоены', null, 'on', 1);
      else {
        actBtn(ctx, r, '×2 монеты', { note: `ещё +${fmt(res.coins)}` }, g.save.premium ? 'free' : 'ad', ctaPulse(t));
        // зона — в координатах экрана; карточка к этому моменту уже в полном размере
        if (k >= 1) {
          zone('win.double', { x: cx + r.x, y: cy + r.y, w: r.w, h: r.h + 4 }, () =>
            requestAd(g.save, 'double', () => {
              grant(g.save, { coins: res.coins }, 'ad:double');
              res.coins *= 2;
              g.doubled = true;
            }),
          );
        }
      }
    }
    if (ups) levelUpBanner(ctx, g, top + lvlY, cw);
  }
  const bw = cw - 60;
  const bh = BTN;
  const by = game ? top + btnTop : ch / 2 - bh - 22;
  if (game) {
    // ряд: квадратная кнопка мастерской (без карты мира — «ещё раз») и «Дальше» на всю оставшуюся ширину
    const next = g.level.next ? LEVELS[g.level.next] : null;
    const side = sideButton(ctx, g, -bw / 2, by, bh, g.hasMenu ? 'workshop' : next ? 'replay' : null);
    const nx = -bw / 2 + side;
    const nw = bw - side;
    // пульсирует одна кнопка: «×2 монеты», а когда её нет — «Дальше»
    button(ctx, nx + nw / 2, by + bh / 2, nw, bh, next ? 'Дальше →' : 'Ещё раз', '#58c25a', '#2f7a32', canDouble ? 1 : ctaPulse(t));
    if (k >= 1) {
      const sr = side ? { x: cx - bw / 2, y: cy + by, w: side - SIDE_GAP, h: bh } : null;
      if (g.hasMenu) ui.workshop = sr;
      else if (next) ui.replay = sr;
      const nr = { x: cx + nx, y: cy + by, w: nw, h: bh };
      if (next) ui.next = nr;
      else ui.replay = nr;
    }
  } else {
    button(ctx, 0, by + bh / 2, bw, bh, 'Сыграть ещё раз', '#58c25a', '#2f7a32', 1 + Math.sin(t * 5) * 0.03);
    if (k >= 1) ui.replay = { x: cx - bw / 2, y: cy + by, w: bw, h: bh };
  }
  ctx.restore();
}

function drawLoseCard(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, W: number, H: number): void {
  const t = g.time;
  const k = Math.min(1, Math.max(0, g.lostT - 0.6) / 0.4);
  if (k <= 0) return;
  ctx.globalAlpha = 0.55 * k;
  ctx.fillStyle = '#140b18';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  const h = g.hero;
  const byWall = !!g.level.wall && h.u < g.wall.u + 12;
  const progress = Math.round(Math.max(0, Math.min(1, (h.u - g.level.start.u) / (g.chest.u - g.level.start.u))) * 100);
  const cw = Math.min(330, W - 36);
  const canRevive = !g.revived;
  // второй шанс без рекламы: у размещения есть цена янтарём (премиуму не нужно — ему и так дают сразу)
  const buyout = __GAME__ && canRevive && isGame(g) && !g.save.premium ? (PLACEMENTS.revive.amber ?? 0) : 0;
  const coins = g.result?.coins ?? 0;
  const ups = g.result?.levelUps.length ?? 0;
  // в игре «Ещё шанс» — кнопка за ролик: главная, выше остальных
  const adRevive = canRevive && isGame(g);
  // клады и чертежи за забег: чертежи за поражение уже в мастерской, их видно здесь
  const lootRows = isGame(g) ? [...lootRow(g), ...bpRow(g)] : [];
  const ch = (canRevive ? 330 : 270) + lootRows.length * 32 + (adRevive ? AD_H - 52 : 0) + (buyout ? BUYOUT_H + 10 : 0) + (coins > 0 ? 34 : 0) + (ups ? LEVELUP_H + 14 : 0);
  const s = easeOutBack(k);
  const cx = W / 2;
  const cy = H / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.roundRect(-cw / 2, -ch / 2, cw, ch, 24);
  ctx.fillStyle = '#fff6e0';
  ctx.fill();
  ctx.lineWidth = UI_LINE + 0.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ribbon(ctx, cw, ch, 'Поражение', '#d9534a');
  const reason = g.boss && g.boss.active ? `${g.level.boss?.name ?? 'Босс'} оказался сильнее. И невежливее.` : byWall ? 'Поросль догнала. Она даже не запыхалась.' : 'Лес победил. Теперь он будет невыносим.';
  text(ctx, reason, 0, -ch / 2 + 92, 18, '#6b4a2b', { stroke: null, maxW: cw - 40 });
  statRows(
    ctx,
    [
      // у бесконечного забега пути до финиша нет — считаются метры, как в итоге забега
      g.level.endless ? ['Пройдено', `${fmt(runMeters(g))} м`, false] : ['Пройдено', `${progress}%`, false],
      ['Время', fmtTime(g.stats.time), false],
      ...lootRows,
    ],
    cw,
    -ch / 2 + 130,
  );
  let y = -ch / 2 + 196 + lootRows.length * 32;
  if (coins > 0) {
    coinsLine(ctx, coins, y, g.result?.xp ?? 0);
    y += 34;
  }
  if (ups) {
    levelUpBanner(ctx, g, y + LEVELUP_H / 2, cw);
    y += LEVELUP_H + 14;
  }
  const bw = cw - 60;
  const bh = 52;
  if (canRevive) {
    const rh = adRevive ? AD_H : bh;
    if (adRevive) actBtn(ctx, { x: -bw / 2, y, w: bw, h: rh }, 'Ещё шанс', null, g.save.premium ? 'free' : 'ad', ctaPulse(t));
    else button(ctx, 0, y + bh / 2, bw, bh, 'Ещё шанс', '#58c25a', '#2f7a32', 1 + Math.sin(t * 5) * 0.03);
    if (k >= 1) ui.revive = { x: cx - bw / 2, y: cy + y, w: bw, h: rh };
    y += rh + 14;
    if (buyout) {
      const r = { x: -bw / 2, y: y - 2, w: bw, h: BUYOUT_H };
      const can = g.save.amber >= buyout;
      actBtn(ctx, r, 'Или без рекламы', { amber: buyout }, can ? 'amber' : 'poor', 1);
      // не хватает янтаря — кнопка ведёт в лавку
      if (k >= 1) {
        zone('lose.amber', { x: cx + r.x, y: cy + r.y, w: r.w, h: r.h + 4 }, () => {
          if (!buyOut(g.save, 'revive', () => revive(g))) openPanel('store');
        });
      }
      y += BUYOUT_H + 10;
    }
  }
  // ряд: квадратная кнопка мастерской и «Заново» на всю оставшуюся ширину
  const side = sideButton(ctx, g, -bw / 2, y, bh, g.hasMenu ? 'workshop' : null);
  const rx = -bw / 2 + side;
  const rw = bw - side;
  button(ctx, rx + rw / 2, y + bh / 2, rw, bh, 'Заново', '#f0a03a', '#a8661c', canRevive ? 1 : ctaPulse(t), 21);
  if (k >= 1) {
    ui.replay = { x: cx + rx, y: cy + y, w: rw, h: bh };
    if (side) ui.workshop = { x: cx - bw / 2, y: cy + y, w: side - SIDE_GAP, h: bh };
  }
  ctx.restore();
}

/** Шапка и подвал карты закреплены, путь между ними прокручивается. */
const MAP_HEAD = 150;
/** подвал карты: ряд кнопок (каждый день, задания, событие, лавка, дзен) и кнопка мастерской */
const MAP_FOOT = 116 + MAPBAR_H;
const MAP_STEP = 124;

/** Мир, который показывает карта: тот, к которому относится уровень на фоне. */
export function mapWorld(g: Game): WorldDef {
  return WORLDS.find((w) => w.id === g.level.world) ?? WORLDS[0];
}

/** Уровень открыт: открыт его мир и пройден предыдущий уровень. */
export function levelOpen(sv: Game['save'], world: WorldDef, id: string): boolean {
  return worldUnlocked(sv, world) && unlocked(sv, world.levels, id);
}

/** Раскладка пути мира в «координатах карты»: уровень 1 внизу, последний и подпись о следующем мире наверху. */
export function mapLayout(W: number, H: number, levels: string[]): { viewTop: number; viewH: number; contentH: number; nodes: { id: string; x: number; my: number }[] } {
  const viewTop = MAP_HEAD;
  const viewH = Math.max(120, H - MAP_HEAD - MAP_FOOT);
  const n = levels.length;
  const topPad = 185; // место под тизер следующей планеты
  const contentH = topPad + (n - 1) * MAP_STEP + 110;
  const off = Math.min(92, W * 0.23);
  const nodes = levels.map((id, i) => {
    const boss = !!LEVELS[id].boss;
    return { id, x: boss ? W / 2 : W / 2 + (i % 2 === 0 ? -off : off), my: topPad + (n - 1 - i) * MAP_STEP };
  });
  return { viewTop, viewH, contentH, nodes };
}

/** Прокрутка к узлу текущего уровня (по центру видимой области). */
export function mapScrollTo(g: Game, W: number, H: number, id: string): void {
  const L = mapLayout(W, H, mapWorld(g).levels);
  const node = L.nodes.find((p) => p.id === id);
  if (node) g.mapScroll = node.my - L.viewH / 2;
}

/** Карта мира: крупные точки уровней на прокручиваемом пути, звёзды, замки, мастерская. */
function drawMap(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, W: number, H: number, dpr: number): void {
  const t = g.time;
  const sv = g.save;
  const world = mapWorld(g);
  const wi = WORLDS.indexOf(world);
  const levels = world.levels;
  const L = mapLayout(W, H, levels);
  const current = levels.find((id) => levelOpen(sv, world, id) && !(sv.stars[id] > 0)) ?? (worldUnlocked(sv, world) ? levels[levels.length - 1] : levels[0]);
  if (g.mapScroll < -1e5) mapScrollTo(g, W, H, current);
  const maxScroll = Math.max(0, L.contentH - L.viewH);
  if (g.mapScroll < 0 || g.mapScroll > maxScroll) {
    g.mapScroll = Math.max(0, Math.min(maxScroll, g.mapScroll));
    g.mapVel = 0;
  }
  const Y = (my: number): number => L.viewTop + my - g.mapScroll;

  ctx.fillStyle = 'rgba(14,22,12,0.58)';
  ctx.fillRect(0, 0, W, H);

  // --- прокручиваемая часть ---
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, L.viewTop, W, L.viewH);
  ctx.clip();
  // тропинка
  ctx.save();
  ctx.setLineDash([10, 10]);
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,246,224,0.7)';
  ctx.beginPath();
  L.nodes.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, Y(p.my));
    else {
      const q = L.nodes[i - 1];
      ctx.quadraticCurveTo(q.x, (Y(q.my) + Y(p.my)) / 2, p.x, Y(p.my));
    }
  });
  ctx.stroke();
  ctx.restore();
  // над последним уровнем — что дальше. Плашка нужна, только пока впереди закрыто: следующий мир ещё не открыт
  // или его ещё нет. Открылся — плашки нет: в него ведут «Дальше» после босса и стрелка в шапке.
  {
    const y = Y(46);
    const next = WORLDS[wi + 1];
    if (!(next && worldUnlocked(sv, next)) && y > L.viewTop - 60 && y < L.viewTop + L.viewH + 60) {
      const bw = Math.min(300, W - 40);
      plate(ctx, W / 2 - bw / 2, y - 34, bw, 68, 20, 'rgba(60,40,90,0.9)');
      text(ctx, next ? `Мир ${next.number} · ${next.name}` : 'Новый мир', W / 2, y - 9, 18, '#e9ddff', { lw: 4, maxW: bw - 24 });
      text(ctx, next ? 'откроется после босса' : 'скоро', W / 2, y + 15, 14, '#b9a6e6', { stroke: null, weight: 800, maxW: bw - 24 });
    }
  }
  // узлы
  L.nodes.forEach((p) => {
    const y = Y(p.my);
    if (y < L.viewTop - 90 || y > L.viewTop + L.viewH + 90) return;
    const lv = LEVELS[p.id];
    const boss = !!lv.boss;
    const open = levelOpen(sv, world, p.id);
    const stars = sv.stars[p.id] ?? 0;
    const isCur = p.id === current;
    const R = (boss ? 40 : 31) * (isCur ? 1 + Math.sin(t * 5) * 0.05 : 1);
    solidOrb(ctx, p.x, y, R, !open ? '#7a7466' : stars > 0 ? '#58ad5a' : boss ? '#9a4ad0' : '#f0a03a', false, isCur ? 3.5 : UI_LINE, isCur ? '#ffe14a' : COLORS.outline);
    if (!open) {
      ctx.fillStyle = '#e6dfcf';
      ctx.beginPath();
      ctx.roundRect(p.x - 10, y - 4, 20, 15, 3);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#e6dfcf';
      ctx.beginPath();
      ctx.arc(p.x, y - 5, 7, Math.PI, 0);
      ctx.stroke();
    } else {
      text(ctx, boss ? '★' : String(lv.number), p.x, y + 2, boss ? 30 : 26, '#ffffff', { lw: 5, maxW: R * 2 - 16 });
    }
    for (let i = 0; i < 3; i++) starShape(ctx, p.x + (i - 1) * 20, y + R + 14, 8, i < stars, 2);
    const right = p.x < W / 2;
    const lx = boss ? p.x : right ? p.x + R + 14 : p.x - R - 14;
    const ly = boss ? y - R - 18 : y - 2;
    const label = boss ? `${lv.number}. ${lv.name} · босс` : `${lv.number}. ${lv.name}`;
    text(ctx, label, lx, ly, 17, open ? '#ffffff' : '#c9c2b0', { align: boss ? 'center' : right ? 'left' : 'right', lw: 4 });
    if (open && g.panel === null && y > L.viewTop && y < L.viewTop + L.viewH) {
      pressTint(ctx, p.x - R, y - R, R * 2, R * 2, R);
      ui.levels.push({ r: { x: p.x - R - 10, y: y - R - 10, w: R * 2 + 20, h: R * 2 + 34 }, id: p.id });
    }
  });
  ctx.restore();

  // полоска прокрутки
  if (maxScroll > 0) {
    const trackH = L.viewH - 24;
    const thumb = Math.max(36, (trackH * L.viewH) / L.contentH);
    const ty = L.viewTop + 12 + ((trackH - thumb) * g.mapScroll) / maxScroll;
    ctx.beginPath();
    ctx.roundRect(W - 9, ty, 5, thumb, 2.5);
    ctx.fillStyle = 'rgba(255,246,224,0.55)';
    ctx.fill();
  }

  // --- закреплённая шапка ---
  plate(ctx, 0, 0, W, MAP_HEAD - 6, 0, 'rgba(14,22,12,0.55)');
  levelBadge(ctx, g, 68, 12);
  {
    // кошелёк: монеты и янтарь; тап по янтарю ведёт в лавку
    currencyPlate(ctx, 'coins', sv.coins, W - 12, 10, 104);
    const ar = currencyPlate(ctx, 'amber', sv.amber, W - 12, 44, 104);
    if (g.panel === null) zone('map.amber', ar, () => openPanel('store'));
  }
  text(ctx, `Мир ${world.number} · ${world.name}`, W / 2, 92, Math.min(30, W / 12), '#ffffff', { lw: 6, maxW: W - 120 });
  // стрелки переключения миров (закрытый мир тоже можно посмотреть: его уровни будут под замком)
  if (g.panel === null) {
    for (const dir of [-1, 1]) {
      if (!WORLDS[wi + dir]) continue;
      const ax = dir < 0 ? 30 : W - 30;
      const r = { x: ax - 22, y: 70, w: 44, h: 44 };
      ctx.beginPath();
      ctx.arc(ax, 92, 17, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(30,22,14,0.85)';
      ctx.fill();
      pressTint(ctx, ax - 17, 75, 34, 34, 17);
      ctx.beginPath();
      ctx.moveTo(ax - dir * 4, 84);
      ctx.lineTo(ax + dir * 5, 92);
      ctx.lineTo(ax - dir * 4, 100);
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      // в той стороне есть мир с готовым сундуком звёзд — значок на стрелке
      if (WORLDS.some((w, j) => (j - wi) * dir > 0 && worldUnlocked(sv, w) && chestReady(sv, w))) {
        redBadge(ctx, ax + 13, 79, t, 7);
      }
      zone(dir < 0 ? 'map.world.prev' : 'map.world.next', r, () => mapActions.showWorld(wi + dir));
    }
  }
  // открытый мир — шкала звёзд с сундуками; закрытый — что нужно, чтобы открыть
  if (worldUnlocked(sv, world)) drawStarTrack(ctx, sv, world, W, 128, t, dpr, g.panel === null);
  else text(ctx, `Закрыт: сначала победи босса мира «${WORLDS[wi - 1]?.name ?? ''}»`, W / 2, 124, 14, '#e6dfcf', { lw: 3.5, weight: 800, maxW: W - 24 });

  // --- закреплённый подвал: ряд кнопок и мастерская ---
  plate(ctx, 0, H - MAP_FOOT + 6, W, MAP_FOOT, 0, 'rgba(14,22,12,0.55)');
  if (g.panel === null) drawMapBar({ ctx, W, H, dpr, t }, g, H - MAP_FOOT + 14);
  {
    const bw = Math.min(300, W - 48);
    const bh = 56;
    const by = H - 92;
    const offer = shopHasOffer(g.save);
    button(ctx, W / 2, by + bh / 2, bw, bh, 'Мастерская бобра', '#f0a03a', '#a8661c', 1 + Math.sin(t * (offer ? 6 : 3)) * (offer ? 0.03 : 0.015), 21);
    if (offer) {
      // есть что купить — красный значок на кнопке
      const k = 1 + Math.sin(t * 7) * 0.12;
      ctx.beginPath();
      ctx.arc(W / 2 + bw / 2 - 8, by + 4, 13 * k, 0, Math.PI * 2);
      ctx.fillStyle = '#ff5a4a';
      ctx.fill();
      ctx.lineWidth = UI_LINE + 0.5;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
      text(ctx, '!', W / 2 + bw / 2 - 8, by + 5, 18, '#ffffff', { stroke: null, maxW: 16 });
    }
    if (g.panel === null) ui.shopBtn = { x: W / 2 - bw / 2, y: by, w: bw, h: bh };
  }
}

/** Значок на карточке бонуса: «+» — урон, «»» — темп, стрелки в стороны — охват, стрелка вперёд — дальность. */
function boostBadge(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, perk: BoostPerk): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = perk === 'heavy' ? '#ff5a6a' : perk === 'rapid' ? '#f0a020' : perk === 'ricochet' ? '#4aa3e0' : '#58ad5a';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.lineWidth = r * 0.3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  if (perk === 'heavy') {
    ctx.moveTo(x - r * 0.5, y);
    ctx.lineTo(x + r * 0.5, y);
    ctx.moveTo(x, y - r * 0.5);
    ctx.lineTo(x, y + r * 0.5);
  } else if (perk === 'range') {
    ctx.moveTo(x - r * 0.55, y);
    ctx.lineTo(x + r * 0.5, y);
    ctx.moveTo(x + r * 0.12, y - r * 0.38);
    ctx.lineTo(x + r * 0.55, y);
    ctx.lineTo(x + r * 0.12, y + r * 0.38);
  } else if (perk === 'ricochet') {
    ctx.moveTo(x - r * 0.55, y);
    ctx.lineTo(x + r * 0.55, y);
    for (const sx of [-1, 1]) {
      ctx.moveTo(x + sx * r * 0.25, y - r * 0.32);
      ctx.lineTo(x + sx * r * 0.55, y);
      ctx.lineTo(x + sx * r * 0.25, y + r * 0.32);
    }
  } else {
    for (const dx of [-r * 0.32, r * 0.22]) {
      ctx.moveTo(x + dx - r * 0.18, y - r * 0.42);
      ctx.lineTo(x + dx + r * 0.22, y);
      ctx.lineTo(x + dx - r * 0.18, y + r * 0.42);
    }
  }
  ctx.stroke();
}

function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number): string[] {
  const words = s.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const tryLine = cur ? cur + ' ' + w : w;
    if (ctx.measureText(tryLine).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else cur = tryLine;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Смешать цвет с белым (k=0 — исходный, 1 — белый). */
function tint(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * k));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, on: boolean): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fillStyle = on ? '#ffcc33' : '#e6d9bd';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = on ? COLORS.outline : '#c9b48a';
  ctx.stroke();
}

function drawChoice(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, W: number, H: number, dpr: number): void {
  const ch = g.choice;
  if (!ch) return;
  const t = ch.t;
  ctx.globalAlpha = Math.min(0.66, t * 3);
  ctx.fillStyle = '#0d140a';
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;
  const cw = Math.min(360, W - 24);
  const cardH = 112;
  const gap = 12;
  const total = ch.cards.length * cardH + (ch.cards.length - 1) * gap;
  const y0 = Math.max(150, H * 0.5 - total / 2);
  const title = ch.upgraded ? 'Оружие улучшено! Выбери бонус' : 'Выбери бонус';
  text(ctx, title, W / 2, y0 - 42, Math.min(28, W / 13), '#ffffff', { lw: 6 });
  if (isGame(g) && !ch.rerolled && t > 0.6 && adOffer(g.save, 'reroll').ok) {
    // «Другие бонусы»: один раз за выбор, за рекламу (у премиума сразу)
    const bw = Math.min(250, cw - 40);
    uiBtn({ ctx, W, H, dpr, t: g.time }, 'cards.reroll', { x: W / 2 - bw / 2, y: y0 + total + 14, w: bw, h: 40 }, 'Другие бонусы', g.save.premium ? 'free' : 'ad', () =>
      requestAd(g.save, 'reroll', () => {
        ch.cards = rollStationCards(g);
        ch.rerolled = true;
        ch.t = 0;
      }),
    );
  }
  ch.cards.forEach((id, i) => {
    const def = CARDS[id];
    const view = cardView(g, id, ch.station);
    const k = Math.max(0, Math.min(1, (t - i * 0.08) / 0.3));
    if (k <= 0) return;
    const s = easeOutBack(k);
    const x = W / 2;
    const y = y0 + i * (cardH + gap) + cardH / 2;
    const tileX = -cw / 2 + 10;
    const tile = 92;
    // фон плитки
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.roundRect(-cw / 2, -cardH / 2 + 5, cw, cardH, 18);
    ctx.fillStyle = '#c9b48a';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-cw / 2, -cardH / 2, cw, cardH, 18);
    ctx.fillStyle = '#fff6e0';
    ctx.fill();
    ctx.lineWidth = UI_LINE + 0.5;
    ctx.strokeStyle = def.power ? '#e0a020' : COLORS.outline;
    ctx.stroke();
    // окно с картинкой
    ctx.beginPath();
    ctx.roundRect(tileX, -tile / 2, tile, tile, 14);
    ctx.fillStyle = tint(def.color, view.art.kind === 'perk' ? 0.62 : 0.78);
    ctx.fill();
    ctx.lineWidth = UI_LINE + 0.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
    ctx.restore();
    // картинка (в экранных координатах)
    const ax = x + (tileX + tile / 2) * s;
    const size = 82 * s;
    if (view.art.kind === 'boost') {
      drawWeaponIcon(ctx, view.art.weapon, view.art.tier, ax, y - 2 * s, size * 0.9, dpr, g.time, g.hero.trim);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      boostBadge(ctx, ax + size * 0.34, y + size * 0.3, 12 * s, view.art.perk);
    } else if (view.art.kind === 'ally') drawAllyIcon(ctx, view.art.level, ax, y, size, dpr, g.time);
    else drawPerkIcon(ctx, view.art.id, ax, y, size * 0.95, dpr, g.time);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // тексты
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    const tx = tileX + tile + 14;
    const tw = cw / 2 - tx - 12;
    ctx.font = `700 14px ${FONT}`;
    const lines = wrap(ctx, view.desc, tw).slice(0, view.stars > 0 ? 2 : 3);
    // блок «название, звёзды, описание» по центру плитки
    const blockH = 22 + (view.stars > 0 ? 22 : 0) + lines.length * 18;
    let ty = -blockH / 2 + 11;
    text(ctx, view.title, tx, ty, 21, COLORS.outline, { align: 'left', stroke: null, maxW: tw });
    if (view.stars > 0) {
      ty += 22;
      for (let j = 0; j < 3; j++) star(ctx, tx + 9 + j * 20, ty, 8, j < view.stars);
    }
    ty += view.stars > 0 ? 21 : 22;
    lines.forEach((ln, j) => text(ctx, ln, tx, ty + j * 18, 14, '#6b4a2b', { align: 'left', stroke: null, weight: 700, maxW: tw }));
    if (def.power) {
      ctx.beginPath();
      ctx.roundRect(cw / 2 - 66, -cardH / 2 - 10, 56, 22, 11);
      ctx.fillStyle = '#ffd23f';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
      text(ctx, 'СИЛА', cw / 2 - 38, -cardH / 2 + 1, 12, COLORS.outline, { stroke: null, maxW: 46 });
    } else if (view.owned > 0) {
      ctx.beginPath();
      ctx.roundRect(cw / 2 - 66, -cardH / 2 - 10, 56, 22, 11);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
      text(ctx, `есть ×${view.owned}`, cw / 2 - 38, -cardH / 2 + 1, 11, COLORS.outline, { stroke: null, maxW: 46 });
    }
    pressTint(ctx, -cw / 2, -cardH / 2, cw, cardH, 18);
    ctx.restore();
    if (k >= 1) ui.cards[i] = { x: x - cw / 2, y: y - cardH / 2, w: cw, h: cardH };
  });
}

/** Бесконечный забег: сколько пройдено и рекорд. */
function drawMeters(ctx: CanvasRenderingContext2D, g: Game, W: number): void {
  const m = runMeters(g);
  const best = Math.max(g.save.stat.zenBest ?? 0, 0);
  // сколько метров до Поросли: её не видно за краем экрана, а она догоняет
  const gap = g.level.wall && g.wall.active ? Math.max(0, Math.floor((g.hero.u - g.wall.u) / (g.level.endless?.unitsPerMeter ?? 5))) : -1;
  const rows = (best > 0 ? 1 : 0) + (gap >= 0 ? 1 : 0);
  plate(ctx, W / 2 - 80, 64, 160, 36 + rows * 16, 16, 'rgba(30,22,14,0.8)');
  text(ctx, `${fmt(m)} м`, W / 2, 83, 22, m > best && best > 0 ? '#ffe14a' : '#ffffff', { lw: 5, maxW: 144 });
  let y = 103;
  if (best > 0) {
    text(ctx, m > best ? 'новый рекорд!' : `рекорд ${fmt(best)} м`, W / 2, y, 11.5, '#d9d2c0', { stroke: null, weight: 800, maxW: 144 });
    y += 16;
  }
  if (gap >= 0) text(ctx, `Поросль в ${fmt(gap)} м позади`, W / 2, y, 11.5, gap < 40 ? '#ff7a6a' : '#e6d9ff', { stroke: null, weight: 800, maxW: 144 });
}

function drawBossBar(ctx: CanvasRenderingContext2D, g: Game, W: number): void {
  const b = g.boss!;
  const bw = Math.min(W - 60, 300);
  const x0 = W / 2 - bw / 2;
  const y = 80;
  text(ctx, g.level.boss?.name ?? 'Босс', W / 2, y - 14, 15, b.enraged ? '#ff6a5a' : '#ffffff', { lw: 4, maxW: bw });
  ctx.beginPath();
  ctx.roundRect(x0 - 3, y - 2, bw + 6, 16, 8);
  ctx.fillStyle = 'rgba(30,22,14,0.85)';
  ctx.fill();
  const f = Math.max(0, b.hp / b.maxHp);
  ctx.beginPath();
  ctx.roundRect(x0, y + 1, Math.max(2, bw * f), 10, 5);
  ctx.fillStyle = b.enraged ? '#ff3b30' : '#e8463a';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(x0 + 2, y + 2, Math.max(0, bw * f - 4), 3);
  // отметка ярости на 50%
  ctx.fillStyle = '#ffd23f';
  ctx.fillRect(x0 + bw * 0.5 - 1, y - 1, 2, 14);
}

/** Полоса прогресса: где герой, где Поросль, станции, клады и сундук. */
function drawProgress(ctx: CanvasRenderingContext2D, g: Game, W: number): void {
  const L0 = g.level.start.u;
  const L1 = g.chest.u;
  const bw = Math.min(W - 60, 300);
  const x0 = W / 2 - bw / 2 - 6;
  const y = 72;
  const p = (u: number): number => x0 + Math.max(0, Math.min(1, (u - L0) / (L1 - L0))) * bw;
  ctx.beginPath();
  ctx.roundRect(x0 - 3, y - 6, bw + 6, 12, 6);
  ctx.fillStyle = 'rgba(30,22,14,0.78)';
  ctx.fill();
  // Поросль
  const wx = p(g.wall.u);
  if (wx > x0) {
    ctx.beginPath();
    ctx.roundRect(x0, y - 3, wx - x0, 6, 3);
    ctx.fillStyle = g.level.biome.wall.edge;
    ctx.fill();
  }
  for (const st of g.stations) {
    const sx = p(st.u);
    ctx.beginPath();
    ctx.moveTo(sx, y - 6);
    ctx.lineTo(sx + 5, y);
    ctx.lineTo(sx, y + 6);
    ctx.lineTo(sx - 5, y);
    ctx.closePath();
    ctx.fillStyle = st.bought ? '#7a7a6a' : COLORS.yellow;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = COLORS.outline;
    ctx.stroke();
  }
  for (const c of g.caches) {
    if (c.opened || c.lost) continue;
    const cx = p(c.u);
    ctx.beginPath();
    ctx.arc(cx, y, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffe680';
    ctx.fill();
  }
  coin(ctx, x0 + bw + 2, y, 8);
  // герой
  const hx = p(g.hero.u);
  ctx.beginPath();
  ctx.arc(hx, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#f4c430';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
}
