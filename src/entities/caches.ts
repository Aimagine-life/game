// Клады в чаще: к ним надо прорубиться. Клад — это добыча, а не выбор: крышка распахивается, и бобёр сразу
// получает монеты в кошелёк, случайный бонус на этот забег и янтарь, если именно этот клад уровня открыт впервые.
// Этим клад и отличается от станции: на станции игрок платит купюрами и выбирает один бонус из трёх.
import { CFG } from '../config';
import type { Game } from '../state';
import { emit } from '../bus';
import { sfx } from '../audio';
import { grant } from '../economy/wallet';
import { logEvent } from '../log';
import type { LevelDef } from '../levels';
import { applyCard, rollLootPerk } from './perks';
import { spawnRing, spawnSparks, spawnText, P_COIN, P_STAR } from './effects';

export interface Cache {
  u: number;
  v: number;
  opened: boolean;
  /** поглощён Порослью */
  lost: boolean;
  t: number;
  /** когда открыт (по часам t) — для крышки и столба света; −1 — закрыт */
  openT: number;
}

export function createCaches(level: LevelDef): Cache[] {
  return level.caches.map(([u, v]) => ({ u, v, opened: false, lost: false, t: 0, openT: -1 }));
}

/** Раздать добычу клада. */
function loot(g: Game, c: Cache): void {
  const L = CFG.loot;
  const s = g.save;
  const id = g.level.id;
  const coins = Math.max(L.coinsMin, Math.round(g.level.coins * L.coinsK));
  // янтарь — за каждый клад уровня один раз за всё время. Клады уровня различаются по номеру: число кладов
  // задаёт план мира, а сдвиг места от сида их порядка не меняет
  const bit = 1 << g.caches.indexOf(c);
  const first = !g.level.endless && !((s.chests[id] ?? 0) & bit);
  const amber = first ? L.amber : 0;
  if (first) s.chests[id] = (s.chests[id] ?? 0) | bit;
  const got = grant(s, amber ? { coins, amber, bpAny: CFG.loot.bp } : { coins, bpAny: CFG.loot.bp }, `loot:${id}`);
  g.loot.bp += Object.values(got.bp ?? {}).reduce((a, b) => a + (b ?? 0), 0);
  g.loot.coins += coins;
  g.loot.amber += amber;
  emit(s, 'cache');
  // добыча вылетает из сундука: строки одна над другой, монеты и искры веером
  // строки добычи — лесенкой над кладом, выше названия бонуса (оно всплывает у бобра)
  spawnText(g, c.u, c.v, 104, `+${coins} монет`, '#ffd23f', 22, 1.7);
  if (amber) spawnText(g, c.u, c.v, 134, `+${amber} янтаря`, '#ffb238', 25, 2.1);
  spawnRing(g, c.u, c.v, 10, 120, 0.5, '#ffe14a', 7);
  spawnSparks(g, c.u, c.v, 24, 14, ['#ffd23f'], 260, P_COIN);
  spawnSparks(g, c.u, c.v, 30, 16, amber ? ['#ffb238', '#fff1c4', '#ffffff'] : ['#ffe14a', '#ffffff'], 300, P_STAR);
  g.shake = Math.max(g.shake, 0.2);
  if (amber) sfx.gem();
  // и бонус на этот забег — случайный, без выбора
  const perk = rollLootPerk(g);
  logEvent('loot', { id, chest: g.caches.indexOf(c), coins, amber, perk });
  applyCard(g, perk, -1);
}

export function updateCaches(g: Game, dt: number): void {
  // в рекламном демо кладов нет: без этой проверки кошелёк и бонусы попали бы в его сборку
  if (!__GAME__) return;
  const h = g.hero;
  for (const c of g.caches) {
    c.t += dt;
    if (c.opened || c.lost || g.phase !== 'play' || h.dead) continue;
    const d = Math.hypot(h.u - c.u, h.v - c.v);
    if (d < 260) g.tipQueue.push('cache');
    if (d < 34) {
      c.opened = true;
      c.openT = c.t;
      loot(g, c);
      return;
    }
  }
}
