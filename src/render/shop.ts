// Мастерская бобра: «Арсенал» (20 оружий — коллекция, открытие, прокачка, выбор), «Бобёр» (здоровье, бег, заначка)
// и «Примочки» (13 вещей по трём слотам — купить, примерить, надеть).
// Весь текст идёт через text() с maxW — правило «текст не выходит за края» (CLAUDE.md).
// Вкладка «Примочки» ставит зоны нажатия через zone()/uiBtn() (src/ui/kit.ts); старые вкладки — через UiRects.
import { COLORS, FONT } from '../config';
import type { Game } from '../state';
import { RARITY_COLORS, RARITY_NAMES, GRADE_FROM, GRADE_NAMES, LOOK_NEW, WEAPONS, WEAPON_IDS, WEAPON_MAX_LEVEL, tierName, toNextGrade, trimRank, weaponLook, weaponStats, weaponUpCost, type WeaponDef, type WeaponId } from '../arsenal';
import { LEVEL_DMG, LEVEL_HP, UPGRADES, assembleWeapon, buyUpgrade, canUnlock, canUnlockEarly, canUpgradeWeapon, earlyPrice, equipWeapon, unlockEarly, unlockWeapon, upgCost, upgradeWeapon, xpNeed, type UpgId, shopOffers, weaponOffer } from '../meta';
import { createHero } from '../entities/hero';
import { eventLeft, trialWeapon, weaponUsable } from '../economy/events';
import { fmtLeft } from '../time';
import { GADGETS, GADGET_BY_ID, GADGET_SLOTS, SLOT_NAMES, type GadgetDef } from '../content/gadgets';
import { buyGadget, canBuyGadget, equipGadget, ownsGadget, unequipGadget, wearsGadget } from '../economy/gear';
import { actBtn, amberIcon, currencyPlate, uiBtn, zone, type Frame } from '../ui/kit';
import { grant } from '../economy/wallet';
import { openPanel } from '../ui/panels';
import { sfx } from '../audio';
import { fmt, plural } from '../util';
import { drawHero } from './characters';
import { drawGadgetIcon, gadgetIconSize } from './gadgets';
import { drawPerkIcon, drawWeaponIcon } from './icons';
import { coin, ctaPulse, mix, panelBody, plate, pressTint, solidTile, text, UI_LINE, UI_TEXT_LW } from './util';
import { drawSilhouette, drawSolid, pedestal } from './solid';
import { blueprintIcon } from './blueprint';
import { BP_UNLOCK, bpHave, bpNeed, canAssemble } from '../economy/blueprints';
import { rays, sparkle } from '../ui/fx';
import type { Rect, UiRects } from './hud';

export type ShopTab = 'arsenal' | 'beaver' | 'gear';
const TAB_NAMES: Record<ShopTab, string> = { arsenal: 'Арсенал', beaver: 'Бобёр', gear: 'Примочки' };
export type ShopAct = 'unlock' | 'early' | 'store' | 'upgrade' | 'equip' | 'assemble';

/** Состояние открытой мастерской (живёт в Game.shop). */
export interface ShopState {
  tab: ShopTab;
  /** оружие, выбранное в коллекции */
  sel: WeaponId;
  /** примочка, выбранная на вкладке «Примочки» (пока не выбрана — первая надетая) */
  gsel?: string;
  /** когда последний раз что-то купили (g.time) — для вспышки */
  boughtT: number;
  /** тестовая лазейка: быстрые тапы по счётчику монет */
  taps: number;
  tapT: number;
}

const COLS = 5;
const GAP = 6;
/** цвет силуэта закрытого оружия на плитке */
const LOCKED_INK = '#b3a283';
/** Тестовая лазейка, только на dev-сервере и в тестовой сборке (__DEV_HOOK__): столько быстрых тапов по монетам дают CHEAT_COINS монет */
const CHEAT_TAPS = 7;
const CHEAT_COINS = 5000;
/** редкость примочки: «примочка» — она */
const GADGET_RARITY = ['Обычная', 'Редкая', 'Эпическая', 'Легендарная'] as const;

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

/** Нарисовать мастерскую поверх карты мира и заполнить зоны нажатия. */
/**
 * Открыть мастерскую. Если есть что купить, она открывается сразу на этом: игрок пришёл по красному значку
 * и должен увидеть, о чём он. Порядок: новое оружие → оружие в лапах → прочее оружие → бобёр → примочки.
 */
export function openShop(g: Game): void {
  const sv = g.save;
  const st = g.shop;
  const o = shopOffers(sv);
  g.panel = 'shop';
  st.sel = sv.weapon;
  const fresh = o.arsenal.find((id) => sv.wlv[id] === 0);
  if (fresh || o.arsenal.length) {
    st.tab = 'arsenal';
    st.sel = fresh ?? (o.arsenal.includes(sv.weapon) ? sv.weapon : o.arsenal[0]);
  } else if (o.beaver.length) st.tab = 'beaver';
  else if (o.gear.length) {
    st.tab = 'gear';
    st.gsel = o.gear[0];
  }
}

export function drawShop(ctx: CanvasRenderingContext2D, g: Game, ui: UiRects, W: number, H: number, dpr: number): void {
  const sv = g.save;
  const st = g.shop;
  const t = g.time;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const cw = Math.min(384, W - 14);
  // сверху остаётся место под кнопку звука
  const TOP = 62;
  const ch = Math.min(H - TOP - 8, 716);
  const x0 = W / 2 - cw / 2;
  const y0 = Math.max(TOP, H / 2 - ch / 2);
  panelBody(ctx, x0, y0, cw, ch, 22);

  // шапка: название, монеты и янтарь (часть примочек продаётся за янтарь); плашки по ширине числа
  ctx.font = `900 16px ${FONT}`;
  const plateW = (n: number): number => Math.max(64, 42 + ctx.measureText(fmt(n)).width);
  const ar = currencyPlate(ctx, 'amber', sv.amber, x0 + cw - 12, y0 + 13, plateW(sv.amber));
  const cr = currencyPlate(ctx, 'coins', sv.coins, ar.x - 6, y0 + 13, plateW(sv.coins));
  ui.shopCoins = cr;
  text(ctx, 'Мастерская бобра', x0 + 16, y0 + 28, 21, COLORS.outline, { align: 'left', stroke: null, maxW: cr.x - x0 - 24 });

  // вкладки
  const tabY = y0 + 54;
  const tabs = Object.keys(TAB_NAMES) as ShopTab[];
  const offers = shopOffers(sv);
  const tabW = (cw - 24 - GAP * (tabs.length - 1)) / tabs.length;
  tabs.forEach((id, i) => {
    const r: Rect = { x: x0 + 12 + i * (tabW + GAP), y: tabY, w: tabW, h: 34 };
    const on = st.tab === id;
    if (on) {
      solidTile(ctx, r.x, r.y, r.w, r.h, 12, '#f0a03a');
      ctx.lineWidth = UI_LINE;
      ctx.strokeStyle = COLORS.outline;
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(r.x + 4, r.y + 3, r.w - 8, r.h * 0.42, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 12);
      const tg = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
      tg.addColorStop(0, '#e2d0a6');
      tg.addColorStop(1, '#efe0bd');
      ctx.fillStyle = tg;
      ctx.fill();
    }
    text(ctx, TAB_NAMES[id], r.x + r.w / 2, r.y + r.h / 2 + 1, 16, on ? '#ffffff' : '#8a6a3b', on ? { lw: UI_TEXT_LW, maxW: r.w - 16 } : { stroke: null, maxW: r.w - 16 });
    // на вкладке, где есть что купить, — тот же красный значок, что на кнопке мастерской
    if (offers[id].length) badge(ctx, r.x + r.w - 7, r.y + 5, t);
    pressTint(ctx, r.x, r.y, r.w, r.h, 12);
    ui.shopTabs.push({ r, id });
  });

  const top = tabY + 44;
  const closeH = 48;
  const bottom = y0 + ch - closeH - 14;
  if (st.tab === 'arsenal') drawArsenal(ctx, g, ui, x0, top, cw, bottom - top, dpr);
  else if (st.tab === 'gear') drawGearTab({ ctx, W, H, dpr, t }, g, x0, top, cw, bottom - top);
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
  // оружие недели: не открыто, но его дают подержать — вид показываем, в бой пускаем
  const trial = !owned && trialWeapon(sv) === st.sel;
  const inner = cw - 24;
  const px = x0 + 12;

  // --- сцена: слева бобёр с оружием в лапах, справа само оружие — крупно, объёмное, на постаменте;
  //     ниже название, ступень и отделка, шутка и что оно делает ---
  // на низких экранах сцена ниже, чтобы коллекция поместилась целиком
  const low = availH < 500;
  const bandH = low ? 90 : 118;
  // на низком экране шутка не помещается и выпадает (stageJoke), остаются название, грейд и «что делает»
  const stageH = bandH + (low ? 64 : 100);
  ctx.beginPath();
  ctx.roundRect(px, top, inner, stageH, 16);
  const bg = ctx.createLinearGradient(0, top, 0, top + stageH);
  bg.addColorStop(0, '#d3e8bb');
  bg.addColorStop(0.62, '#e6f2d4');
  bg.addColorStop(1, '#e6f2d4');
  ctx.fillStyle = bg;
  ctx.fill();
  const shown = owned || trial;
  // облик — тот, до которого оружие прокачано (у оружия недели — первый)
  const look = weaponLook(lvl);
  const BEAVER_W = 128;
  // витрина оружия: справа от бобра; у закрытого оружия бобра нет, витрина по центру
  const sx0 = shown ? px + BEAVER_W : px + 8;
  const sw = px + inner - 8 - sx0;
  const scx = sx0 + sw / 2;
  const scy = top + bandH * 0.42;
  const rarity = RARITY_COLORS[def.rarity];
  // постамент у всего оружия один и тот же — небольшая подставка под предметом. Редкость показывает свет
  // за оружием, а не цвет подставки: цветной диск читался как случайное «блюдо» на фоне.
  pedestal(ctx, scx, top + bandH - 17, Math.min(sw * 0.3, 60), '#efe2bf', '#bfa775');
  const iw = Math.min(sw - 14, 178);
  const ih = bandH - 34;
  const span = Math.min(iw - 8, ih * 2.1);
  if (shown) {
    pedestal(ctx, px + 58, top + bandH - 18, 44, '#cfe6b0', '#98bb78');
    const h = createHero(g.level, st.sel, trimRank(lvl));
    h.gear = { ...sv.gear };
    h.look = look;
    h.aimX = 1;
    h.aimY = -0.1;
    h.spin = t * 6;
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, top, BEAVER_W + 6, bandH + 2);
    ctx.clip();
    drawHero(ctx, h, px + 50, top + bandH - 20, low ? 1.05 : 1.3, dpr, t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.restore();
    // редкость видно сразу — по лучам за оружием: у обычного их нет, дальше всё ярче и шире, у легендарного ещё и искры
    if (def.rarity > 0) {
      const rgb = ['', '74,163,224', '176,107,224', '255,190,60'][def.rarity];
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx0, top + 2, sw + 6, bandH - 2);
      ctx.clip();
      rays(ctx, scx, scy, [0, 88, 106, 124][def.rarity], t, rgb, [0, 0.36, 0.48, 0.62][def.rarity]);
      ctx.restore();
    }
    // оружие в том облике, до которого оно прокачано; поворачивается под светом
    drawSolid(ctx, dpr, `weapon:${st.sel}:${look}`, scx, scy, iw, ih, (c, w, hh) => drawWeaponIcon(c, st.sel, look, w / 2, hh / 2, span, dpr, 0, look), t, { turn: 0.6, depth: 6 });
    if (def.rarity === 3) {
      [[-62, -26, 7], [58, -34, 6], [70, 14, 5], [-48, 22, 5]].forEach(([dx, dy, r], i) => sparkle(ctx, scx + dx, scy + dy, r, Math.max(0, Math.sin(t * 3 + i * 1.7)), '#fff4c2'));
    }
  } else {
    // закрытое оружие — интрига: только силуэт и знак вопроса, вид откроется после покупки
    drawSilhouette(ctx, dpr, `weapon:${st.sel}`, scx, scy, iw, ih, (c, w, hh) => drawWeaponIcon(c, st.sel, LOOK_NEW, w / 2, hh / 2, span, dpr, 0, 0), '#9fb48a');
    text(ctx, '?', scx, scy + Math.sin(t * 2.4) * 2, 44, '#ffffff', { lw: 7, maxW: 60 });
  }
  // редкость — ярлык в углу сцены
  {
    const label = RARITY_NAMES[def.rarity];
    ctx.font = `800 11px ${FONT}`;
    const rw = ctx.measureText(label).width + 16;
    plate(ctx, px + inner - rw - 8, top + 8, rw, 18, 9, rarity);
    text(ctx, label, px + inner - rw / 2 - 8, top + 17.5, 11, '#ffffff', { stroke: null, weight: 800, maxW: rw - 8 });
  }
  // название, под ним — ступень и отделка
  const ny = top + bandH + 15;
  text(ctx, def.name, px + 12, ny, 16.5, COLORS.outline, { align: 'left', stroke: null, maxW: inner - 24 });
  const left = toNextGrade(lvl);
  const note = !shown ? 'вид откроется после покупки' : trial ? `${tierName(def, look)} · оружие недели, на пробу` : `Грейд ${GRADE_NAMES[look]} · ${tierName(def, look)} · ${left ? `новый облик через ${left} ${plural(left, 'улучшение', 'улучшения', 'улучшений')}` : 'грейд высший'}`;
  text(ctx, note, px + 12, ny + 17, 10.5, '#8a9a78', { align: 'left', stroke: null, weight: 800, maxW: inner - 24 });
  stageJoke(ctx, def.joke, def.how, px, inner, ny + 20, top + stageH);

  // --- прокачка и кнопки ---
  let yb = top + stageH + 8;
  if (owned) gradeBar(ctx, px, yb, inner, lvl, t);
  else {
    const need = sv.level < def.needLevel;
    const note = trial ? `Оружие недели: дают подержать ещё ${fmtLeft(eventLeft(sv))}` : need ? `С ${def.needLevel} уровня бобра (сейчас ${sv.level}) или досрочно за янтарь` : 'Можно открыть — и сразу в бой';
    text(ctx, note, px, yb + 6, 11.5, trial ? '#7a3fb0' : need ? '#a05a3a' : '#2f6a32', { align: 'left', stroke: null, weight: 800, maxW: inner });
  }
  // характеристики: у закрытого — какими будут сразу после покупки (это и зовёт его открыть),
  // у открытого — «было → станет» после следующего улучшения
  statRow(ctx, px, yb + (owned ? 26 : 20), inner, def, Math.max(1, lvl), RARITY_COLORS[def.rarity], owned && lvl < WEAPON_MAX_LEVEL ? lvl + 1 : 0);
  // высота блока одна при любом оружии: иначе коллекция ниже прыгает и плитки меняют размер
  yb += 56;
  // чертежи: сколько есть из нужных на улучшение (у закрытого — на сборку); на высшем уровне они не нужны
  const bpN = bpNeed(sv, st.sel);
  if (bpN > 0) bpBar(ctx, dpr, px, yb - 4, inner, st.sel, bpHave(sv, st.sel), bpN, owned ? 'на улучшение' : 'соберёшь бесплатно', t);
  else text(ctx, 'Высший уровень — чертежи больше не нужны', px + inner / 2, yb + 7, 11.5, '#8a7a62', { stroke: null, weight: 800, maxW: inner });
  yb += 26;
  const bh = 50;
  const pulse = ctaPulse(t);
  if (owned) {
    const half = (inner - GAP) / 2;
    const r1: Rect = { x: px, y: yb, w: half, h: bh };
    const r2: Rect = { x: px + half + GAP, y: yb, w: half, h: bh };
    if (lvl >= WEAPON_MAX_LEVEL) actBtn(ctx, r1, 'Максимум', null, 'off', 1);
    else {
      const can = canUpgradeWeapon(sv, st.sel);
      actBtn(ctx, r1, toNextGrade(lvl) === 1 ? 'Новый облик' : 'Улучшить', { coins: weaponUpCost(def, lvl) }, can ? 'go' : 'poor', can ? pulse : 1);
      ui.shopActs.push({ r: r1, act: 'upgrade' });
    }
    if (sv.weapon === st.sel) actBtn(ctx, r2, 'В лапах', null, 'on', 1);
    else {
      actBtn(ctx, r2, 'Взять', null, 'pick', lvl < WEAPON_MAX_LEVEL && canUpgradeWeapon(sv, st.sel) ? 1 : pulse);
      ui.shopActs.push({ r: r2, act: 'equip' });
    }
  } else {
    // у оружия недели рядом с покупкой — кнопка «взять на пробу»
    const half = (inner - GAP) / 2;
    const r: Rect = { x: px, y: yb, w: trial ? half : inner, h: bh };
    if (trial) {
      const r2: Rect = { x: px + half + GAP, y: yb, w: half, h: bh };
      if (sv.weapon === st.sel) actBtn(ctx, r2, 'В лапах', null, 'on', 1);
      else {
        actBtn(ctx, r2, 'На пробу', null, 'pick', pulse);
        ui.shopActs.push({ r: r2, act: 'equip' });
      }
    }
    if (canAssemble(sv, st.sel)) {
      // чертежей хватает — оружие собирается бесплатно, даже если бобёр до него не дорос
      actBtn(ctx, r, 'Собрать', { note: `из ${BP_UNLOCK} чертежей` }, 'go', pulse);
      ui.shopActs.push({ r, act: 'assemble' });
    } else if (sv.level < def.needLevel) {
      // бобёр не дорос: за монеты рано, но можно досрочно за янтарь
      const can = canUnlockEarly(sv, st.sel);
      actBtn(ctx, r, trial ? 'Досрочно' : 'Открыть досрочно', earlyPrice(st.sel), can ? 'amber' : 'poor', can ? pulse : 1);
      // не хватает янтаря — кнопка ведёт в лавку
      ui.shopActs.push({ r, act: can ? 'early' : 'store' });
    } else {
      const can = canUnlock(sv, st.sel);
      actBtn(ctx, r, 'Открыть', { coins: def.price }, can ? 'go' : 'poor', can ? pulse : 1);
      if (can) ui.shopActs.push({ r, act: 'unlock' });
    }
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
  // сетка сама выбирает число колонок: берём то, при котором плитки крупнее всего по площади и все ряды
  // помещаются над кнопкой «Готово» (на низком экране колонок больше, рядов меньше). Плитка может быть
  // ниже своей ширины — оружие вытянутое и в низкой плитке помещается.
  let cols = COLS;
  let tileW = 0;
  let tileH = 0;
  for (let c = COLS; c <= COLS + 3; c++) {
    const rows = Math.ceil(WEAPON_IDS.length / c);
    const w = (inner - GAP * (c - 1)) / c;
    const h = Math.min(w, (top + availH - yg - GAP * (rows - 1)) / rows);
    // плитка ниже 34 px уже не читается; если на экране не помещается и такая — берём самую высокую из возможных
    const better = tileH < 34 ? h > tileH : h >= 34 && w * h > tileW * tileH;
    if (better) {
      cols = c;
      tileW = w;
      tileH = h;
    }
  }
  WEAPON_IDS.forEach((id, i) => {
    const w = WEAPONS[id];
    const r: Rect = { x: px + (i % cols) * (tileW + GAP), y: yg + Math.floor(i / cols) * (tileH + GAP), w: tileW, h: tileH };
    const wl = sv.wlv[id];
    const sel = id === st.sel;
    const rc = RARITY_COLORS[w.rarity];
    solidTile(ctx, r.x, r.y, r.w, r.h, 11, mix(wl > 0 ? '#f3e2ba' : '#e0d1ae', rc, wl > 0 ? 0.36 : 0.2));
    ctx.lineWidth = sel ? 2 : 0.75;
    ctx.strokeStyle = sel ? '#f0a020' : mix(rc, '#3b2a1a', 0.1);
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 9);
    ctx.clip();
    const isz = Math.min(r.w, r.h * 1.25) - 8;
    if (wl > 0 || trialWeapon(sv) === id) {
      const lk = weaponLook(wl);
      drawSolid(ctx, dpr, `weapon:${id}:${lk}`, r.x + r.w / 2, r.y + r.h / 2 - 1, r.w - 4, r.h - 4, (c, w, hh) => drawWeaponIcon(c, id, lk, w / 2, hh / 2 - 1, isz * 0.86, dpr, 0, lk), t, { turn: sel ? 0.5 : 0, depth: 2.6, shine: sel, shadow: false, phase: i });
    }
    else {
      // закрытое оружие — ровный силуэт без свечений
      drawSilhouette(ctx, dpr, `weapon:${id}`, r.x + r.w / 2, r.y + r.h / 2, r.w - 4, r.h - 4, (c, w, hh) => drawWeaponIcon(c, id, LOOK_NEW, w / 2, hh / 2 + 1, isz * 0.92, dpr, 0, 0), mix(LOCKED_INK, rc, 0.22));
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.restore();
    // на плитке только само оружие (закрытое — силуэтом). Отметок две: галочка — оружие в лапах,
    // красный значок — здесь можно купить (то же условие, что у значка на вкладке, weaponOffer)
    if (sv.weapon === id) checkMark(ctx, r.x + 10, r.y + 10);
    if (weaponOffer(sv, id)) badge(ctx, r.x + r.w - 9, r.y + 9, t);
    pressTint(ctx, r.x, r.y, r.w, r.h, 11);
    ui.shopWeapons.push({ r, id });
  });
}

/** Наибольшие значения характеристик в арсенале (на 10-м уровне): шкалы считаются от них. */
const STAT_MAX = (() => {
  const all = WEAPON_IDS.map((id) => weaponStats(WEAPONS[id], WEAPON_MAX_LEVEL));
  return { power: Math.max(...all.map((x) => x.power)), rate: Math.max(...all.map((x) => x.rate)), range: Math.max(...all.map((x) => x.range)) };
})();

/** Характеристики оружия тремя шкалами: сила, темп, дальность. Особый эффект описан строкой «что делает». */
function statRow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, def: WeaponDef, lvl: number, color: string, next = 0): void {
  const st = weaponStats(def, lvl);
  const nx = next ? weaponStats(def, next) : null;
  const fmtRate = (r: number): string => `${r.toFixed(1)}/с`;
  const cols: [string, string, string, number, number][] = [
    ['Сила', `${st.power}%`, nx ? `${nx.power}%` : '', st.power / STAT_MAX.power, (nx?.power ?? 0) / STAT_MAX.power],
    ['Темп', fmtRate(st.rate), nx ? fmtRate(nx.rate) : '', st.rate / STAT_MAX.rate, (nx?.rate ?? 0) / STAT_MAX.rate],
    ['Дальность', String(Math.round(st.range)), nx ? String(Math.round(nx.range)) : '', st.range / STAT_MAX.range, (nx?.range ?? 0) / STAT_MAX.range],
  ];
  const cw = (w - 2 * 10) / 3;
  cols.forEach(([label, val, nval, k, nk], i) => {
    const cx = x + i * (cw + 10);
    // прибавка после улучшения: зелёное «→ станет» и светлый хвост на шкале
    const up = !!nval && nval !== val;
    text(ctx, label, cx, y + 5, 10.5, '#8a7a62', { align: 'left', stroke: null, weight: 800, maxW: cw * (up ? 0.36 : 0.6) });
    text(ctx, up ? `${val}→${nval}` : val, cx + cw, y + 5, 12, up ? '#2f7a32' : COLORS.outline, { align: 'right', stroke: null, maxW: cw * (up ? 0.62 : 0.45) });
    ctx.beginPath();
    ctx.roundRect(cx, y + 13, cw, 7, 3.5);
    ctx.fillStyle = '#dccba6';
    ctx.fill();
    if (up) {
      ctx.beginPath();
      ctx.roundRect(cx, y + 13, Math.max(7, cw * Math.min(1, nk)), 7, 3.5);
      ctx.fillStyle = '#8fd47a';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.roundRect(cx, y + 13, Math.max(7, cw * Math.min(1, k)), 7, 3.5);
    ctx.fillStyle = color;
    ctx.fill();
  });
}

/**
 * Полоса чертежей: значок чертежа, шкала «есть из нужных» и что они дадут. Набралось — шкала зелёная и блестит.
 */
function bpBar(ctx: CanvasRenderingContext2D, dpr: number, x: number, y: number, w: number, id: WeaponId, have: number, need: number, goal: string, t: number): void {
  const full = have >= need;
  blueprintIcon(ctx, id, x + 13, y + 11, 18, dpr);
  const bx = x + 32;
  const bw = w - 32;
  const bh = 18;
  ctx.beginPath();
  ctx.roundRect(bx, y + 2, bw, bh, bh / 2);
  ctx.fillStyle = '#dccba6';
  ctx.fill();
  const k = Math.min(1, have / need);
  if (k > 0) {
    ctx.beginPath();
    ctx.roundRect(bx, y + 2, Math.max(bh, bw * k), bh, bh / 2);
    ctx.fillStyle = full ? '#58ad5a' : '#3f86d4';
    ctx.fill();
    if (full) {
      // по полной шкале пробегает блик
      ctx.save();
      ctx.clip();
      const sx = bx + ((t * 0.6) % 1.4) * bw * 1.2 - bw * 0.2;
      const gl = ctx.createLinearGradient(sx - 30, 0, sx + 30, 0);
      gl.addColorStop(0, 'rgba(255,255,255,0)');
      gl.addColorStop(0.5, 'rgba(255,255,255,0.45)');
      gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(bx, y + 2, bw, bh);
      ctx.restore();
    }
  }
  ctx.lineWidth = UI_LINE;
  ctx.strokeStyle = '#a8916a';
  ctx.beginPath();
  ctx.roundRect(bx, y + 2, bw, bh, bh / 2);
  ctx.stroke();
  const label = full ? `Чертежи ${have}/${need} — готово` : `Чертежи ${have}/${need} · ${goal}`;
  text(ctx, label, bx + bw / 2, y + 11.5, 11, '#ffffff', { lw: UI_TEXT_LW, maxW: bw - 14 });
}

/** Цвета грейдов на шкале прокачки: от простого к высшему. */
const GRADE_COLORS = ['#58ad5a', '#c98a4a', '#e8b422', '#f0721c'] as const;

/**
 * Шкала прокачки оружия по грейдам. Каждый грейд — своя группа делений (уровни этого грейда) с римской цифрой
 * перед ней; дошёл до группы — получил новый облик. Видно, где оружие сейчас и сколько осталось до следующего.
 */
function gradeBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, lvl: number, t: number): void {
  const PIP = 14;
  const GAPP = 3;
  const TAG = 22;
  const groups = GRADE_FROM.map((from, i) => ({ from, n: (GRADE_FROM[i + 1] ?? WEAPON_MAX_LEVEL + 1) - from }));
  const natural = groups.reduce((a, g) => a + TAG + g.n * (PIP + GAPP), 0);
  const gapG = Math.max(4, (w - natural) / (groups.length - 1));
  let cx = x;
  groups.forEach((g, i) => {
    const reached = lvl >= g.from;
    const current = reached && (i === groups.length - 1 || lvl < GRADE_FROM[i + 1]);
    const col = GRADE_COLORS[i];
    // метка грейда: кружок с римской цифрой; у следующего грейда — искра «здесь новый облик»
    ctx.beginPath();
    ctx.arc(cx + 10, y + 10, current ? 10 : 9, 0, Math.PI * 2);
    ctx.fillStyle = reached ? col : '#e6d9bc';
    ctx.fill();
    ctx.lineWidth = current ? 2.6 : 1.6;
    ctx.strokeStyle = reached ? COLORS.outline : '#c2b08a';
    ctx.stroke();
    text(ctx, GRADE_NAMES[i], cx + 10, y + 10.5, i === 2 ? 9 : 10.5, reached ? '#ffffff' : '#a8966e', reached ? { lw: 2.6, maxW: 17 } : { stroke: null, maxW: 17 });
    if (!reached && lvl < g.from && (i === 0 || lvl >= GRADE_FROM[i - 1])) {
      const k = 0.6 + 0.4 * Math.sin(t * 5);
      ctx.beginPath();
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4;
        const rr = (j % 2 ? 1.6 : 5) * k;
        ctx.lineTo(cx + 18 + Math.cos(a) * rr, y + 2 + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = '#ffb238';
      ctx.fill();
    }
    cx += TAG;
    for (let j = 0; j < g.n; j++) {
      ctx.beginPath();
      ctx.roundRect(cx, y + 5, PIP, 10, 3);
      ctx.fillStyle = lvl >= g.from + j ? col : '#dccba6';
      ctx.fill();
      cx += PIP + GAPP;
    }
    cx += gapG - GAPP;
  });
}

/** Красный значок «здесь можно купить»: один и тот же на кнопке мастерской, вкладке и плитке. */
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

/** Зелёная галочка «в лапах» / «надето» с центром (x, y). */
function checkMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fillStyle = '#58c25a';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.outline;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 3.5, y);
  ctx.lineTo(x - 0.8, y + 2.8);
  ctx.lineTo(x + 3.6, y - 2.6);
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

/** Правая колонка сцены: плашка редкости и название до двух строк. Возвращает строки названия. */
function stageTitle(ctx: CanvasRenderingContext2D, rarity: string, color: string, name: string, tx: number, top: number, tw: number): string[] {
  ctx.font = `800 11px ${FONT}`;
  const rw = Math.min(tw, ctx.measureText(rarity).width + 16);
  plate(ctx, tx, top + 12, rw, 18, 9, color);
  text(ctx, rarity, tx + rw / 2, top + 21.5, 11, '#ffffff', { stroke: null, weight: 800, maxW: rw - 8 });
  const lines = wrap(ctx, name, tw, 15.5, 900).slice(0, 2);
  lines.forEach((ln, i) => text(ctx, ln, tx, top + 46 + i * 18, 15.5, COLORS.outline, { align: 'left', stroke: null, maxW: tw }));
  return lines;
}

/**
 * Низ сцены во всю ширину между y0 и y1: шутка и «что делает». Описание действия всегда помещается целиком;
 * шутку не обрезаем: если не влезает по высоте — уменьшаем шрифт.
 */
function stageJoke(ctx: CanvasRenderingContext2D, jokeS: string, howS: string, px: number, inner: number, y0: number, y1: number): void {
  const fx = px + 12;
  const fw = inner - 24;
  const how = wrap(ctx, howS, fw, 11.5, 900).slice(0, 2);
  const howY = y1 - 7 - 13 * how.length;
  const jokeTop = y0 + 12;
  const room = howY - jokeTop;
  let js = 11.5;
  let joke = wrap(ctx, jokeS, fw, js, 700);
  while (joke.length * (js + 2.5) > room && js > 9.5) {
    js -= 0.5;
    joke = wrap(ctx, jokeS, fw, js, 700);
  }
  // на низком экране шутка может не поместиться и мелким шрифтом — тогда её нет вовсе: «что делает» важнее
  if (joke.length * (js + 2.5) > room + 1) joke = [];
  joke.forEach((ln, i) => text(ctx, ln, fx, jokeTop + 6 + i * (js + 2.5), js, '#6b4a2b', { align: 'left', stroke: null, weight: 700, maxW: fw }));
  how.forEach((ln, i) => text(ctx, ln, fx, howY + 6 + i * 13, 11.5, '#2f6a32', { align: 'left', stroke: null, maxW: fw }));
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
  ctx.lineWidth = UI_LINE;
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
      actBtn(ctx, r, 'Купить', { coins: cost }, can ? 'go' : 'poor', 1);
      ui.shopRows.push({ r, id: u.id });
    }
  });
}

/** Выбранная примочка: что выбрал игрок, иначе первая надетая, иначе первая в реестре. */
function gearSel(g: Game): GadgetDef {
  const sv = g.save;
  const id = g.shop.gsel ?? sv.gear.head ?? sv.gear.back ?? sv.gear.charm ?? GADGETS[0].id;
  return GADGET_BY_ID[id] ?? GADGETS[0];
}

/**
 * Вкладка «Примочки»: сверху бобёр во всём надетом (некупленную выбранную вещь он примеряет) и описание вещи,
 * ниже кнопка, ещё ниже плитки всех вещей по слотам. Вид вещи виден до покупки: примерка и есть реклама.
 */
function drawGearTab(f: Frame, g: Game, x0: number, top: number, cw: number, availH: number): void {
  const { ctx, dpr, t } = f;
  const sv = g.save;
  const def = gearSel(g);
  const owned = ownsGadget(sv, def.id);
  const worn = wearsGadget(sv, def.id);
  const inner = cw - 24;
  const px = x0 + 12;
  // на низких экранах сцена ниже, чтобы все плитки поместились
  const low = availH < 480;
  const stageH = low ? 146 : 206;
  const bandH = low ? 100 : 132;
  ctx.beginPath();
  ctx.roundRect(px, top, inner, stageH, 16);
  ctx.fillStyle = '#e3f0cf';
  ctx.fill();

  // бобёр: слева место под рюкзак со шлангом, справа — под оружие до колонки с названием
  const TEXT_X = 170;
  const bx = px + 76;
  const by = top + bandH - 8;
  pedestal(ctx, bx, by - 2, 50, '#cfe6b0', '#98bb78');
  const h = createHero(g.level, sv.weapon, trimRank(sv.wlv[sv.weapon]));
  h.look = weaponLook(sv.wlv[sv.weapon]);
  h.gear = { ...sv.gear };
  if (!owned) h.gear[def.slot] = def.id;
  // пробежка на месте: видно, как развеваются уши, качается талисман и дымит ранец
  h.moving = t % 4 < 2.4;
  h.walk = t * 9;
  h.aimX = 1;
  h.aimY = -0.3;
  ctx.save();
  ctx.beginPath();
  ctx.rect(px, top, TEXT_X - 6, bandH + 6);
  ctx.clip();
  drawHero(ctx, h, bx, by, low ? 1.15 : 1.5, dpr, t);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.restore();

  // справа: редкость, название, слот и что в нём сейчас
  const tx = px + TEXT_X;
  const tw = inner - TEXT_X - 10;
  const nameLines = stageTitle(ctx, GADGET_RARITY[def.rarity], RARITY_COLORS[def.rarity], def.name, tx, top, tw);
  const ly = top + 46 + nameLines.length * 18;
  const status = worn ? 'надето' : owned ? 'куплено' : 'примерка';
  text(ctx, `${SLOT_NAMES[def.slot]} · ${status}`, tx, ly, 11.5, worn ? '#2f6a32' : '#8a6a3b', { align: 'left', stroke: null, weight: 800, maxW: tw });
  if (!worn) {
    const cur = sv.gear[def.slot];
    text(ctx, `сейчас: ${cur ? (GADGET_BY_ID[cur]?.name ?? cur) : 'ничего'}`, tx, ly + 14, 10, '#9aa888', { align: 'left', stroke: null, weight: 700, maxW: tw });
  }
  stageJoke(ctx, def.joke, def.how, px, inner, top + bandH, top + stageH);

  // --- кнопка ---
  const yb = top + stageH + 8;
  const bh = low ? 46 : 50;
  const r: Rect = { x: px, y: yb, w: inner, h: bh };
  const pulse = ctaPulse(t);
  const swap = (ok: boolean): void => {
    if (ok) sfx.card();
  };
  if (worn) uiBtn(f, 'gear.unequip', r, 'Снять', 'pick', () => swap(unequipGadget(sv, def.id)));
  else if (owned) uiBtn(f, 'gear.equip', r, 'Надеть', 'go', () => swap(equipGadget(sv, def.id)), null, pulse);
  else {
    const can = canBuyGadget(sv, def.id);
    // в реестре цена одной валютой: янтарь или монеты
    const amber = !!def.cost.amber;
    const sub = amber ? { amber: def.cost.amber ?? 0 } : { coins: def.cost.coins ?? 0 };
    const buy = (): void => {
      if (!buyGadget(sv, def.id)) return;
      g.shop.boughtT = g.time;
      sfx.purchase();
    };
    uiBtn(f, 'gear.buy', r, 'Купить', can ? (amber ? 'amber' : 'go') : 'poor', buy, sub, can ? pulse : 1);
  }

  // --- плитки по слотам ---
  let y = yb + bh + 12;
  const labelH = low ? 15 : 18;
  const groupGap = 6;
  const groups = GADGET_SLOTS.map((slot) => ({ slot, list: GADGETS.filter((d) => d.slot === slot) }));
  const rows = groups.reduce((n, gr) => n + Math.ceil(gr.list.length / COLS), 0);
  const tileW = (inner - GAP * (COLS - 1)) / COLS;
  const room = top + availH - y - groups.length * labelH - (groups.length - 1) * groupGap - (rows - groups.length) * GAP;
  const tileH = Math.max(40, Math.min(tileW, room / rows));
  for (const { slot, list } of groups) {
    const have = list.filter((d) => ownsGadget(sv, d.id)).length;
    text(ctx, SLOT_NAMES[slot], px, y + labelH / 2 - 1, 12.5, COLORS.outline, { align: 'left', stroke: null, maxW: inner - 70 });
    text(ctx, `есть ${have} из ${list.length}`, px + inner, y + labelH / 2 - 1, 10.5, '#9a8a6a', { align: 'right', stroke: null, weight: 700, maxW: 66 });
    y += labelH;
    list.forEach((d, i) => {
      const tr: Rect = { x: px + (i % COLS) * (tileW + GAP), y: y + Math.floor(i / COLS) * (tileH + GAP), w: tileW, h: tileH };
      gadgetTile(f, g, d, tr, d.id === def.id);
    });
    y += Math.ceil(list.length / COLS) * (tileH + GAP) - GAP + groupGap;
  }
}

/** Плитка примочки: иконка, «надето», цена или замок у некупленных. */
function gadgetTile(f: Frame, g: Game, d: GadgetDef, r: Rect, sel: boolean): void {
  const { ctx, dpr, t } = f;
  const sv = g.save;
  const owned = ownsGadget(sv, d.id);
  solidTile(ctx, r.x, r.y, r.w, r.h, 11, owned ? '#f3e2ba' : '#e0d1ae');
  ctx.lineWidth = sel ? 2 : 0.75;
  ctx.strokeStyle = sel ? '#f0a020' : RARITY_COLORS[d.rarity];
  ctx.stroke();
  // у некупленной внизу ценник: иконка чуть выше
  const chip = !owned;
  const isz = gadgetIconSize(d.id, r.w - 10, r.h - (chip ? 20 : 10));
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 9);
  ctx.clip();
  drawSolid(ctx, dpr, `gadget:${d.id}`, r.x + r.w / 2, chip ? r.y + (r.h - 15) / 2 + 1 : r.y + r.h / 2, r.w - 4, r.h - (chip ? 18 : 6), (c, w, hh) => drawGadgetIcon(c, d.id, w / 2, hh / 2, isz * 0.9, dpr, 0), t, { turn: sel ? 0.5 : 0, depth: 2.6, shine: sel, shadow: false });
  ctx.restore();
  if (wearsGadget(sv, d.id)) checkMark(ctx, r.x + 10, r.y + 10);
  if (chip) priceChip(ctx, d.cost, r, canBuyGadget(sv, d.id));
  if (canBuyGadget(sv, d.id)) badge(ctx, r.x + r.w - 9, r.y + 9, t);
  pressTint(ctx, r.x, r.y, r.w, r.h, 11);
  zone(`gear.tile.${d.id}`, r, () => {
    if (gearSel(g).id !== d.id) sfx.card();
    g.shop.gsel = d.id;
  });
}

/** Ценник внизу плитки: монета или янтарь и число; если не хватает — число тусклое. */
function priceChip(ctx: CanvasRenderingContext2D, cost: { coins?: number; amber?: number }, r: Rect, can: boolean): void {
  const amber = !!cost.amber;
  const s = fmt((amber ? cost.amber : cost.coins) ?? 0);
  ctx.font = `900 11px ${FONT}`;
  const w = Math.min(r.w - 6, ctx.measureText(s).width + 23);
  const x = r.x + r.w / 2 - w / 2;
  const y = r.y + r.h - 16;
  plate(ctx, x, y, w, 13, 6.5, 'rgba(30,22,14,0.82)');
  if (amber) amberIcon(ctx, x + 7.5, y + 6.5, 4.8);
  else coin(ctx, x + 7.5, y + 6.5, 4.6);
  text(ctx, s, x + 14, y + 7, 11, !can ? '#a89a86' : amber ? '#ffb85a' : '#ffe14a', { align: 'left', stroke: null, maxW: w - 17 });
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
  if (__DEV_HOOK__ && inside(ui.shopCoins, x, y)) {
    // тестовая лазейка: 7 быстрых тапов по монетам; в сборку для игроков не попадает
    st.taps = g.time - st.tapT < 0.6 ? st.taps + 1 : 1;
    st.tapT = g.time;
    if (st.taps >= CHEAT_TAPS) {
      st.taps = 0;
      grant(sv, { coins: CHEAT_COINS }, 'cheat');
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
    else if (a.act === 'early') bought(unlockEarly(sv, st.sel));
    else if (a.act === 'store') openPanel('store');
    else if (a.act === 'upgrade') bought(upgradeWeapon(sv, st.sel));
    else if (a.act === 'assemble') bought(assembleWeapon(sv, st.sel));
    else if (equipWeapon(sv, st.sel, weaponUsable(sv, st.sel))) sfx.card();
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
