// Мастерская бобра: «Арсенал» (20 оружий — коллекция, открытие, прокачка, выбор) и «Бобёр» (здоровье, бег, заначка).
// Весь текст идёт через text() с maxW — правило «текст не выходит за края» (CLAUDE.md).
import { COLORS, FONT } from '../config';
import type { Game } from '../state';
import { RARITY_COLORS, RARITY_NAMES, TIERS, WEAPONS, WEAPON_IDS, WEAPON_MAX_LEVEL, WLV_DMG, WLV_RATE, tierName, trimRank, weaponUpCost, type WeaponId } from '../arsenal';
import { LEVEL_DMG, LEVEL_HP, UPGRADES, buyUpgrade, canUnlock, canUpgradeWeapon, equipWeapon, unlockWeapon, upgCost, upgradeWeapon, writeSave, xpNeed, type UpgId } from '../meta';
import { createHero } from '../entities/hero';
import { sfx } from '../audio';
import { fmt } from '../util';
import { drawHero } from './characters';
import { drawPerkIcon, drawWeaponIcon } from './icons';
import { PRESS_SINK, coin, drawFlat, groundEllipse, isPressed, plate, pressTint, text } from './util';
import type { Rect, UiRects } from './hud';

export type ShopTab = 'arsenal' | 'beaver';
export type ShopAct = 'unlock' | 'upgrade' | 'equip';

/** Состояние открытой мастерской (живёт в Game.shop). */
export interface ShopState {
  tab: ShopTab;
  /** оружие, выбранное в коллекции */
  sel: WeaponId;
  /** когда последний раз что-то купили (g.time) — для вспышки */
  boughtT: number;
  /** тестовая лазейка: быстрые тапы по счётчику монет */
  taps: number;
  tapT: number;
}

const COLS = 5;
const GAP = 6;
/** оружие в плитках коллекции показано на этой ступени — уже нарядное, но ещё узнаваемое */
const TILE_TIER = 2;
/** цвет силуэта закрытого оружия на плитке */
const LOCKED_INK = '#b3a283';
/** ТЕСТОВАЯ ЛАЗЕЙКА (убрать перед релизом): столько быстрых тапов по монетам дают CHEAT_COINS монет */
const CHEAT_TAPS = 7;
const CHEAT_COINS = 5000;

const inside = (r: Rect | null, x: number, y: number): boolean => !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function wrap(ctx: CanvasRenderingContext2D, s: string, maxW: number, size: number, weight: number): string[] {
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

type BtnMode = 'go' | 'poor' | 'off' | 'on' | 'pick';
const BTN: Record<BtnMode, { fill: string; shade: string; ink: string; stroke: boolean }> = {
  go: { fill: '#58c25a', shade: '#2f7a32', ink: '#ffffff', stroke: true },
  pick: { fill: '#f0a03a', shade: '#a8661c', ink: '#ffffff', stroke: true },
  poor: { fill: '#e0d2b2', shade: '#b9a885', ink: '#8a7a62', stroke: false },
  off: { fill: '#d3ccbb', shade: '#aaa290', ink: '#8a8272', stroke: false },
  on: { fill: '#cfe8b8', shade: '#9cc082', ink: '#3f7a32', stroke: false },
};

/** Кнопка действия: подпись и (если есть) цена с монеткой. */
function actBtn(ctx: CanvasRenderingContext2D, r: Rect, label: string, cost: number | null, mode: BtnMode, pulse: number): void {
  const c = BTN[mode];
  // неактивные кнопки («Максимум», «В лапах») не нажимаются
  const down = mode !== 'off' && mode !== 'on' && isPressed(ctx, r.x, r.y, r.w, r.h + 4);
  ctx.save();
  ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
  if (down) ctx.translate(0, PRESS_SINK);
  else ctx.scale(pulse, pulse);
  ctx.beginPath();
  ctx.roundRect(-r.w / 2, -r.h / 2 + (down ? 4 - PRESS_SINK : 4), r.w, r.h, 14);
  ctx.fillStyle = c.shade;
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-r.w / 2, -r.h / 2, r.w, r.h, 14);
  ctx.fillStyle = c.fill;
  ctx.fill();
  if (down) {
    ctx.fillStyle = 'rgba(20,12,4,0.16)';
    ctx.fill();
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  const o = c.stroke ? { lw: 4, maxW: r.w - 16 } : { stroke: null, maxW: r.w - 16 };
  if (cost === null) text(ctx, label, 0, 1, 17, c.ink, o);
  else {
    text(ctx, label, 0, -9, 14, c.ink, o);
    const s = fmt(cost);
    ctx.font = `900 16px ${FONT}`;
    const tw = Math.min(r.w - 44, ctx.measureText(s).width);
    coin(ctx, -tw / 2 - 6, 11, 8);
    text(ctx, s, -tw / 2 + 8, 12, 16, c.ink, { ...o, align: 'left', maxW: r.w - 44 });
  }
  ctx.restore();
}

function lock(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.lineWidth = 2.4 * s;
  ctx.strokeStyle = '#6b5a44';
  ctx.beginPath();
  ctx.arc(x, y - 3 * s, 4.2 * s, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x - 6.5 * s, y - 3 * s, 13 * s, 10 * s, 2.5 * s);
  ctx.fillStyle = '#8a7a62';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
}

/** Нарисовать мастерскую поверх карты мира и заполнить зоны нажатия. */
export function drawShop(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, W: number, H: number, dpr: number): void {
  const sv = g.save;
  const st = g.shop;
  const t = g.time;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = 'rgba(10,14,8,0.66)';
  ctx.fillRect(0, 0, W, H);

  const cw = Math.min(384, W - 14);
  // сверху остаётся место под кнопку звука
  const TOP = 62;
  const ch = Math.min(H - TOP - 8, 716);
  const x0 = W / 2 - cw / 2;
  const y0 = Math.max(TOP, H / 2 - ch / 2);
  ctx.beginPath();
  ctx.roundRect(x0, y0, cw, ch, 22);
  ctx.fillStyle = '#fff6e0';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();

  // шапка: название и монеты
  const coinsW = 112;
  text(ctx, 'Мастерская бобра', x0 + 16, y0 + 28, 21, COLORS.outline, { align: 'left', stroke: null, maxW: cw - coinsW - 40 });
  const cr: Rect = { x: x0 + cw - coinsW - 12, y: y0 + 11, w: coinsW, h: 34 };
  plate(ctx, cr.x, cr.y, cr.w, cr.h, 17, 'rgba(30,22,14,0.88)');
  coin(ctx, cr.x + 18, cr.y + 17, 11);
  text(ctx, fmt(sv.coins), cr.x + 34, cr.y + 18, 18, '#ffe14a', { align: 'left', lw: 4, maxW: coinsW - 42 });
  ui.shopCoins = cr;

  // вкладки
  const tabY = y0 + 54;
  const tabW = (cw - 24 - GAP) / 2;
  (['arsenal', 'beaver'] as ShopTab[]).forEach((id, i) => {
    const r: Rect = { x: x0 + 12 + i * (tabW + GAP), y: tabY, w: tabW, h: 34 };
    const on = st.tab === id;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 12);
    ctx.fillStyle = on ? '#f0a03a' : '#ecdcb8';
    ctx.fill();
    if (on) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
    }
    text(ctx, id === 'arsenal' ? 'Арсенал' : 'Бобёр', r.x + r.w / 2, r.y + r.h / 2 + 1, 16, on ? '#ffffff' : '#8a6a3b', on ? { lw: 4, maxW: r.w - 16 } : { stroke: null, maxW: r.w - 16 });
    pressTint(ctx, r.x, r.y, r.w, r.h, 12);
    ui.shopTabs.push({ r, id });
  });

  const top = tabY + 44;
  const closeH = 48;
  const bottom = y0 + ch - closeH - 14;
  if (st.tab === 'arsenal') drawArsenal(ctx, g, ui, x0, top, cw, bottom - top, dpr);
  else drawBeaver(ctx, g, ui, x0, top, cw, dpr);

  const bw = cw - 60;
  const br: Rect = { x: W / 2 - bw / 2, y: bottom + 6, w: bw, h: closeH };
  actBtn(ctx, br, 'Готово', null, 'go', 1);
  ui.shopClose = br;

  // вспышка после покупки
  const flash = 1 - (t - st.boughtT) / 0.35;
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${0.35 * flash})`;
    ctx.beginPath();
    ctx.roundRect(x0, y0, cw, ch, 22);
    ctx.fill();
  }
}

function drawArsenal(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, x0: number, top: number, cw: number, availH: number, dpr: number): void {
  const sv = g.save;
  const st = g.shop;
  const t = g.time;
  const def = WEAPONS[st.sel];
  const lvl = sv.wlv[st.sel];
  const owned = lvl > 0;
  const inner = cw - 24;
  const px = x0 + 12;

  // --- сцена: сверху бобёр с оружием и название справа от дула, ниже во всю ширину — шутка и что оно делает ---
  // на низких экранах сцена ниже, чтобы коллекция поместилась целиком
  const stageH = availH < 480 ? 162 : 186;
  const bandH = 112;
  ctx.beginPath();
  ctx.roundRect(px, top, inner, stageH, 16);
  ctx.fillStyle = '#e3f0cf';
  ctx.fill();
  const bx = px + 56;
  const by = top + bandH - 14;
  groundEllipse(ctx, bx, by, 44);
  ctx.fillStyle = '#b6d896';
  ctx.fill();
  // самое длинное оружие на старшей ступени дотягивается до TEXT_X — название начинается правее
  const TEXT_X = 196;
  const tier = Math.floor(t / 1.5) % TIERS;
  if (owned) {
    const h = createHero(g.level, st.sel, trimRank(lvl));
    h.level = tier;
    h.aimX = 1;
    h.aimY = -0.1;
    h.spin = t * 6;
    const ph = t % 1.1;
    if (ph < 0.1) {
      h.recoil = 1 - ph / 0.1;
      h.flashT = 0.05 * (1 - ph / 0.1);
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, top, TEXT_X - 6, bandH + 6);
    ctx.clip();
    drawHero(ctx, h, bx - 8, by, 1.5, dpr, t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.restore();
    // ступени, которые оружие проходит на уровне
    for (let i = 0; i < TIERS; i++) {
      ctx.beginPath();
      ctx.arc(bx - 18 + i * 12, top + bandH + 1, i === tier ? 4 : 2.6, 0, Math.PI * 2);
      ctx.fillStyle = i === tier ? def.colors[i] : '#a9c48c';
      ctx.fill();
      if (i === tier) {
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = COLORS.outline;
        ctx.stroke();
      }
    }
  } else {
    // закрытое оружие — интрига: только силуэт и знак вопроса, вид и ступени откроются после покупки
    const sw = TEXT_X - 30;
    const cy = top + bandH / 2 + 4;
    drawFlat(ctx, dpr, { x: px + 8, y: top + 6, w: sw + 8, h: bandH - 4 }, 1, (c, ox, oy) => drawWeaponIcon(c, st.sel, 0, px + 12 + sw / 2 - ox, cy - oy, sw, dpr, 0, 0), '#9fb48a');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bob = Math.sin(t * 2.4) * 2;
    text(ctx, '?', px + 12 + sw / 2, cy + bob, 44, '#ffffff', { lw: 7, maxW: 60 });
  }

  const tx = px + TEXT_X;
  const tw = inner - TEXT_X - 10;
  // редкость
  ctx.font = `800 11px ${FONT}`;
  const rn = RARITY_NAMES[def.rarity];
  const rw = Math.min(tw, ctx.measureText(rn).width + 16);
  plate(ctx, tx, top + 12, rw, 18, 9, RARITY_COLORS[def.rarity]);
  text(ctx, rn, tx + rw / 2, top + 21.5, 11, '#ffffff', { stroke: null, weight: 800, maxW: rw - 8 });
  // название — до двух строк
  const nameLines = wrap(ctx, def.name, tw, 15.5, 900).slice(0, 2);
  nameLines.forEach((ln, i) => text(ctx, ln, tx, top + 46 + i * 18, 15.5, COLORS.outline, { align: 'left', stroke: null, maxW: tw }));
  if (owned) {
    text(ctx, tierName(def, tier), tx, top + 46 + nameLines.length * 18, 11.5, '#8a6a3b', { align: 'left', stroke: null, weight: 800, maxW: tw });
    text(ctx, 'так растёт на уровне', tx, top + 60 + nameLines.length * 18, 10, '#9aa888', { align: 'left', stroke: null, weight: 700, maxW: tw });
  } else text(ctx, 'вид откроется после покупки', tx, top + 46 + nameLines.length * 18, 10.5, '#9aa888', { align: 'left', stroke: null, weight: 700, maxW: tw });

  // шутка и «что делает» делят низ сцены: описание действия всегда помещается целиком
  const fx = px + 12;
  const fw = inner - 24;
  const how = wrap(ctx, def.how, fw, 11.5, 900).slice(0, 2);
  const howY = top + stageH - 7 - 13 * how.length;
  // шутку не обрезаем: если не влезает по высоте — уменьшаем шрифт
  const jokeTop = top + bandH + 12;
  const room = howY - jokeTop;
  let js = 11.5;
  let joke = wrap(ctx, def.joke, fw, js, 700);
  while (joke.length * (js + 2.5) > room && js > 8) {
    js -= 0.5;
    joke = wrap(ctx, def.joke, fw, js, 700);
  }
  joke.forEach((ln, i) => text(ctx, ln, fx, jokeTop + 6 + i * (js + 2.5), js, '#6b4a2b', { align: 'left', stroke: null, weight: 700, maxW: fw }));
  how.forEach((ln, i) => text(ctx, ln, fx, howY + 6 + i * 13, 11.5, '#2f6a32', { align: 'left', stroke: null, maxW: fw }));

  // --- прокачка и кнопки ---
  let yb = top + stageH + 8;
  if (owned) {
    for (let j = 0; j < WEAPON_MAX_LEVEL; j++) {
      ctx.beginPath();
      ctx.roundRect(px + j * 13, yb + 2, 10, 7, 2.5);
      ctx.fillStyle = j < lvl ? (j >= 9 ? '#f0a020' : j >= 5 ? '#ffd23f' : j >= 2 ? '#c98a4a' : '#58ad5a') : '#dccba6';
      ctx.fill();
    }
    text(ctx, `Ур. ${lvl}: +${Math.round(WLV_DMG * 100 * (lvl - 1))}% урона, +${Math.round(WLV_RATE * 100 * (lvl - 1))}% темпа`, px + 136, yb + 6, 11.5, '#6b4a2b', { align: 'left', stroke: null, weight: 800, maxW: inner - 136 });
  } else {
    const need = sv.level < def.needLevel;
    text(ctx, need ? `Откроется с ${def.needLevel} уровня бобра (сейчас ${sv.level})` : 'Можно открыть — и сразу в бой', px, yb + 6, 11.5, need ? '#a05a3a' : '#2f6a32', { align: 'left', stroke: null, weight: 800, maxW: inner });
  }
  yb += 18;
  const bh = 50;
  const pulse = 1 + Math.sin(t * 6) * 0.02;
  if (owned) {
    const half = (inner - GAP) / 2;
    const r1: Rect = { x: px, y: yb, w: half, h: bh };
    const r2: Rect = { x: px + half + GAP, y: yb, w: half, h: bh };
    if (lvl >= WEAPON_MAX_LEVEL) actBtn(ctx, r1, 'Максимум', null, 'off', 1);
    else {
      const can = canUpgradeWeapon(sv, st.sel);
      actBtn(ctx, r1, 'Улучшить', weaponUpCost(def, lvl), can ? 'go' : 'poor', can ? pulse : 1);
      ui.shopActs.push({ r: r1, act: 'upgrade' });
    }
    if (sv.weapon === st.sel) actBtn(ctx, r2, 'В лапах', null, 'on', 1);
    else {
      actBtn(ctx, r2, 'Взять', null, 'pick', pulse);
      ui.shopActs.push({ r: r2, act: 'equip' });
    }
  } else {
    const r: Rect = { x: px, y: yb, w: inner, h: bh };
    const can = canUnlock(sv, st.sel);
    actBtn(ctx, r, sv.level < def.needLevel ? 'Рано: подрасти, бобёр' : 'Открыть', def.price, can ? 'go' : sv.level < def.needLevel ? 'off' : 'poor', can ? pulse : 1);
    if (can) ui.shopActs.push({ r, act: 'unlock' });
  }

  // --- коллекция ---
  let yg = yb + bh + 12;
  const have = WEAPON_IDS.filter((id) => sv.wlv[id] > 0).length;
  text(ctx, `Коллекция: ${have} из ${WEAPON_IDS.length}`, px, yg + 6, 12.5, COLORS.outline, { align: 'left', stroke: null, maxW: 150 });
  const barX = px + 156;
  const barW = inner - 156;
  plate(ctx, barX, yg + 1, barW, 10, 5, '#dccba6');
  plate(ctx, barX, yg + 1, Math.max(8, (barW * have) / WEAPON_IDS.length), 10, 5, '#58ad5a');
  yg += 20;
  const rows = Math.ceil(WEAPON_IDS.length / COLS);
  const tileW = (inner - GAP * (COLS - 1)) / COLS;
  const tileH = Math.max(40, Math.min(tileW, (top + availH - yg - GAP * (rows - 1)) / rows));
  WEAPON_IDS.forEach((id, i) => {
    const w = WEAPONS[id];
    const r: Rect = { x: px + (i % COLS) * (tileW + GAP), y: yg + Math.floor(i / COLS) * (tileH + GAP), w: tileW, h: tileH };
    const wl = sv.wlv[id];
    const sel = id === st.sel;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, 11);
    ctx.fillStyle = wl > 0 ? '#f6e8c8' : '#e6d9bc';
    ctx.fill();
    ctx.lineWidth = sel ? 4 : 2.5;
    ctx.strokeStyle = sel ? '#f0a020' : RARITY_COLORS[w.rarity];
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 9);
    ctx.clip();
    const isz = Math.min(r.w, r.h * 1.25) - 8;
    if (wl > 0) drawWeaponIcon(ctx, id, TILE_TIER, r.x + r.w / 2, r.y + r.h / 2 + 1, isz, dpr, t, trimRank(wl));
    else {
      // закрытое оружие — ровный силуэт (рисунок сведён в один слой и залит цветом)
      drawFlat(ctx, dpr, { x: r.x + 2, y: r.y + 2, w: r.w - 4, h: r.h - 4 }, 1, (c, ox, oy) => drawWeaponIcon(c, id, TILE_TIER, r.x + r.w / 2 - ox, r.y + r.h / 2 + 1 - oy, isz, dpr, 0, 0), LOCKED_INK);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.restore();
    if (wl > 0) {
      // уровень оружия и отметка «в лапах»
      ctx.beginPath();
      ctx.arc(r.x + r.w - 10, r.y + r.h - 10, 8, 0, Math.PI * 2);
      ctx.fillStyle = '#a8693a';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f4c430';
      ctx.stroke();
      text(ctx, String(wl), r.x + r.w - 10, r.y + r.h - 9.5, 10.5, '#ffffff', { lw: 2.5, maxW: 13 });
      if (sv.weapon === id) {
        ctx.beginPath();
        ctx.arc(r.x + 10, r.y + 10, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#58c25a';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = COLORS.outline;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r.x + 6.5, r.y + 10);
        ctx.lineTo(r.x + 9.2, r.y + 12.8);
        ctx.lineTo(r.x + 13.6, r.y + 7.4);
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
      }
    } else {
      lock(ctx, r.x + r.w - 12, r.y + r.h - 11, 0.8);
      if (canUnlock(sv, id)) badge(ctx, r.x + r.w - 9, r.y + 9, t);
    }
    pressTint(ctx, r.x, r.y, r.w, r.h, 11);
    ui.shopWeapons.push({ r, id });
  });
}

/** Зелёный значок «можно купить». */
function badge(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const k = 1 + Math.sin(t * 7) * 0.12;
  ctx.beginPath();
  ctx.arc(x, y, 7 * k, 0, Math.PI * 2);
  ctx.fillStyle = '#ff5a4a';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  text(ctx, '!', x, y + 0.5, 11, '#ffffff', { stroke: null, maxW: 10 });
}

function drawBeaver(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, x0: number, top: number, cw: number, dpr: number): void {
  const sv = g.save;
  const t = g.time;
  const inner = cw - 24;
  const px = x0 + 12;
  // уровень бобра: растёт сам от опыта
  const headH = 96;
  ctx.beginPath();
  ctx.roundRect(px, top, inner, headH, 16);
  ctx.fillStyle = '#e3f0cf';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(px + 44, top + 44, 30, 0, Math.PI * 2);
  ctx.fillStyle = '#a8693a';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#f4c430';
  ctx.stroke();
  text(ctx, String(sv.level), px + 44, top + 45, 30, '#ffffff', { lw: 5, maxW: 48 });
  const tx = px + 88;
  const tw = inner - 98;
  text(ctx, `Уровень бобра ${sv.level}`, tx, top + 20, 17, COLORS.outline, { align: 'left', stroke: null, maxW: tw });
  const f = Math.max(0, Math.min(1, sv.xp / xpNeed(sv.level)));
  plate(ctx, tx, top + 34, tw, 12, 6, '#c9dcae');
  plate(ctx, tx, top + 34, Math.max(10, tw * f), 12, 6, '#58ad5a');
  text(ctx, `опыт ${sv.xp} из ${xpNeed(sv.level)}`, tx, top + 59, 11.5, '#6b4a2b', { align: 'left', stroke: null, weight: 700, maxW: tw });
  text(ctx, `Сейчас: +${LEVEL_HP * (sv.level - 1)} здоровья, +${Math.round(LEVEL_DMG * 100 * (sv.level - 1))}% урона любым оружием`, tx, top + 76, 11.5, '#2f6a32', { align: 'left', stroke: null, maxW: tw });

  const rowH = 74;
  UPGRADES.forEach((u, i) => {
    const y = top + headH + 10 + i * rowH;
    const lvl = sv.upg[u.id];
    const maxed = lvl >= u.max;
    const cost = upgCost(u, lvl);
    const can = !maxed && sv.coins >= cost;
    ctx.beginPath();
    ctx.roundRect(px, y, inner, rowH - 8, 14);
    ctx.fillStyle = '#f6e8c8';
    ctx.fill();
    drawPerkIcon(ctx, u.icon, px + 34, y + (rowH - 8) / 2, 44, dpr, t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bw = 92;
    const lx = px + 66;
    const lw = inner - 66 - bw - 16;
    text(ctx, u.name, lx, y + 20, 17, COLORS.outline, { align: 'left', stroke: null, maxW: lw });
    text(ctx, lvl > 0 ? u.effect(lvl) : 'ещё не куплено', lx, y + 41, 13, '#6b4a2b', { align: 'left', stroke: null, weight: 700, maxW: lw });
    for (let j = 0; j < u.max; j++) {
      ctx.beginPath();
      ctx.roundRect(lx + j * 11, y + 53, 8, 5, 2);
      ctx.fillStyle = j < lvl ? '#58ad5a' : '#d9c9a8';
      ctx.fill();
    }
    const r: Rect = { x: px + inner - bw - 8, y: y + (rowH - 8 - 46) / 2 - 2, w: bw, h: 46 };
    if (maxed) actBtn(ctx, r, 'Максимум', null, 'off', 1);
    else {
      actBtn(ctx, r, 'Купить', cost, can ? 'go' : 'poor', 1);
      ui.shopRows.push({ r, id: u.id });
    }
  });
}

/** Тап по открытой мастерской. Возвращает true, если мастерскую закрыли. */
export function shopTap(g: Game, ui: UiRects, x: number, y: number): boolean {
  const sv = g.save;
  const st = g.shop;
  const bought = (ok: boolean): void => {
    if (!ok) return;
    st.boughtT = g.time;
    sfx.purchase();
  };
  if (inside(ui.shopClose, x, y)) {
    g.panel = null;
    return true;
  }
  if (inside(ui.shopCoins, x, y)) {
    // ТЕСТОВАЯ ЛАЗЕЙКА (убрать перед релизом): 7 быстрых тапов по монетам
    st.taps = g.time - st.tapT < 0.6 ? st.taps + 1 : 1;
    st.tapT = g.time;
    if (st.taps >= CHEAT_TAPS) {
      st.taps = 0;
      sv.coins += CHEAT_COINS;
      writeSave(sv);
      bought(true);
    }
    return false;
  }
  for (const tab of ui.shopTabs) {
    if (inside(tab.r, x, y) && st.tab !== tab.id) {
      st.tab = tab.id;
      sfx.card();
      return false;
    }
  }
  for (const a of ui.shopActs) {
    if (!inside(a.r, x, y)) continue;
    if (a.act === 'unlock') bought(unlockWeapon(sv, st.sel));
    else if (a.act === 'upgrade') bought(upgradeWeapon(sv, st.sel));
    else if (equipWeapon(sv, st.sel)) sfx.card();
    return false;
  }
  for (const w of ui.shopWeapons) {
    if (inside(w.r, x, y)) {
      if (st.sel !== w.id) sfx.card();
      st.sel = w.id;
      return false;
    }
  }
  for (const row of ui.shopRows) {
    if (inside(row.r, x, y)) {
      bought(buyUpgrade(sv, row.id as UpgId));
      return false;
    }
  }
  return false;
}
