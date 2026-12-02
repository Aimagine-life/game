// Тайники в чаще: к ним надо прорубиться, внутри — выбор из трёх перков.
import type { Game } from '../state';
import { emit } from '../bus';
import type { LevelDef } from '../levels';
import { openChoice, rollCacheCards } from './perks';
import { spawnRing, spawnSparks, P_STAR } from './effects';

export interface Cache {
  u: number;
  v: number;
  opened: boolean;
  /** поглощён Порослью */
  lost: boolean;
  t: number;
}

export function createCaches(level: LevelDef): Cache[] {
  return level.caches.map(([u, v]) => ({ u, v, opened: false, lost: false, t: 0 }));
}

export function updateCaches(g: Game, dt: number): void {
  const h = g.hero;
  for (const c of g.caches) {
    c.t += dt;
    if (c.opened || c.lost || g.phase !== 'play' || h.dead) continue;
    const d = Math.hypot(h.u - c.u, h.v - c.v);
    if (d < 260) g.tipQueue.push('cache');
    if (d < 34) {
      c.opened = true;
      emit(g.save, 'cache');
      spawnRing(g, c.u, c.v, 10, 90, 0.45, '#ffe14a', 6);
      spawnSparks(g, c.u, c.v, 16, 16, ['#ffe14a', '#ffffff'], 220, P_STAR);
      openChoice(g, rollCacheCards(g), 'cache', -1);
      return;
    }
  }
}
