import { CFG } from './config';
import { mulberry32, pickWeighted, ri, rr, type Rng } from './rng';
import type { LevelDef } from './levels';
import { ALIVE, K_BOOMER, K_NORMAL, K_SHOOTER, K_SLAMMER, K_SPAWNER, zoneOf, type Tree } from './entities/trees';
import { SPECIES } from './content/species';

export interface Tuft {
  u: number;
  v: number;
  s: number;
}
export interface Patch {
  u: number;
  v: number;
  rx: number;
  ry: number;
}
export interface Vine {
  u: number;
  len: number;
  phase: number;
}
export interface Bush {
  u: number;
  v: number;
  r: number;
}
export interface Crack {
  u: number;
  h0: number;
  h1: number;
}

export interface World {
  edgeU0: number;
  edgeStep: number;
  /** v верхнего и нижнего зубчатого края травы в узлах edgeU0 + i*edgeStep */
  top: number[];
  bot: number[];
  tufts: Tuft[];
  patches: Patch[];
  vines: Vine[];
  bushes: Bush[];
  cracks: Crack[];
}

export interface Generated {
  world: World;
  trees: Tree[];
  deco: Tree[];
}

function makeTree(r: Rng, level: LevelDef, u: number, v: number, deco: boolean): Tree {
  const zone = zoneOf(level, u);
  const zd = level.zones[zone];
  const species = pickWeighted(r, zd.species);
  const variant = Math.floor(r() * SPECIES[species].variants.length);
  const [hpMin, hpMax] = zd.hp;
  const hp = Math.round(rr(r, hpMin, hpMax));
  const J = CFG.zones.rewardJitter;
  return {
    id: 0,
    u,
    v,
    species,
    variant,
    scale: rr(r, 0.92, 1.06) * (zone === 2 ? 1.1 : zone === 1 ? 1.04 : 1),
    flip: r() < 0.5,
    hp,
    maxHp: hp,
    reward: zd.reward + ri(r, -J, J),
    zone,
    state: ALIVE,
    hitT: 0,
    dieT: 0,
    bar: false,
    deco,
    lift: 0,
    kind: K_NORMAL,
    atkT: 0,
    wind: 0,
    burnT: 0,
    burnDps: 0,
    burnTick: 0,
    withered: false,
    fuse: 0,
    frozenT: 0,
    stunT: 0,
  };
}

/** Зона, где деревьев быть не должно: начало, нижняя половина до 700, поляны. */
function blocked(level: LevelDef, u: number, v: number): boolean {
  const T = level.trees;
  if (u < T.emptyUntil) return true;
  if (u < T.upperOnlyUntil && v > -6) return true;
  for (const st of level.stations) {
    if (Math.hypot(u - st.u, v) < T.stationClearing) return true;
  }
  if (Math.hypot(u - level.chest.u, v - level.chest.v) < CFG.trees.chestClearing) return true;
  for (const [cu, cv] of level.caches) {
    if (Math.hypot(u - cu, v - cv) < CFG.trees.cacheClearing) return true;
  }
  if (level.boss && Math.hypot(u - level.boss.u, v) < level.boss.arena) return true;
  return false;
}

export function generateWorld(seed: number, level: LevelDef): Generated {
  const r = mulberry32(seed);
  const P = CFG.path;
  const T = CFG.trees;
  const hw = P.halfWidth;
  // обычный уровень короче стандартной тропы; длинный (дзен) тянет тропу и её украшения за собой
  const drawTo = Math.max(P.drawTo, level.length + 1000);
  const stretch = (drawTo - P.drawFrom) / (P.drawTo - P.drawFrom);

  // Зубчатые края травы
  const n = Math.ceil((drawTo - P.drawFrom) / P.edgeStep) + 1;
  const top: number[] = [];
  const bot: number[] = [];
  for (let i = 0; i < n; i++) {
    const tooth = i % 2 === 0;
    top.push(-hw + (tooth ? -rr(r, 4, 8) : rr(r, 1, 4)));
    bot.push(hw + (tooth ? rr(r, 4, 8) : -rr(r, 1, 4)));
  }

  // Деревья: dart throwing с индивидуальной минимальной дистанцией 46–58.
  const target = ri(r, level.trees.countMin, level.trees.countMax);
  const pts: { u: number; v: number; md: number }[] = [];
  const cell = 60;
  const grid = new Map<number, number[]>();
  const key = (cu: number, cv: number): number => cu * 1000 + cv + 500;
  let attempts = 0;
  const maxAttempts = Math.max(60000, target * 30);
  while (pts.length < target && attempts < maxAttempts) {
    attempts++;
    const u = rr(r, level.trees.emptyUntil, level.length - 12);
    const v = rr(r, -hw + T.marginTop, hw - T.marginBottom);
    if (blocked(level, u, v)) continue;
    const md = rr(r, T.minDistMin, T.minDistMax);
    const cu = Math.floor(u / cell);
    const cv = Math.floor(v / cell);
    let ok = true;
    for (let a = cu - 1; a <= cu + 1 && ok; a++) {
      for (let b = cv - 1; b <= cv + 1 && ok; b++) {
        const list = grid.get(key(a, b));
        if (!list) continue;
        for (const j of list) {
          const p = pts[j];
          const need = Math.max(md, p.md);
          if ((p.u - u) * (p.u - u) + (p.v - v) * (p.v - v) < need * need) {
            ok = false;
            break;
          }
        }
      }
    }
    if (!ok) continue;
    const k = key(cu, cv);
    const list = grid.get(k);
    if (list) list.push(pts.length);
    else grid.set(k, [pts.length]);
    pts.push({ u, v, md });
  }
  pts.sort((a, b) => a.u - b.u);
  const trees = pts.map((p, i) => {
    const t = makeTree(r, level, p.u, p.v, false);
    t.id = i;
    return t;
  });

  // Атакующие деревья (только в уровнях с угрозой): крепче, богаче, со своей перезарядкой.
  const E = CFG.enemies;
  for (const t of trees) {
    const en = level.zones[t.zone].enemies;
    if (!en || t.u < level.trees.enemyFrom) continue;
    const x = r();
    const c1 = en.shooter;
    const c2 = c1 + en.slammer;
    const c3 = c2 + en.spawner;
    const c4 = c3 + (en.boomer ?? 0);
    const kind = x < c1 ? K_SHOOTER : x < c2 ? K_SLAMMER : x < c3 ? K_SPAWNER : x < c4 ? K_BOOMER : K_NORMAL;
    if (kind === K_NORMAL) continue;
    t.kind = kind;
    t.variant = level.biome.index; // облик врага — из биома уровня (номер в реестре)
    if (kind === K_BOOMER) {
      // бум-гриб не крепче обычного: его выгодно подстрелить издалека
      t.reward = Math.round(t.reward * 1.5);
      continue;
    }
    t.hp = t.maxHp = Math.round(t.maxHp * E.hpK);
    t.reward = Math.round(t.reward * E.rewardK);
    t.atkT = rr(r, 0.4, 2);
  }

  // Декоративная чаща за концами тропы (не цели, не препятствия: герой туда не дойдёт).
  const deco: Tree[] = [];
  const decoBand = (u0: number, u1: number): void => {
    for (let u = u0; u < u1; u += 40) {
      for (let v = -hw + 10; v < hw - 4; v += 42) {
        const t = makeTree(r, level, u + rr(r, -10, 10), v + rr(r, -12, 12), true);
        const kinds = level.biome.decoSpecies;
        t.species = kinds[Math.floor(r() * kinds.length)];
        t.variant = Math.floor(r() * SPECIES[t.species].variants.length);
        deco.push(t);
      }
    }
  };
  decoBand(-460, -26);
  decoBand(level.length + 14, level.length + 460);

  // Пучки травы и светлые пятна
  const tufts: Tuft[] = [];
  for (let i = 0; i < Math.round(300 * stretch); i++) {
    tufts.push({ u: rr(r, P.drawFrom + 600, drawTo - 600), v: rr(r, -hw + 12, hw - 10), s: rr(r, 0.8, 1.25) });
  }
  tufts.sort((a, b) => a.u - b.u);
  const patches: Patch[] = [];
  for (let i = 0; i < Math.round(70 * stretch); i++) {
    patches.push({ u: rr(r, P.drawFrom + 600, drawTo - 600), v: rr(r, -hw + 40, hw - 40), rx: rr(r, 30, 70), ry: rr(r, 14, 30) });
  }
  patches.sort((a, b) => a.u - b.u);

  // Лианы на обрыве
  const vines: Vine[] = [];
  for (let u = P.drawFrom; u < drawTo; u += rr(r, 26, 70)) {
    vines.push({ u, len: rr(r, 24, 92), phase: r() * 6.28 });
  }

  // Кусты на плато за скальной стеной
  const bushes: Bush[] = [];
  for (let u = P.drawFrom; u < drawTo; u += rr(r, 40, 110)) {
    bushes.push({ u, v: rr(r, -hw - 30, -hw - 120), r: rr(r, 9, 16) });
  }

  // Трещины в скале
  const cracks: Crack[] = [];
  for (let u = P.drawFrom; u < drawTo; u += rr(r, 50, 140)) {
    const h0 = rr(r, 6, 24);
    cracks.push({ u, h0, h1: Math.min(P.wallH - 6, h0 + rr(r, 12, 30)) });
  }

  return {
    world: { edgeU0: P.drawFrom, edgeStep: P.edgeStep, top, bot, tufts, patches, vines, bushes, cracks },
    trees,
    deco,
  };
}

/** v нижнего края травы при данном u (линейная интерполяция). */
export function edgeAt(arr: number[], w: World, u: number): number {
  const f = (u - w.edgeU0) / w.edgeStep;
  const i = Math.max(0, Math.min(arr.length - 2, Math.floor(f)));
  const k = Math.max(0, Math.min(1, f - i));
  return arr[i] + (arr[i + 1] - arr[i]) * k;
}
