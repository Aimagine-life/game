// Мины: бобёр оставляет их сам, раз в несколько секунд (перки-карточки).
// Мина взводится, срабатывает от дерева/пня рядом или по таймеру и задевает всё вокруг.
import { CFG } from '../config';
import type { Game } from '../state';
import { sfx } from '../audio';
import { groundDist } from '../proj';
import { ALIVE, K_BOSS, K_NORMAL, damageTree, lowerBound, type Tree } from './trees';
import { spawnRing, spawnSparks, P_STAR } from './effects';

export type MineKind = 'mineBlast' | 'mineFrost' | 'mineShock' | 'mineVoid';

export interface Mine {
  u: number;
  v: number;
  kind: MineKind;
  t: number;
}

export const MINE_KINDS: MineKind[] = ['mineBlast', 'mineFrost', 'mineShock', 'mineVoid'];

export const MINE_COLORS: Record<MineKind, string> = {
  mineBlast: '#ff7a3d',
  mineFrost: '#7ad8ff',
  mineShock: '#ffe14a',
  mineVoid: '#c77dff',
};

/** Все цели в наземном радиусе от точки (деревья, пни, босс). */
function targetsIn(g: Game, u: number, v: number, R: number): Tree[] {
  const out: Tree[] = [];
  const trees = g.trees;
  for (let i = lowerBound(trees, u - R - 20); i < trees.length && trees[i].u < u + R + 20; i++) {
    const t = trees[i];
    if (t.state === ALIVE && groundDist(t.u - u, t.v - v) < R) out.push(t);
  }
  for (const s of g.stumps) if (s.state === ALIVE && groundDist(s.u - u, s.v - v) < R) out.push(s);
  const b = g.boss;
  if (b && b.state === ALIVE && groundDist(b.u - u, b.v - v) < R + 50 * b.scale) out.push(b);
  return out;
}

function detonate(g: Game, m: Mine): void {
  const M = CFG.mines;
  const n = g.perks[m.kind];
  const h = g.hero;
  const R = M.radius[m.kind];
  const list = targetsIn(g, m.u, m.v, R);
  const col = MINE_COLORS[m.kind];
  spawnRing(g, m.u, m.v, 10, R, 0.4, col, 6);
  if (m.kind === 'mineBlast') {
    // урон растёт вместе с оружием и числом взятых карточек
    const W = CFG.weapons[h.level];
    const dmg = W.dmg * W.bullets * M.blastK * (1 + 0.3 * (n - 1)) * g.bonus.dmg;
    for (const t of list) damageTree(g, t, Math.round(dmg), false, col);
    g.blasts.push({ u: m.u, v: m.v, t: 0, dur: CFG.ally.blastDur, rot: g.fx() * 6.28 });
    sfx.explosion();
  } else if (m.kind === 'mineFrost' || m.kind === 'mineShock') {
    const dur = (m.kind === 'mineFrost' ? M.frostDur : M.shockDur) * (1 + 0.25 * (n - 1));
    for (const t of list) {
      if (m.kind === 'mineFrost') t.frozenT = Math.max(t.frozenT, dur);
      else t.stunT = Math.max(t.stunT, dur);
      t.wind = 0;
      if (t.kind === K_BOSS) (t as Tree & { cd: number }).cd += m.kind === 'mineShock' ? 2 : 1.2;
    }
    // замахи и удары корнями обездвиженных деревьев сорваны
    g.slams = g.slams.filter((s) => !list.includes(s.tree) || s.tree.kind === K_BOSS);
    spawnSparks(g, m.u, m.v, 10, 12, m.kind === 'mineFrost' ? ['#d8f6ff', '#7ad8ff', '#ffffff'] : ['#ffe14a', '#ffffff'], 200, P_STAR);
    if (m.kind === 'mineShock') for (const t of list) damageTree(g, t, Math.round(CFG.weapons[h.level].dmg * 2), false, col);
    sfx.zap(m.kind === 'mineFrost');
  } else {
    // испаритель: обычные деревья исчезают, крепким — половина здоровья, боссу — немного
    for (const t of list) {
      const part = t.kind === K_NORMAL ? 1 : t.kind === K_BOSS ? M.voidBoss : 0.5;
      damageTree(g, t, Math.max(1, Math.round(t.maxHp * part + 1)), false, col);
    }
    spawnSparks(g, m.u, m.v, 20, 18, ['#c77dff', '#ffffff', '#5a2a8a'], 160, P_STAR);
    spawnRing(g, m.u, m.v, R, 6, 0.35, '#ffffff', 5);
    sfx.zap(false);
  }
}

export function updateMines(g: Game, dt: number): void {
  const M = CFG.mines;
  const h = g.hero;
  const active = g.phase === 'play' && !h.dead && !g.chest.opened;
  // бобёр оставляет мины
  if (active) {
    for (const k of MINE_KINDS) {
      const n = g.perks[k];
      if (n <= 0) continue;
      g.mineCd[k] -= dt;
      if (g.mineCd[k] <= 0) {
        g.mineCd[k] = M.cd[k] / (1 + 0.35 * (n - 1));
        g.mines.push({ u: h.u - 6, v: h.v + 4, kind: k, t: 0 });
        sfx.thud();
      }
    }
  }
  // срабатывание
  let w = 0;
  for (let i = 0; i < g.mines.length; i++) {
    const m = g.mines[i];
    m.t += dt;
    if (m.t > M.arm && (m.t > M.fuse || targetsIn(g, m.u, m.v, M.trigger).length > 0)) {
      detonate(g, m);
      continue;
    }
    if (m.u < g.wall.u) continue; // съедена Порослью
    g.mines[w++] = m;
  }
  g.mines.length = w;
}
