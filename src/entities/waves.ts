// Волны (перки-карточки): у каждой взятой волны своя кнопка. Круг на кнопке заполняется, готовые волны копятся;
// тап — от бобра вперёд по тропе уходит фронт во всю её ширину и задевает всё, что встретит: деревья, пней, босса.
// Волны разные: взрывная бьёт уроном, ледяная морозит, шоковая парализует, волна пустоты стирает обычные деревья.
// У каждой свой цвет, рисунок фронта (src/render/renderer.ts) и своя сила — числа в CFG.waves.
import { CFG } from '../config';
import type { Game } from '../state';
import { sfx } from '../audio';
import { BASE_DPS } from '../arsenal';
import { logEvent } from '../log';
import { ALIVE, K_BOSS, K_NORMAL, damageTree, lowerBound, type Tree } from './trees';
import { spawnRing, spawnSparks, P_STAR } from './effects';

export type WaveKind = 'waveBlast' | 'waveFrost' | 'waveShock' | 'waveVoid';

export interface Wave {
  kind: WaveKind;
  /** откуда пошла и где фронт сейчас (вдоль тропы) */
  u0: number;
  u: number;
  /** сколько карточек этой волны было взято в момент пуска: от этого зависит сила */
  n: number;
  hits: number;
}

export const WAVE_KINDS: WaveKind[] = ['waveBlast', 'waveFrost', 'waveShock', 'waveVoid'];

export const WAVE_COLORS: Record<WaveKind, string> = {
  waveBlast: '#ff7a3d',
  waveFrost: '#7ad8ff',
  waveShock: '#ffe14a',
  waveVoid: '#c77dff',
};

const SPARKS: Record<WaveKind, string[]> = {
  waveBlast: ['#ffd23f', '#ff7a3d', '#ffffff'],
  waveFrost: ['#d8f6ff', '#7ad8ff', '#ffffff'],
  waveShock: ['#ffe14a', '#ffffff'],
  waveVoid: ['#c77dff', '#ffffff', '#5a2a8a'],
};

/** Фронт дошёл до цели: что с ней делает волна этого вида. */
function strike(g: Game, w: Wave, t: Tree): void {
  const W = CFG.waves;
  const col = WAVE_COLORS[w.kind];
  // сила растёт с мощностью оружия и числом взятых карточек
  const sec = (s: number): number => Math.round(BASE_DPS[g.hero.level] * s * (1 + 0.3 * (w.n - 1)) * g.bonus.dmg);
  const long = 1 + 0.25 * (w.n - 1);
  if (w.kind === 'waveBlast') damageTree(g, t, sec(W.blastSec), false, col);
  else if (w.kind === 'waveFrost' || w.kind === 'waveShock') {
    const frost = w.kind === 'waveFrost';
    if (frost) t.frozenT = Math.max(t.frozenT, W.frostDur * long);
    else t.stunT = Math.max(t.stunT, W.shockDur * long);
    t.wind = 0;
    if (t.kind === K_BOSS) (t as Tree & { cd: number }).cd += frost ? 1.2 : 2;
    // замахи и удары корнями обездвиженного дерева сорваны
    if (t.kind !== K_BOSS) g.slams = g.slams.filter((s) => s.tree !== t);
    damageTree(g, t, sec(frost ? W.frostSec : W.shockSec), false, col);
  } else {
    // волна пустоты: обычные деревья исчезают, крепким — половина здоровья, боссу — немного
    const part = t.kind === K_NORMAL ? 1 : t.kind === K_BOSS ? W.voidBoss : 0.5;
    damageTree(g, t, Math.max(1, Math.round(t.maxHp * part + 1)), false, col);
  }
  if (w.hits++ % 2 === 0) spawnSparks(g, t.u, t.v, 22, 5, SPARKS[w.kind], 150, P_STAR);
}

/** Сколько волн этого вида можно накопить. */
export function waveCap(n: number): number {
  return Math.min(CFG.waves.stackMax, 1 + n);
}

/** Время накопления одной волны с учётом повторных карточек. */
export function waveChargeTime(g: Game, k: WaveKind): number {
  return CFG.waves.cd[k] / (1 + 0.35 * Math.max(0, g.perks[k] - 1));
}

/** Пустить волну вперёд по тропе (по кнопке). Без вида — первая готовая. */
export function castWave(g: Game, kind?: WaveKind): boolean {
  const h = g.hero;
  if (g.phase !== 'play' || h.dead || g.chest.opened) return false;
  const k = kind ?? WAVE_KINDS.find((x) => g.perks[x] > 0 && g.waveCharge[x] >= 1);
  if (!k || g.perks[k] <= 0 || g.waveCharge[k] < 1) return false;
  g.waveCharge[k] -= 1;
  // фронт рождается чуть позади бобра: то, что стоит вплотную сбоку и сзади, тоже попадает под удар
  g.waves.push({ kind: k, u0: h.u - 40, u: h.u - 40, n: g.perks[k], hits: 0 });
  spawnRing(g, h.u, h.v, 10, 70, 0.35, WAVE_COLORS[k], 6);
  spawnSparks(g, h.u, h.v, 14, 10, SPARKS[k], 220, P_STAR);
  g.shake = Math.max(g.shake, 0.25);
  logEvent('wave', { kind: k, n: g.perks[k], tier: h.level });
  if (k === 'waveBlast') sfx.explosion();
  else sfx.zap(k === 'waveFrost');
  return true;
}

export function updateWaves(g: Game, dt: number): void {
  const W = CFG.waves;
  const h = g.hero;
  const active = g.phase === 'play' && !h.dead && !g.chest.opened;
  // круги на кнопках заполняются
  if (active) {
    for (const k of WAVE_KINDS) {
      const n = g.perks[k];
      if (n <= 0) continue;
      const before = g.waveCharge[k];
      g.waveCharge[k] = Math.min(waveCap(n), before + dt / waveChargeTime(g, k));
      if (before < 1 && g.waveCharge[k] >= 1) sfx.pickup();
    }
  }
  // фронты идут вперёд: всё живое между прежним и новым положением фронта получает удар, ровно один раз
  let keep = 0;
  for (let i = 0; i < g.waves.length; i++) {
    const w = g.waves[i];
    const from = w.u;
    const to = Math.min(w.u0 + W.reach[w.kind], from + W.speed * dt);
    w.u = to;
    const trees = g.trees;
    for (let j = lowerBound(trees, from); j < trees.length && trees[j].u <= to; j++) {
      if (trees[j].state === ALIVE && trees[j].u > from) strike(g, w, trees[j]);
    }
    for (const s of g.stumps) if (s.state === ALIVE && s.u > from && s.u <= to) strike(g, w, s);
    const b = g.boss;
    if (b && b.state === ALIVE && b.u > from && b.u <= to) strike(g, w, b);
    if (to < w.u0 + W.reach[w.kind]) g.waves[keep++] = w;
  }
  g.waves.length = keep;
}
