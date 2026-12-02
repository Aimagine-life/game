import { CFG, COLORS } from '../config';
import type { Game } from '../state';
import type { LevelDef } from '../levels';
import { sfx } from '../audio';
import { addAlly } from './allies';
import { spawnPayBill, spawnRing, spawnSparks, spawnText, P_STAR } from './effects';
import { openChoice, rollStationCards, upgradeWeaponAt } from './perks';
import { logEvent } from '../log';
import { emit } from '../bus';

export const PAD_ACTIVE = 0;
export const PAD_VANISH = 1;
export const PAD_GONE = 2;

/** ally/weapon — режим «две площадки»; upgrade — одна площадка с выбором карточек */
export type PadKind = 'ally' | 'weapon' | 'upgrade';

export interface Pad {
  kind: PadKind;
  u: number;
  v: number;
  price: number;
  paid: number;
  acc: number;
  state: number;
  /** Таймер исчезновения. */
  vt: number;
  /** Купленная площадка «лопается», вторая сжимается. */
  bought: boolean;
  on: boolean;
  fxT: number;
  /** уровень того, что лежит на площадке (оружие/союзник) */
  level: number;
}

export interface Station {
  i: number;
  u: number;
  pads: Pad[];
  bought: PadKind | null;
}

export function createStations(level: LevelDef): Station[] {
  const S = CFG.stations;
  return level.stations.map(({ u, price, side }, i) => {
    const mk = (kind: PadKind, v: number): Pad => ({
      kind,
      u,
      v,
      price,
      paid: 0,
      acc: 0,
      state: PAD_ACTIVE,
      vt: 0,
      bought: false,
      on: false,
      fxT: 0,
      level: i + 1,
    });
    const pads = level.stationMode === 'cards' ? [mk('upgrade', (side ?? -1) * S.padV)] : [mk('ally', -S.padV), mk('weapon', S.padV)];
    return { i, u, pads, bought: null };
  });
}

/** Целочисленное списание: rate*dt копится, списываются целые монеты. */
export function payStep(g: Game, o: { paid: number; acc: number; price: number }, rate: number, dt: number): number {
  o.acc += rate * dt;
  let amt = Math.floor(o.acc);
  o.acc -= amt;
  amt = Math.min(amt, Math.floor(g.money), o.price - o.paid);
  if (amt <= 0) return 0;
  g.money -= amt;
  o.paid += amt;
  return amt;
}

export function onPad(g: Game, p: Pad): boolean {
  const half = CFG.stations.padSize / 2;
  return Math.abs(g.hero.u - p.u) < half && Math.abs(g.hero.v - p.v) < half;
}

function buy(g: Game, st: Station, pad: Pad): void {
  st.bought = pad.kind;
  for (const p of st.pads) {
    p.state = PAD_VANISH;
    p.bought = p === pad;
    p.vt = p.bought ? 0.42 : CFG.stations.vanishT;
  }
  const lvl = st.i + 1;
  if (pad.kind === 'upgrade') {
    spawnRing(g, pad.u, pad.v, 20, 120, 0.5, '#ffffff', 7);
    spawnSparks(g, pad.u, pad.v, 10, 22, ['#ffd23f', '#ffffff', '#7ee05a'], 260, P_STAR);
    g.needHint = false;
    emit(g.save, 'station');
    const upgraded = upgradeWeaponAt(g, st.i);
    logEvent('station', { i: st.i, price: pad.price, weaponUp: upgraded, tier: g.hero.level });
    openChoice(g, rollStationCards(g), 'station', st.i, upgraded);
    return;
  }
  if (pad.kind === 'weapon') {
    g.hero.level = Math.max(g.hero.level, lvl);
    spawnText(g, pad.u, pad.v, 64, CFG.weapons[g.hero.level].name + '!', '#ffe14a', 24, 1.2);
  } else {
    addAlly(g, lvl, pad.u, pad.v);
    spawnText(g, pad.u, pad.v, 64, 'Союзник!', '#ffe14a', 24, 1.2);
  }
  spawnRing(g, pad.u, pad.v, 20, 120, 0.5, '#ffffff', 7);
  spawnRing(g, pad.u, pad.v, 10, 80, 0.38, COLORS.yellow, 5);
  spawnSparks(g, pad.u, pad.v, 10, 22, ['#ffd23f', '#ffffff', '#7ee05a'], 260, P_STAR);
  g.stats.purchases.push(`${st.i + 1}:${pad.kind}`);
  g.flash = 0.18;
  g.needHint = false;
  sfx.purchase();
}

export function updateStations(g: Game, dt: number): void {
  const S = CFG.stations;
  const canPay = g.phase === 'play' && !g.chest.opened;
  for (const st of g.stations) {
    for (const p of st.pads) {
      if (p.state === PAD_VANISH) {
        p.vt -= dt;
        if (p.vt <= 0) p.state = PAD_GONE;
        continue;
      }
      if (p.state !== PAD_ACTIVE) continue;
      p.on = canPay && onPad(g, p);
      if (!p.on) {
        p.acc = 0;
        continue;
      }
      const amt = payStep(g, p, p.price / S.payTime, dt);
      if (amt > 0) {
        p.fxT -= dt;
        if (p.fxT <= 0) {
          p.fxT = 0.05;
          spawnPayBill(g, g.hero.u, g.hero.v, p.u, p.v);
          sfx.pay();
        }
      }
      if (p.paid >= p.price) {
        buy(g, st, p);
        break;
      }
    }
  }
}
