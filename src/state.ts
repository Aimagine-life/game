import { CFG } from './config';
import { mulberry32, type Rng } from './rng';
import { easeInOut } from './util';
import { generateWorld, type World } from './world';
import { Camera } from './render/camera';
import type { LevelDef } from './levels';
import { layoutLevel } from './levels';
import { ALIVE, updateTrees, witherTree, zoneOf, type Tree } from './entities/trees';
import { createHero, updateHero, type Hero } from './entities/hero';
import { updateWeapons, type Field, type Shot, type Zap } from './entities/weapons';
import { TIERS, trimRank, weaponLook, type WeaponId } from './arsenal';
import { flushLog, logEvent } from './log';
import { emit } from './bus';
import { syncMeta } from './economy/session';
import { grant } from './economy/wallet';
import type { ShopState } from './render/shop';
import { updateAllies, type Ally } from './entities/allies';
import { updateProjectiles, type Blast, type Bullet, type Rocket } from './entities/projectiles';
import { updateBills, type Bill } from './entities/money';
import { spawnRing, updateEffects, type DmgNum, type FloatText, type Particle, type PayBill, type Ring } from './entities/effects';
import { createStations, updateStations, PAD_ACTIVE, type Station } from './entities/stations';
import { createChest, updateChest, type Chest } from './entities/chest';
import { updateEnemies, type Cone, type Slam, type Stump } from './entities/enemies';
import { createWall, updateWall, type Wall } from './entities/wall';
import { createCaches, updateCaches, type Cache } from './entities/caches';
import { emptyPerks, type Choice, type Perks } from './entities/perks';
import { createBoss, updateBoss, type Boss } from './entities/boss';
import { WAVE_KINDS, updateWaves, type Wave, type WaveKind } from './entities/waves';
import { infoView, seenKey, type InfoKey } from './onboard';
import { sfx } from './audio';
import { NO_BONUS, addXp, billCoins, loadSave, metaBonus, starsFor, winCoins, loseCoins, writeSave, type LevelResult, type MetaBonus, type Save } from './meta';

export type Phase = 'menu' | 'intro' | 'play' | 'cards' | 'info' | 'won' | 'lost';


export interface Game {
  level: LevelDef;
  /** игра запущена с картой мира (прототип) */
  hasMenu: boolean;
  /** сохранение: монеты, звёзды, мастерская */
  save: Save;
  /** бонусы мастерской в этом забеге */
  bonus: MetaBonus;
  /** итог уровня (звёзды, монеты) для карточки победы/поражения */
  result: LevelResult | null;
  /** уже выданные утешительные монеты (чтобы не задвоить при «Ещё шансе») */
  coinsGiven: number;
  /** уже выданный опыт и новые уровни бобра за этот забег */
  xpGiven: number;
  /** чертежи, уже выданные за этот забег (всего и по оружию) */
  bpGiven: number;
  bpRun: Partial<Record<WeaponId, number>>;
  levelUps: number[];
  /** открытая панель на карте */
  panel: 'shop' | null;
  shop: ShopState;
  /** прокрутка карты мира (px); < -1e5 — встать на текущий уровень */
  mapScroll: number;
  mapVel: number;
  seed: number;
  /** ГПСЧ геймплея (урон, криты) */
  rng: Rng;
  /** ГПСЧ визуальных эффектов */
  fx: Rng;
  world: World;
  trees: Tree[];
  deco: Tree[];
  hero: Hero;
  allies: Ally[];
  bullets: Bullet[];
  /** снаряды, разряды и поля оружия из арсенала */
  shots: Shot[];
  zaps: Zap[];
  fields: Field[];
  rockets: Rocket[];
  blasts: Blast[];
  bills: Bill[];
  parts: Particle[];
  nums: DmgNum[];
  texts: FloatText[];
  rings: Ring[];
  payFx: PayBill[];
  stations: Station[];
  chest: Chest;
  // --- угрозы и карточки (прототип) ---
  stumps: Stump[];
  waves: Wave[];
  /** накопленные волны: целая часть — готовые, дробная — заполнение круга на кнопке */
  waveCharge: Record<WaveKind, number>;
  /** босс мира (на уровне с боссом) */
  boss: Boss | null;
  cones: Cone[];
  slams: Slam[];
  wall: Wall;
  caches: Cache[];
  perks: Perks;
  choice: Choice | null;
  lostT: number;
  /** «Ещё шанс» уже использован */
  revived: boolean;
  /** монеты за уровень уже удвоены (за рекламу) */
  doubled: boolean;
  /** что забег принёс из кладов (для карточки итога); в кошелёк это попадает сразу, при открытии */
  loot: { coins: number; amber: number; bp: number };
  shake: number;
  /** короткое напоминание над игрой (после окна-подсказки) */
  tip: { text: string; t: number } | null;
  /** открытое окно-подсказка (игра на паузе) */
  info: { key: InfoKey; t: number } | null;
  /** новые вещи, встреченные за шаг: показ окна при первой встрече */
  tipQueue: InfoKey[];
  money: number;
  moneyShown: number;
  moneyPop: number;
  earned: number;
  time: number;
  playTime: number;
  phase: Phase;
  introT: number;
  movedOnce: boolean;
  winT: number;
  flash: number;
  /** Защёлка подсказки «нужно улучшение». */
  needHint: boolean;
  cam: Camera;
  /** Ввод в экранных координатах, |move| <= 1 */
  move: { x: number; y: number };
  stats: { trees: number; purchases: string[]; time: number; dmgTaken: number; dmgDealt: number; dmgBy: Record<string, number> };
  /** журнал: время до следующего снимка, урон на прошлом снимке, зона героя на прошлом шаге */
  logT: number;
  logDmg: number;
  logZone: number;
}

export function createGame(seed: number, W: number, H: number, base: LevelDef, opts: { menu?: boolean; phase?: Phase } = {}): Game {
  // у каждого забега своя раскладка уровня (сторона станций, места кладов)
  const level = layoutLevel(base, seed + (base.seedOffset ?? 0));
  const gen = generateWorld(seed + (level.seedOffset ?? 0), level);
  const cam = new Camera();
  cam.setViewport(W, H);
  const g: Game = {
    level,
    hasMenu: !!opts.menu,
    save: loadSave(),
    bonus: { ...NO_BONUS },
    result: null,
    coinsGiven: 0,
    xpGiven: 0,
    bpGiven: 0,
    bpRun: {},
    levelUps: [],
    panel: null,
    shop: { tab: 'arsenal', sel: 'cone', boughtT: -9, taps: 0, tapT: -9 },
    mapScroll: -1e9,
    mapVel: 0,
    seed,
    rng: mulberry32(seed ^ 0x9e3779b9),
    fx: mulberry32(seed ^ 0x51ed270b),
    world: gen.world,
    trees: gen.trees,
    deco: gen.deco,
    hero: createHero(level),
    allies: [],
    bullets: [],
    shots: [],
    zaps: [],
    fields: [],
    rockets: [],
    blasts: [],
    bills: [],
    parts: [],
    nums: [],
    texts: [],
    rings: [],
    payFx: [],
    stations: createStations(level),
    chest: createChest(level),
    stumps: [],
    waves: [],
    waveCharge: Object.fromEntries(WAVE_KINDS.map((k) => [k, 0])) as Record<WaveKind, number>,
    boss: null,
    cones: [],
    slams: [],
    wall: { u: 0, active: false, t: 0 },
    caches: createCaches(level),
    perks: emptyPerks(),
    choice: null,
    lostT: 0,
    revived: false,
    doubled: false,
    loot: { coins: 0, amber: 0, bp: 0 },
    shake: 0,
    tip: null,
    info: null,
    tipQueue: [],
    money: 0,
    moneyShown: 0,
    moneyPop: 0,
    earned: 0,
    time: 0,
    playTime: 0,
    phase: opts.phase ?? 'intro',
    introT: 0,
    movedOnce: false,
    winT: 0,
    flash: 0,
    needHint: false,
    cam,
    move: { x: 0, y: 0 },
    stats: { trees: 0, purchases: [], time: 0, dmgTaken: 0, dmgDealt: 0, dmgBy: {} },
    logT: 0,
    logDmg: 0,
    logZone: 0,
  };
  g.wall = createWall(g);
  g.boss = createBoss(g);
  // бонусы мастерской — только в уровнях с угрозой (не в рекламном демо)
  if (__GAME__ && level.heroHp !== null) {
    // сутки или неделя могли смениться, пока игрок шёл по уровням подряд: задания, событие и оружие недели
    // сверяем на том сохранении, с которым пойдёт этот забег
    syncMeta(g.save);
    g.bonus = metaBonus(g.save);
    g.hero.weapon = g.save.weapon;
    g.hero.trim = trimRank(g.save.wlv[g.hero.weapon]);
    g.hero.look = weaponLook(g.save.wlv[g.hero.weapon]);
    g.hero.gear = { ...g.save.gear };
    g.hero.maxHp += g.bonus.hp;
    g.hero.hp = g.hero.maxHp;
    g.money = g.moneyShown = g.bonus.cash;
  }
  if (!opts.menu || opts.phase !== 'menu') {
    logEvent('level', {
      id: level.id,
      seed,
      weapon: g.hero.weapon,
      wlv: g.save.wlv[g.hero.weapon],
      beaver: g.save.level,
      hp: g.hero.maxHp,
      dmgK: +g.bonus.dmg.toFixed(2),
      rateK: +g.bonus.rate.toFixed(2),
      zones: level.zones.map((z) => `${z.from}:${z.hp[0]}-${z.hp[1]}`).join(' '),
    });
  }
  const f = followTarget(g);
  cam.u = f.u;
  cam.v = f.v;
  return g;
}

function followTarget(g: Game): { u: number; v: number } {
  const C = CFG.camera;
  return { u: g.hero.u + C.forwardBias + g.cam.leadU, v: g.hero.v + g.cam.leadV };
}

export function skipIntro(g: Game): void {
  if (g.phase !== 'intro') return;
  g.phase = 'play';
  const f = followTarget(g);
  g.cam.u = f.u;
  g.cam.v = f.v;
}

function updateCamera(g: Game, dt: number): void {
  const C = CFG.camera;
  const cam = g.cam;
  if (g.phase === 'intro') {
    // Пролёт к сундуку и обратно. У бесконечного забега финиша нет — камера стоит на бобре.
    const D = CFG.intro.duration;
    const t = g.introT;
    const a = followTarget(g);
    if (g.level.endless) {
      cam.u = a.u;
      cam.v = a.v;
      return;
    }
    const b = { u: g.chest.u - 20, v: g.chest.v };
    const t1 = D * 0.1;
    const t2 = D * 0.42;
    const t3 = D * 0.64;
    let k = 0;
    if (t < t1) k = 0;
    else if (t < t2) k = easeInOut((t - t1) / (t2 - t1));
    else if (t < t3) k = 1;
    else k = 1 - easeInOut(Math.min(1, (t - t3) / (D - t3)));
    cam.u = a.u + (b.u - a.u) * k;
    cam.v = a.v + (b.v - a.v) * k;
    return;
  }
  const h = g.hero;
  const kl = 1 - Math.exp(-3 * dt);
  const lu = Math.max(-C.leadMax, Math.min(C.leadMax, h.vu * C.leadK));
  const lv = Math.max(-C.leadMax * 0.5, Math.min(C.leadMax * 0.5, h.vv * C.leadK * 0.5));
  cam.leadU += (lu - cam.leadU) * kl;
  cam.leadV += (lv - cam.leadV) * kl;
  const f = followTarget(g);
  const k = 1 - Math.exp(-C.follow * dt);
  cam.u += (f.u - cam.u) * k;
  cam.v += (f.v - cam.v) * k;
}

/** Как часто писать снимок состояния в журнал, с. */
const LOG_EVERY = 5;

/**
 * Журнал боя: раз в LOG_EVERY секунд — снимок (чем и по кому стреляем, сколько урона нанесли), отдельно —
 * вход в новую зону и момент, когда оружие оказалось слабее зоны.
 */
function updateLog(g: Game, dt: number): void {
  if (g.level.heroHp === null || g.phase !== 'play') return;
  const h = g.hero;
  const zone = zoneOf(g.level, h.u);
  if (zone !== g.logZone) {
    g.logZone = zone;
    logEvent('zone', { zone, tier: h.level, power: powerLevel(g), weak: Math.min(zone, TIERS - 1) > powerLevel(g), money: Math.round(g.money) });
  }
  g.logT -= dt;
  if (g.logT > 0) return;
  g.logT = LOG_EVERY;
  const t = h.target;
  const perks = Object.entries(g.perks)
    .filter(([, n]) => n > 0)
    .map(([k, n]) => `${k}${n > 1 ? '×' + n : ''}`)
    .join(',');
  logEvent('snap', {
    t: Math.round(g.playTime),
    at: Math.round((100 * (h.u - g.level.start.u)) / (g.chest.u - g.level.start.u)) + '%',
    zone,
    weapon: h.weapon,
    tier: h.level,
    dps: Math.round((g.stats.dmgDealt - g.logDmg) / LOG_EVERY),
    target: t ? `z${t.zone} ${Math.round(t.hp)}/${t.maxHp}` : '-',
    hp: `${Math.round(h.hp)}/${h.maxHp}`,
    money: Math.round(g.money),
    allies: g.allies.map((a) => a.level).join(''),
    perks,
    wallGap: g.level.wall ? Math.round(h.u - g.wall.u) : null,
  });
  g.logDmg = g.stats.dmgDealt;
  flushLog();
  // прогресс заданий и события копится в памяти — раз в снимок кладём его на диск
  writeSave(g.save);
}

/** Один шаг логики. */
export function update(g: Game, dt: number): void {
  g.time += dt;
  if (g.phase === 'menu') {
    // инерция прокрутки карты
    if (Math.abs(g.mapVel) > 1) {
      g.mapScroll += g.mapVel * dt;
      g.mapVel *= Math.exp(-4 * dt);
    } else g.mapVel = 0;
    // фон меню: камера медленно плывёт вдоль тропы
    g.cam.u = g.level.start.u + 200 + ((g.time * 22) % (g.level.length - 600));
    g.cam.v = 0;
    return;
  }
  if (g.phase === 'intro') {
    g.introT += dt;
    if (g.introT >= CFG.intro.duration) {
      g.phase = 'play';
    }
    updateCamera(g, dt);
    return;
  }
  if (g.phase === 'cards') {
    // Выбор карточки: мир на паузе.
    if (g.choice) g.choice.t += dt;
    return;
  }
  if (g.phase === 'info') {
    // Окно-подсказка: мир на паузе.
    if (g.info) g.info.t += dt;
    return;
  }
  if (g.phase === 'lost') {
    g.lostT += dt;
    g.hero.deadT += dt;
    updateEffects(g, dt);
    g.shake = Math.max(0, g.shake - dt);
    updateCamera(g, dt);
    return;
  }
  if (!g.chest.opened) g.playTime += dt;
  updateHero(g, dt);
  updateAllies(g, dt);
  updateWaves(g, dt);
  updateEnemies(g, dt);
  updateBoss(g, dt);
  updateProjectiles(g, dt);
  updateWeapons(g, dt);
  updateTrees(g, dt);
  updateBills(g, dt);
  updateStations(g, dt);
  updateCaches(g, dt);
  updateChest(g, dt);
  updateWall(g, dt);
  updateNeedHint(g);
  updateLog(g, dt);
  updateTips(g, dt);
  updateEffects(g, dt);
  if (g.phase === 'won') g.winT += dt;
  g.shake = Math.max(0, g.shake - dt);

  // Счётчик плавно догоняет реальное значение.
  const diff = g.money - g.moneyShown;
  if (Math.abs(diff) < 1) g.moneyShown = g.money;
  else g.moneyShown += diff * Math.min(1, dt * 9) + Math.sign(diff) * Math.min(Math.abs(diff), 40 * dt);
  g.moneyPop = Math.max(0, g.moneyPop - dt * 5);
  g.flash = Math.max(0, g.flash - dt);
  updateCamera(g, dt);
}

/** Чертежи за итог забега: n штук случайного оружия (чьи — решает pickBlueprint), сразу в сохранение. */
function runBlueprints(g: Game, total: number): LevelResult['bp'] {
  // после «Ещё шанса» забег завершается второй раз: выдаём только разницу с уже выданным (как монеты и опыт)
  const n = total - g.bpGiven;
  if (n > 0) {
    g.bpGiven += n;
    for (const [id, k] of Object.entries(grant(g.save, { bpAny: n }, `level:${g.level.id}`).bp ?? {}) as [WeaponId, number][]) g.bpRun[id] = (g.bpRun[id] ?? 0) + k;
  }
  return Object.keys(g.bpRun).length ? { ...g.bpRun } : undefined;
}

/** Пройденные метры бесконечного забега. */
export function runMeters(g: Game): number {
  const E = g.level.endless;
  return E ? Math.max(0, Math.floor((g.hero.u - g.level.start.u) / E.unitsPerMeter)) : 0;
}

/** Игрок сам закончил бесконечный забег (кнопка «домой»): итог и карточка результата. */
export function endRun(g: Game): void {
  if (!g.level.endless || g.phase !== 'play') return;
  finishLevel(g, true);
  g.phase = 'won';
  g.winT = 0;
}

/** Итог уровня: звёзды и монеты в сохранение. */
export function finishLevel(g: Game, win: boolean): void {
  if (!__GAME__ || g.level.heroHp === null) return;
  logEvent(win ? 'win' : 'lose', { id: g.level.id, t: Math.round(g.playTime), tier: g.hero.level, hp: Math.round(g.hero.hp), trees: g.stats.trees, earned: g.earned, by: g.stats.dmgBy });
  flushLog();
  const s = g.save;
  const id = g.level.id;
  if (g.level.endless) {
    // бесконечный забег: звёзд нет, монеты — за метры; рекорд ведёт счётчик достижений (событие zen)
    const m = runMeters(g);
    const best = m > (s.stat.zenBest ?? 0);
    const coins = Math.max(0, Math.round(m * g.level.endless.coinsPerMeter * g.bonus.coinK) - g.coinsGiven);
    g.coinsGiven += coins;
    if (coins > 0) grant(s, { coins }, `level:${id}`);
    const xp = Math.max(0, Math.round(g.stats.trees * g.bonus.xpK) - g.xpGiven);
    g.levelUps.push(...addXp(s, xp));
    g.xpGiven += xp;
    const B = CFG.blueprints;
    g.result = { win: true, stars: 0, coins: g.coinsGiven, bills: 0, best, xp: g.xpGiven, levelUps: g.levelUps.slice(), bp: runBlueprints(g, Math.min(B.zenMax, Math.floor(m / B.zenPer))) };
    emit(s, 'zen', m, id);
    writeSave(s);
    return;
  }
  if (win) {
    const h = g.hero;
    const opened = g.caches.filter((c) => c.opened).length;
    const stars = starsFor(g.level, h.hp / h.maxHp, g.revived, opened);
    const first = !(s.stars[id] > 0);
    const bills = billCoins(g.level, g.earned, first);
    const coins = Math.max(0, Math.round((winCoins(g.level, stars, first) + bills) * g.bonus.coinK) - g.coinsGiven);
    const best = stars > (s.stars[id] ?? 0);
    s.stars[id] = Math.max(s.stars[id] ?? 0, stars);
    if (coins > 0) grant(s, { coins }, `level:${id}`);
    // опыт: срубленные деревья + бонус за звёзды
    const xp = Math.max(0, Math.round((g.stats.trees + 25 * stars) * g.bonus.xpK) - g.xpGiven);
    g.levelUps.push(...addXp(s, xp));
    g.xpGiven += xp;
    g.result = { win: true, stars, coins: coins + g.coinsGiven, bills, best, xp: g.xpGiven, levelUps: g.levelUps.slice(), bp: runBlueprints(g, CFG.blueprints.base + stars + (first ? CFG.blueprints.first : 0)) };
    emit(s, 'win', 1, id);
    emit(s, 'stars', stars, id);
    if (g.level.boss) emit(s, 'boss', 1, g.level.boss.name);
    if (g.stats.dmgTaken <= 0 && !g.revived) emit(s, 'perfect', 1, id);
  } else {
    const prog = (g.hero.u - g.level.start.u) / (g.chest.u - g.level.start.u);
    const coins = Math.max(0, loseCoins(g.level, prog) - g.coinsGiven);
    g.coinsGiven += coins;
    if (coins > 0) grant(s, { coins }, `level:${id}`);
    const xp = Math.max(0, Math.round(g.stats.trees * g.bonus.xpK) - g.xpGiven);
    g.levelUps.push(...addXp(s, xp));
    g.xpGiven += xp;
    g.result = { win: false, stars: 0, coins: g.coinsGiven, bills: 0, best: false, xp: g.xpGiven, levelUps: g.levelUps.slice(), bp: runBlueprints(g, CFG.blueprints.lose) };
    emit(s, 'lose', 1, id);
  }
  writeSave(s);
}

function updateTips(g: Game, dt: number): void {
  if (g.tip) {
    g.tip.t += dt;
    if (g.tip.t > 3.4) g.tip = null;
  }
  if (!g.tipQueue.length) return;
  const seen = g.save.seen;
  const fresh = g.tipQueue.filter((k, i, a) => a.indexOf(k) === i && !seen.includes(seenKey(g.level, k)));
  g.tipQueue.length = 0;
  // в рекламном демо окон нет; одно окно за раз, остальное покажется при следующей встрече
  if (!fresh.length || g.phase !== 'play' || g.hero.dead || g.level.heroHp === null) return;
  const key = fresh[0];
  seen.push(seenKey(g.level, key));
  writeSave(g.save);
  g.info = { key, t: 0 };
  g.phase = 'info';
  g.tip = null;
  sfx.card();
}

/** Закрыть окно-подсказку: игра продолжается, над ней короткое напоминание. */
export function closeInfo(g: Game): void {
  if (g.phase !== 'info' || !g.info) return;
  g.tip = { text: infoView(g.level, g.info.key).short, t: 0 };
  g.info = null;
  g.phase = 'play';
  g.hero.inv = Math.max(g.hero.inv, 0.4);
}

/** «Ещё шанс» после поражения (в полной игре — за просмотр рекламы). */
export function revive(g: Game): void {
  if (g.phase !== 'lost' || g.revived) return;
  const h = g.hero;
  g.revived = true;
  g.phase = 'play';
  h.dead = false;
  h.deadT = 0;
  h.hp = Math.round(h.maxHp * 0.6);
  h.inv = 2;
  g.cones.length = 0;
  g.slams.length = 0;
  for (const s of g.stumps) if (s.state === ALIVE && Math.hypot(s.u - h.u, s.v - h.v) < 220) witherTree(g, s);
  g.wall.u = Math.min(g.wall.u, h.u - 420);
  spawnRing(g, h.u, h.v, 10, 140, 0.6, '#7ee05a', 7);
  g.flash = 0.25;
}

export interface HintTarget {
  u: number;
  v: number;
  chest: boolean;
  /** Подсказка «не хватает силы»: площадка может быть ещё не по карману. */
  need?: boolean;
}

/** Станция «пройдена», если куплено что-то дальше или герой ушёл на две станции вперёд. */
function stationRelevant(g: Game, st: Station): boolean {
  const sts = g.stations;
  if (st.bought) return false;
  if (sts.some((s) => s.i > st.i && s.bought)) return false;
  const far = st.i + 2 < sts.length ? sts[st.i + 2].u : Infinity;
  return g.hero.u <= far + 60;
}

/** Сила героя: максимум из уровня оружия и уровней союзников. */
export function powerLevel(g: Game): number {
  let p = g.hero.level;
  for (const a of g.allies) p = Math.max(p, a.level);
  return p;
}

/**
 * Защёлка подсказки «нужно улучшение»: герой упёрся в дерево зоны, для которой слаб
 * (уровень L рассчитан на зону L-1). Сбрасывается покупкой.
 */
function updateNeedHint(g: Game): void {
  const h = g.hero;
  const t = h.target;
  if (g.needHint || !t || g.chest.opened) return;
  // выше последней ступени оружия расти некуда: в длинном забеге дальние зоны «слабостью» не считаются
  if (Math.min(t.zone, TIERS - 1) > powerLevel(g) && Math.hypot(t.u - h.u, t.v - h.v) < 90) {
    if (g.stations.some((st) => stationRelevant(g, st))) g.needHint = true;
  }
}

/** Куда указывает стрелка: ближайшая доступная площадка, затем сундук. */
export function hintTarget(g: Game): HintTarget | null {
  if (g.phase !== 'play' || g.chest.opened) return null;
  const h = g.hero;
  let best: HintTarget | null = null;
  let bd = Infinity;
  for (const st of g.stations) {
    if (!stationRelevant(g, st)) continue;
    for (const p of st.pads) {
      if (p.state !== PAD_ACTIVE) continue;
      const rem = p.price - p.paid;
      if (rem <= 0 || g.money < rem) continue;
      const d = Math.hypot(p.u - h.u, p.v - h.v);
      if (d < bd) {
        bd = d;
        best = { u: p.u, v: p.v, chest: false };
      }
    }
  }
  const c = g.chest;
  const bossAlive = !!g.boss && g.boss.state === ALIVE;
  const chestOk = !bossAlive && !g.level.boss && g.money >= c.price - c.paid;
  const nearChest = Math.hypot(c.u - h.u, c.v - h.v) < 450;
  if (chestOk && (!best || nearChest)) return { u: c.u, v: c.v, chest: true };
  if (best || !g.needHint) return best;
  // «Нужно улучшение»: самая дешёвая из актуальных станций, ближайшая площадка на ней.
  let need: Station | null = null;
  let rem = Infinity;
  for (const st of g.stations) {
    if (!stationRelevant(g, st)) continue;
    const r = Math.min(...st.pads.map((p) => p.price - p.paid));
    if (r < rem) {
      rem = r;
      need = st;
    }
  }
  if (!need) return null;
  let pad = need.pads[0];
  for (const p of need.pads) {
    if (Math.hypot(p.u - h.u, p.v - h.v) < Math.hypot(pad.u - h.u, pad.v - h.v)) pad = p;
  }
  return { u: pad.u, v: pad.v, chest: false, need: true };
}
