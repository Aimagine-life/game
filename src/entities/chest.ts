import { CFG } from '../config';
import type { Game } from '../state';
import type { LevelDef } from '../levels';
import { sfx } from '../audio';
import { music } from '../music';
import { payStep } from './stations';
import { finishLevel } from '../state';
import { spawnConfetti, spawnPayBill, spawnRing, spawnSparks, P_COIN } from './effects';

export interface Chest {
  u: number;
  v: number;
  price: number;
  paid: number;
  acc: number;
  opened: boolean;
  openT: number;
  on: boolean;
  fxT: number;
  confT: number;
}

export function createChest(level: LevelDef): Chest {
  return {
    u: level.chest.u,
    v: level.chest.v,
    price: level.chest.price,
    paid: 0,
    acc: 0,
    opened: false,
    openT: 0,
    on: false,
    fxT: 0,
    confT: 0,
  };
}

export function inChestRing(g: Game): boolean {
  const c = g.chest;
  return Math.hypot(g.hero.u - c.u, g.hero.v - c.v) < CFG.chest.ring;
}

export function updateChest(g: Game, dt: number): void {
  const c = g.chest;
  if (c.opened) {
    c.openT += dt;
    c.confT -= dt;
    if (c.confT <= 0 && c.openT < 1.4) {
      c.confT = 0.25;
      spawnConfetti(g, c.u, c.v, 14);
    }
    if (c.openT >= CFG.chest.cardDelay && g.phase !== 'won') {
      g.phase = 'won';
      g.winT = 0;
    }
    return;
  }
  // на уровне с боссом сундук открывается победой над боссом
  if (g.level.boss) return;
  c.on = g.phase === 'play' && inChestRing(g);
  if (!c.on) {
    c.acc = 0;
    return;
  }
  const amt = payStep(g, c, c.price / CFG.chest.payTime, dt);
  if (amt > 0) {
    c.fxT -= dt;
    if (c.fxT <= 0) {
      c.fxT = 0.05;
      spawnPayBill(g, g.hero.u, g.hero.v, c.u, c.v);
      sfx.pay();
    }
  }
  if (c.paid >= c.price) openChest(g);
}

/** Босс повержен: сундук за его спиной открывается сам. */
export function bossDefeated(g: Game): void {
  const b = g.boss;
  if (b) {
    for (let i = 0; i < 6; i++) spawnSparks(g, b.u + (i - 2.5) * 18, b.v, 60 + i * 20, 10, ['#ffd23f', '#ff7a3d', '#ffffff'], 300);
    spawnRing(g, b.u, b.v, 30, 260, 0.8, '#ffffff', 10);
  }
  g.slams.length = 0;
  g.cones.length = 0;
  g.shake = 0.6;
  openChest(g);
}

export function openChest(g: Game): void {
  const c = g.chest;
  if (c.opened) return;
  {
    c.opened = true;
    c.openT = 0;
    g.stats.time = g.playTime;
    finishLevel(g, true);
    spawnConfetti(g, c.u, c.v, 60);
    spawnSparks(g, c.u, c.v, 30, 26, ['#ffd23f', '#ffcc33', '#fff3a0'], 260, P_COIN);
    spawnRing(g, c.u, c.v, 20, 150, 0.6, '#ffe14a', 8);
    g.flash = 0.3;
    music.sting('win');
  }
}
