// Волны (перки-карточки): у каждой взятой волны своя кнопка. Круг на кнопке заполняется, готовые волны копятся;
// тап — от бобра вперёд по тропе уходит фронт во всю её ширину и задевает всё, что встретит: деревья, пней, босса.
// Волны — реестр WAVES: запись задаёт название, цвет, темп, длину хода и то, что волна делает с целью.
// Рисунок фронта лежит рядом в src/render/wavefx.ts под тем же id. Новая волна — запись здесь и рисунок там.
import { CFG } from '../config';
import type { Game } from '../state';
import { sfx } from '../audio';
import { BASE_DPS } from '../arsenal';
import { logEvent } from '../log';
import { ALIVE, K_BOSS, K_NORMAL, damageTree, lowerBound, type Tree } from './trees';
import { spawnRing, spawnSparks, P_STAR } from './effects';

export type WaveKind = 'waveFire' | 'waveFrost' | 'waveSpikes' | 'waveWind' | 'waveRocks' | 'waveMeteor';

export interface Wave {
  kind: WaveKind;
  /** откуда пошла и где фронт сейчас (вдоль тропы) */
  u0: number;
  u: number;
  /** сколько карточек этой волны было взято в момент пуска: от этого зависит сила */
  n: number;
  hits: number;
}

/** Что волна знает о своей силе в момент удара. */
interface Hit {
  /** урон как столько секунд стрельбы оружием текущей мощности (с учётом числа карточек и прокачки) */
  sec: (s: number) => number;
  /** множитель длительности эффектов от числа карточек */
  long: number;
  color: string;
}

export interface WaveDef {
  id: WaveKind;
  title: string;
  /** что написано на карточке */
  desc: string;
  color: string;
  sparks: string[];
  /** время накопления одной волны, с (повторная карточка — быстрее на 35%) */
  cd: number;
  /** сколько фронт проходит вперёд по тропе и с какой скоростью */
  reach: number;
  speed: number;
  /** вес выпадения карточки (1 — как у обычного перка) */
  weight: number;
  /** фронт дошёл до цели */
  strike(g: Game, t: Tree, h: Hit): void;
  /** что ещё происходит в момент пуска */
  cast?(g: Game): void;
  sound(): void;
}

/** Обездвижить: дерево не атакует, уже начатые замахи сорваны. */
function hold(g: Game, t: Tree, field: 'frozenT' | 'stunT', dur: number, bossDelay: number): void {
  t[field] = Math.max(t[field], dur);
  t.wind = 0;
  if (t.kind === K_BOSS) (t as Tree & { cd: number }).cd += bossDelay;
  else g.slams = g.slams.filter((s) => s.tree !== t);
}

const W = (d: WaveDef): WaveDef => d;

export const WAVES: Record<WaveKind, WaveDef> = {
  waveFire: W({
    id: 'waveFire',
    title: 'Огненный вал',
    desc: 'Кнопка: стена огня уходит вперёд, жжёт всех на пути и поджигает',
    color: '#ff7a3d',
    sparks: ['#ffd23f', '#ff7a3d', '#ffffff'],
    cd: 6.5,
    reach: 420,
    speed: 520,
    weight: 1,
    strike(g, t, h) {
      damageTree(g, t, h.sec(2), false, h.color);
      if (t.state === ALIVE) {
        // догорает: ещё треть урона оружия в секунду
        t.burnDps = Math.max(t.burnT > 0 ? t.burnDps : 0, h.sec(0.33));
        if (t.burnT <= 0) t.burnTick = 0.5;
        t.burnT = Math.max(t.burnT, 3 * h.long);
      }
    },
    sound: () => sfx.explosion(),
  }),
  waveFrost: W({
    id: 'waveFrost',
    title: 'Ледяная волна',
    desc: 'Кнопка: вал холода морозит всех впереди — деревья не атакуют и получают больше урона',
    color: '#7ad8ff',
    sparks: ['#d8f6ff', '#7ad8ff', '#ffffff'],
    cd: 7.5,
    reach: 520,
    speed: 520,
    weight: 1,
    strike(g, t, h) {
      hold(g, t, 'frozenT', 3.5 * h.long, 1.2);
      damageTree(g, t, h.sec(0.5), false, h.color);
    },
    sound: () => sfx.zap(true),
  }),
  waveSpikes: W({
    id: 'waveSpikes',
    title: 'Шипы из земли',
    desc: 'Кнопка: из тропы рядами лезут шипы — бьют и прибивают врагов к месту',
    color: '#c9a26a',
    sparks: ['#e8d2a0', '#8a6a3b', '#ffffff'],
    cd: 7,
    reach: 460,
    speed: 440,
    weight: 1,
    strike(g, t, h) {
      hold(g, t, 'stunT', 2.5 * h.long, 1.6);
      damageTree(g, t, h.sec(1.5), false, h.color);
    },
    sound: () => sfx.slam(),
  }),
  waveWind: W({
    id: 'waveWind',
    title: 'Порыв ветра',
    desc: 'Кнопка: шквал сбивает врагам замах, сдувает пней и отбрасывает Поросль назад',
    color: '#bff0d8',
    sparks: ['#eafff4', '#bff0d8', '#ffffff'],
    cd: 8,
    reach: 620,
    speed: 720,
    weight: 1,
    strike(g, t, h) {
      hold(g, t, 'stunT', 1.2 * h.long, 0.8);
      damageTree(g, t, h.sec(0.4), false, h.color);
    },
    cast(g) {
      // Поросль отлетает назад, пни — вперёд, прочь от бобра
      if (g.level.wall && g.wall.active) g.wall.u -= CFG.waves.windPush;
      for (const s of g.stumps) if (s.state === ALIVE && s.u > g.hero.u - 60) s.u += CFG.waves.windStump;
    },
    sound: () => sfx.gust(),
  }),
  waveRocks: W({
    id: 'waveRocks',
    title: 'Камнепад',
    desc: 'Кнопка: по тропе катятся валуны — крепким деревьям и боссу достаётся вдвойне',
    color: '#a9a39a',
    sparks: ['#d8d2c6', '#7a746a', '#ffffff'],
    cd: 7.5,
    reach: 480,
    speed: 400,
    weight: 1,
    strike(g, t, h) {
      damageTree(g, t, h.sec(t.kind === K_NORMAL ? 1.3 : 2.9), false, h.color);
    },
    sound: () => sfx.slam(),
  }),
  waveMeteor: W({
    id: 'waveMeteor',
    title: 'Метеоритный дождь',
    desc: 'Редкая. Кнопка: с неба сыплются метеориты — самый сильный удар по всем впереди',
    color: '#ff5a8a',
    sparks: ['#ffd23f', '#ff5a8a', '#ffffff'],
    cd: 12,
    reach: 460,
    speed: 380,
    weight: 0.4,
    strike(g, t, h) {
      damageTree(g, t, h.sec(3.6), false, h.color);
      // каждый третий удар — со вспышкой взрыва: видно, что бьёт именно небо
      if (g.blasts.length < 6) g.blasts.push({ u: t.u, v: t.v, t: 0, dur: CFG.ally.blastDur, rot: g.fx() * 6.28 });
      g.shake = Math.max(g.shake, 0.18);
    },
    sound: () => sfx.explosion(),
  }),
};

export const WAVE_KINDS = Object.keys(WAVES) as WaveKind[];

/** Сколько волн этого вида можно накопить. */
export function waveCap(n: number): number {
  return Math.min(CFG.waves.stackMax, 1 + n);
}

/** Время накопления одной волны с учётом повторных карточек. */
export function waveChargeTime(g: Game, k: WaveKind): number {
  return WAVES[k].cd / (1 + 0.35 * Math.max(0, g.perks[k] - 1));
}

/** Пустить волну вперёд по тропе (по кнопке). Без вида — первая готовая. */
export function castWave(g: Game, kind?: WaveKind): boolean {
  const h = g.hero;
  if (g.phase !== 'play' || h.dead || g.chest.opened) return false;
  const k = kind ?? WAVE_KINDS.find((x) => g.perks[x] > 0 && g.waveCharge[x] >= 1);
  if (!k || g.perks[k] <= 0 || g.waveCharge[k] < 1) return false;
  const def = WAVES[k];
  g.waveCharge[k] -= 1;
  // фронт рождается чуть позади бобра: то, что стоит вплотную сбоку и сзади, тоже попадает под удар
  g.waves.push({ kind: k, u0: h.u - 40, u: h.u - 40, n: g.perks[k], hits: 0 });
  spawnRing(g, h.u, h.v, 10, 70, 0.35, def.color, 6);
  spawnSparks(g, h.u, h.v, 14, 10, def.sparks, 220, P_STAR);
  g.shake = Math.max(g.shake, 0.25);
  logEvent('wave', { kind: k, n: g.perks[k], tier: h.level });
  def.cast?.(g);
  def.sound();
  return true;
}

export function updateWaves(g: Game, dt: number): void {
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
    const def = WAVES[w.kind];
    const hit: Hit = {
      // сила растёт с мощностью оружия и числом взятых карточек
      sec: (s) => Math.round(BASE_DPS[h.level] * s * (1 + 0.3 * (w.n - 1)) * g.bonus.dmg),
      long: 1 + 0.25 * (w.n - 1),
      color: def.color,
    };
    const strike = (t: Tree): void => {
      def.strike(g, t, hit);
      if (w.hits++ % 2 === 0) spawnSparks(g, t.u, t.v, 22, 5, def.sparks, 150, P_STAR);
    };
    const from = w.u;
    const to = Math.min(w.u0 + def.reach, from + def.speed * dt);
    w.u = to;
    const trees = g.trees;
    for (let j = lowerBound(trees, from); j < trees.length && trees[j].u <= to; j++) {
      if (trees[j].state === ALIVE && trees[j].u > from) strike(trees[j]);
    }
    for (const s of g.stumps) if (s.state === ALIVE && s.u > from && s.u <= to) strike(s);
    const b = g.boss;
    if (b && b.state === ALIVE && b.u > from && b.u <= to) strike(b);
    if (to < w.u0 + def.reach) g.waves[keep++] = w;
  }
  g.waves.length = keep;
}
