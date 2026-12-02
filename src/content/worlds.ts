// Реестр миров: биом, план из 15 уровней (угрозы, Поросль, клады, боссы) и числа сложности.
// Все уровни строит один построитель buildLevel; карта, тесты и движок берут миры только отсюда.
// Новый мир — запись в WORLDS (и биом в src/content/biomes/, если он новый).
import type { BossDef, LevelDef, WallDef, ZoneDef } from '../levels';
import type { Save } from '../meta';
import type { Reward } from '../economy/wallet';
import { biomeById, type BiomeDef } from './biomes';

/** Доли атакующих деревьев в зоне: [стрелок, корнелом, дупло, взрывник]. */
export type Mix = [number, number, number, number];

/** Строка плана мира — один уровень. */
export interface PlanRow {
  name: string;
  /** подзаголовок интро (вторая строка) */
  subtitle: string;
  /** длина тропы */
  len: number;
  /** доли врагов по зонам (2 или 3 зоны) */
  en: Mix[];
  caches: number;
  /** номер скорости стены Поросли в tune.walls; null — Поросли нет */
  wall: number | null;
  /** босс в конце тропы вместо сундука (scale < 1 — мини-босс) */
  boss?: Omit<BossDef, 'u'>;
}

/** Числа сложности мира. Уровень n мира (1–15) крепчает и дорожает от этих чисел. */
export interface WorldTune {
  /** здоровье деревьев: множитель к базовой таблице зон и прибавка доли за каждый следующий уровень */
  hp: number;
  hpStep: number;
  /** награда за дерево: множитель */
  reward: number;
  /** цены станций и сундука: множитель и прибавка доли за уровень */
  price: number;
  priceStep: number;
  /** урон врагов и босса по бобру: множитель */
  threat: number;
  /** стены Поросли: план выбирает по номеру */
  walls: WallDef[];
  /** монеты за уровень: обычный (+ прибавка за номер уровня), мини-босс, босс */
  coins: number;
  coinsStep: number;
  coinsMiniBoss: number;
  coinsBoss: number;
}

export interface WorldDef {
  id: string;
  number: number;
  name: string;
  biome: BiomeDef;
  plan: PlanRow[];
  tune: WorldTune;
  /** id уровней по порядку: `w1-1` … `w1-15` */
  levels: string[];
  /** сквозной номер первого уровня мира (1, 16, …); от сквозного номера зависит лес уровня */
  first: number;
  /** сундуки звёзд на карте мира: открываются на равных долях всех звёзд мира (src/economy/starchest.ts) */
  chests: Reward[];
}

// ---------------- Мир 1 «Верда» ----------------
// Угрозы вводятся волнами: 1 — без врагов и Поросли, 2 — шишкомёты, 3 — Поросль, 4 — корнеломы, дальше по одной;
// на 8-м — мини-босс, на 15-м — босс мира.

const W1_PLAN: PlanRow[] = [
  // 1–2: без Поросли — освоиться и влюбиться; угрозы вводятся по одной
  { name: 'Опушка', subtitle: 'Лес первым начал. Стреляй и копи на сундук!', len: 2650, en: [[0, 0, 0, 0], [0, 0, 0, 0]], caches: 1, wall: null },
  { name: 'Тропинка', subtitle: 'Ель целится шишкой. Уйди с красного круга!', len: 2900, en: [[0.05, 0, 0, 0], [0.07, 0, 0, 0]], caches: 1, wall: null },
  { name: 'Чаща', subtitle: 'Сзади ползёт Поросль. Она не спешит — спеши ты.', len: 3150, en: [[0.07, 0, 0, 0], [0.09, 0, 0, 0], [0.11, 0, 0, 0]], caches: 2, wall: 0 },
  { name: 'Овраг', subtitle: 'Фиолетовые дубы бьют корнями. Обниматься не лезь.', len: 3250, en: [[0.08, 0.06, 0, 0], [0.1, 0.12, 0, 0], [0.12, 0.14, 0, 0]], caches: 2, wall: 1 },
  { name: 'Бурелом', subtitle: 'Поросль выпила кофе. Беги быстрее обычного!', len: 3300, en: [[0.09, 0.07, 0, 0], [0.12, 0.12, 0, 0], [0.13, 0.15, 0, 0]], caches: 2, wall: 2 },
  { name: 'Дупла', subtitle: 'Из дупел бегут пни. У них к тебе вопросы.', len: 3500, en: [[0.1, 0.06, 0, 0], [0.12, 0.12, 0.05, 0], [0.14, 0.14, 0.07, 0]], caches: 3, wall: 1 },
  { name: 'Старый лес', subtitle: 'Этот лес старше твоих проблем. И злее.', len: 3500, en: [[0.1, 0.07, 0.02, 0], [0.12, 0.12, 0.06, 0], [0.14, 0.14, 0.08, 0]], caches: 3, wall: 1 },
  {
    name: 'Страж',
    subtitle: 'Впереди Корневой Страж. Чувства юмора у него нет.',
    len: 2500,
    en: [[0.06, 0.04, 0, 0], [0.1, 0.08, 0.04, 0], [0.1, 0.1, 0.04, 0]],
    caches: 1,
    wall: 1,
    boss: { name: 'Корневой Страж', hp: 190000, arena: 230, scale: 0.78, patterns: ['ring', 'volley', 'summon'] },
  },
  { name: 'Смоляной бор', subtitle: 'Смоляки взрываются. Подстрели издалека и не дыши.', len: 3550, en: [[0.08, 0.05, 0, 0.12], [0.12, 0.1, 0.05, 0.12], [0.14, 0.12, 0.06, 0.12]], caches: 3, wall: 1 },
  { name: 'Янтарная роща', subtitle: 'Здесь взрывается почти всё. Остальное — тоже.', len: 3550, en: [[0.08, 0.05, 0, 0.16], [0.11, 0.1, 0.05, 0.16], [0.13, 0.12, 0.06, 0.16]], caches: 3, wall: 1 },
  { name: 'Сумрак', subtitle: 'В Сумраке не видно, кто тебя не любит. Все.', len: 3600, en: [[0.11, 0.08, 0, 0.08], [0.14, 0.12, 0.05, 0.1], [0.16, 0.14, 0.06, 0.1]], caches: 3, wall: 2 },
  { name: 'Гнилые топи', subtitle: 'Топи пахнут носками. Поросль пахнет хуже.', len: 3600, en: [[0.09, 0.06, 0.04, 0.08], [0.12, 0.1, 0.09, 0.1], [0.13, 0.12, 0.1, 0.1]], caches: 3, wall: 2 },
  { name: 'Корни', subtitle: 'Корни повсюду. Под ногами тоже корни.', len: 3650, en: [[0.09, 0.1, 0.02, 0.08], [0.12, 0.15, 0.06, 0.1], [0.13, 0.17, 0.07, 0.1]], caches: 3, wall: 2 },
  { name: 'Предгорье', subtitle: 'Последний рывок. Лес собрал всех, кого ты обидел.', len: 3700, en: [[0.11, 0.09, 0.03, 0.1], [0.14, 0.13, 0.07, 0.12], [0.16, 0.15, 0.08, 0.12]], caches: 3, wall: 3 },
  {
    name: 'Логово',
    subtitle: 'Гнилой Дуб ждёт. Он готовил речь триста лет.',
    len: 2600,
    en: [[0.06, 0.04, 0, 0.08], [0.1, 0.08, 0.04, 0.08], [0.1, 0.1, 0.04, 0.08]],
    caches: 1,
    wall: 1,
    boss: { name: 'Гнилой Дуб', hp: 520000, arena: 250, scale: 1, patterns: ['ring', 'volley', 'spikes', 'summon'] },
  },
];

const W1_TUNE: WorldTune = {
  hp: 1,
  hpStep: 0.015,
  reward: 1,
  price: 1,
  priceStep: 0.02,
  threat: 1,
  walls: [
    { startU: -300, speedBase: 20, speedPerU: 0.008, maxGap: 600, catchUp: 2.5, dps: 25 },
    { startU: -260, speedBase: 26, speedPerU: 0.009, maxGap: 520, catchUp: 3, dps: 34 },
    { startU: -260, speedBase: 29, speedPerU: 0.0095, maxGap: 490, catchUp: 3, dps: 36 },
    { startU: -260, speedBase: 31, speedPerU: 0.01, maxGap: 470, catchUp: 3, dps: 38 },
  ],
  coins: 100,
  coinsStep: 10,
  coinsMiniBoss: 220,
  coinsBoss: 320,
};

// ---------------- Мир 2 «Грибная луна» ----------------
// Игрок приходит с прокачкой после 15 уровней: Поросль с первого уровня, грибы крепче, враги бьют больнее.
// Облики врагов новые, поэтому их снова представляют по одному: 1 — плевуны, 2 — грибницы, 3 — бум-грибы,
// 4 — коммуналки; 5 — быстрая Поросль; дальше смеси с упором на один вид. 8 — мини-босс, 15 — босс.

const W2_PLAN: PlanRow[] = [
  { name: 'Кратер', subtitle: 'Луна мягкая и пахнет погребом. Поросль прилетела тем же рейсом.', len: 3200, en: [[0.06, 0, 0, 0], [0.08, 0, 0, 0], [0.1, 0, 0, 0]], caches: 2, wall: 0 },
  { name: 'Споровая падь', subtitle: 'Грибница бьёт из-под земли. Под землёй у неё всё схвачено.', len: 3300, en: [[0.07, 0.05, 0, 0], [0.1, 0.1, 0, 0], [0.12, 0.12, 0, 0]], caches: 2, wall: 1 },
  { name: 'Бум-поляна', subtitle: 'Бум-грибы лопаются от обиды. Обидеть их легко.', len: 3400, en: [[0.08, 0.05, 0, 0.12], [0.1, 0.1, 0, 0.14], [0.12, 0.12, 0, 0.14]], caches: 2, wall: 1 },
  { name: 'Коммуналка', subtitle: 'Из коммуналок бегут жильцы. Прописка у всех временная.', len: 3500, en: [[0.09, 0.06, 0.03, 0.08], [0.12, 0.11, 0.06, 0.1], [0.13, 0.13, 0.08, 0.1]], caches: 3, wall: 1 },
  { name: 'Лунный сквозняк', subtitle: 'На Луне Поросль весит меньше и бегает быстрее.', len: 3500, en: [[0.09, 0.07, 0.02, 0.08], [0.12, 0.12, 0.06, 0.1], [0.14, 0.14, 0.07, 0.1]], caches: 3, wall: 2 },
  { name: 'Погреба', subtitle: 'Здесь всё растёт в темноте. Особенно претензии.', len: 3550, en: [[0.1, 0.08, 0.03, 0.08], [0.13, 0.12, 0.07, 0.1], [0.15, 0.14, 0.08, 0.1]], caches: 3, wall: 2 },
  { name: 'Обратная сторона', subtitle: 'Обратная сторона Луны. Тебя и здесь не ждали.', len: 3600, en: [[0.11, 0.08, 0.04, 0.09], [0.14, 0.13, 0.07, 0.11], [0.16, 0.15, 0.08, 0.11]], caches: 3, wall: 2 },
  {
    name: 'Проходная',
    subtitle: 'Мухомор Двенадцатый, бывший король. Разжалован в вахтёры и очень обижен.',
    len: 2600,
    en: [[0.07, 0.05, 0.02, 0.06], [0.1, 0.09, 0.04, 0.08], [0.11, 0.11, 0.05, 0.08]],
    caches: 1,
    wall: 1,
    boss: { name: 'Мухомор Двенадцатый', hp: 800000, arena: 230, scale: 0.78, patterns: ['volley', 'spikes', 'summon'] },
  },
  { name: 'Пороховой погреб', subtitle: 'Бум-грибов больше, чем места. Не чихай.', len: 3600, en: [[0.08, 0.05, 0, 0.2], [0.11, 0.1, 0.05, 0.22], [0.13, 0.12, 0.06, 0.22]], caches: 3, wall: 2 },
  { name: 'Шляпный ряд', subtitle: 'Шляпки стоят рядами, как на рынке. Торг неуместен.', len: 3650, en: [[0.12, 0.1, 0.03, 0.1], [0.15, 0.14, 0.07, 0.12], [0.17, 0.16, 0.08, 0.12]], caches: 3, wall: 2 },
  { name: 'Грибной дождь', subtitle: 'Плевки летят со всех сторон. Зонт не поможет — бегай.', len: 3650, en: [[0.16, 0.06, 0.02, 0.08], [0.2, 0.1, 0.05, 0.1], [0.22, 0.12, 0.06, 0.1]], caches: 3, wall: 3 },
  { name: 'Плесневые топи', subtitle: 'Топи затянуло плесенью. Плесень затянуло Порослью.', len: 3700, en: [[0.1, 0.07, 0.06, 0.08], [0.13, 0.11, 0.1, 0.1], [0.14, 0.13, 0.11, 0.1]], caches: 3, wall: 3 },
  { name: 'Подземка', subtitle: 'Грибница проложила метро. Все линии ведут к тебе.', len: 3700, en: [[0.1, 0.13, 0.03, 0.08], [0.13, 0.17, 0.07, 0.1], [0.14, 0.19, 0.08, 0.1]], caches: 3, wall: 3 },
  { name: 'Ступени трона', subtitle: 'Последний подъём. Грибы выстроились в почётный караул.', len: 3750, en: [[0.12, 0.11, 0.04, 0.1], [0.15, 0.15, 0.08, 0.12], [0.17, 0.17, 0.09, 0.12]], caches: 3, wall: 4 },
  {
    name: 'Тронный кратер',
    subtitle: 'Мухомор Тринадцатый правит Луной. Двенадцатого ты уже видел.',
    len: 2700,
    en: [[0.07, 0.05, 0.02, 0.08], [0.1, 0.09, 0.04, 0.08], [0.11, 0.11, 0.05, 0.08]],
    caches: 1,
    wall: 1,
    boss: { name: 'Мухомор Тринадцатый', hp: 2200000, arena: 250, scale: 1, patterns: ['ring', 'volley', 'spikes', 'summon'] },
  },
];

const W2_TUNE: WorldTune = {
  hp: 2.6,
  hpStep: 0.03,
  reward: 1.15,
  price: 1.15,
  priceStep: 0.02,
  threat: 1.8,
  walls: [
    { startU: -280, speedBase: 24, speedPerU: 0.009, maxGap: 560, catchUp: 2.8, dps: 50 },
    { startU: -260, speedBase: 28, speedPerU: 0.0098, maxGap: 500, catchUp: 3, dps: 60 },
    { startU: -250, speedBase: 31, speedPerU: 0.0103, maxGap: 470, catchUp: 3.1, dps: 66 },
    { startU: -250, speedBase: 33, speedPerU: 0.0108, maxGap: 450, catchUp: 3.2, dps: 70 },
    { startU: -240, speedBase: 35, speedPerU: 0.0112, maxGap: 430, catchUp: 3.3, dps: 74 },
  ],
  coins: 250,
  coinsStep: 15,
  coinsMiniBoss: 450,
  coinsBoss: 650,
};

// ---------------- Мир 3 «Каньон Ой» ----------------
// Игрок приходит после 30 уровней: прокачка мастерской почти упёрлась в потолок, растёт только уровень бобра.
// Поэтому кактусы крепчают медленнее, чем грибы, а сложность — в угрозе: враги гуще и бьют больнее, Поросль быстрее.
// Облики новые: 1 — курьеры, 2 — агавы, 3 — горлянки, 4 — депо; 5 — быстрая Поросль; 6–7 — всё вместе;
// 8 — мини-босс; 9–13 — смеси с упором на один вид; 14 — всё и самая быстрая Поросль; 15 — босс.

const W3_PLAN: PlanRow[] = [
  { name: 'Пыльная обочина', subtitle: 'Солнце тут выгорело ещё до тебя. Поросль приехала загорать.', len: 3250, en: [[0.07, 0, 0, 0], [0.09, 0, 0, 0], [0.11, 0, 0, 0]], caches: 2, wall: 0 },
  { name: 'Сухое русло', subtitle: 'Агавы бьют всех, кого нет в списке. Тебя нет в списке.', len: 3350, en: [[0.08, 0.06, 0, 0], [0.1, 0.11, 0, 0], [0.12, 0.13, 0, 0]], caches: 2, wall: 1 },
  { name: 'Бахча', subtitle: 'Горлянки хлопают, как пробки на празднике. Праздник не твой.', len: 3450, en: [[0.08, 0.06, 0, 0.13], [0.1, 0.1, 0, 0.15], [0.12, 0.12, 0, 0.15]], caches: 2, wall: 1 },
  { name: 'Депо', subtitle: 'Перекати-поле ходит строго по расписанию. Расписание — на тебя.', len: 3550, en: [[0.09, 0.07, 0.03, 0.08], [0.12, 0.11, 0.07, 0.1], [0.14, 0.13, 0.08, 0.1]], caches: 3, wall: 1 },
  { name: 'Суховей', subtitle: 'Ветер дует в спину. К сожалению, Поросли тоже.', len: 3550, en: [[0.1, 0.07, 0.03, 0.08], [0.13, 0.12, 0.06, 0.1], [0.15, 0.14, 0.07, 0.1]], caches: 3, wall: 2 },
  { name: 'Ущелье Эхо', subtitle: 'Крикнешь «ой» — каньон ответит сорок раз. Молчи и стреляй.', len: 3600, en: [[0.1, 0.07, 0.02, 0.08], [0.14, 0.13, 0.07, 0.11], [0.16, 0.15, 0.08, 0.11]], caches: 3, wall: 2 },
  { name: 'Солончак', subtitle: 'Здесь всё просолено: земля, кактусы и их отношение к тебе.', len: 3650, en: [[0.12, 0.09, 0.04, 0.1], [0.15, 0.14, 0.08, 0.12], [0.17, 0.16, 0.09, 0.12]], caches: 3, wall: 2 },
  {
    name: 'Качалка',
    subtitle: 'Кактус-Юниор качается триста лет. Воду не пьёт — у него сушка.',
    len: 2700,
    en: [[0.08, 0.06, 0.02, 0.07], [0.11, 0.1, 0.04, 0.09], [0.12, 0.12, 0.05, 0.09]],
    caches: 1,
    wall: 1,
    boss: { name: 'Кактус-Юниор', hp: 1000000, arena: 230, scale: 0.78, patterns: ['ring', 'spikes', 'summon'] },
  },
  { name: 'Салютный овраг', subtitle: 'Горлянок столько, что каньон празднует без повода. Повод — ты.', len: 3650, en: [[0.09, 0.06, 0, 0.22], [0.12, 0.11, 0.05, 0.24], [0.14, 0.13, 0.06, 0.24]], caches: 3, wall: 2 },
  { name: 'Кактусовая аллея', subtitle: 'Кактусы высажены рядами, как в парке. Скамейки тоже колючие.', len: 3700, en: [[0.13, 0.11, 0.04, 0.11], [0.16, 0.15, 0.08, 0.13], [0.18, 0.17, 0.09, 0.13]], caches: 3, wall: 3 },
  { name: 'Почтовый тракт', subtitle: 'Курьеры везут колючки со всего каньона. От доставки не отказаться.', len: 3700, en: [[0.18, 0.07, 0.02, 0.09], [0.22, 0.11, 0.05, 0.11], [0.24, 0.13, 0.06, 0.11]], caches: 3, wall: 2 },
  { name: 'Узловая', subtitle: 'Узловая станция перекати-поля. Все пересадки — на тебе.', len: 3750, en: [[0.11, 0.08, 0.07, 0.09], [0.14, 0.12, 0.11, 0.11], [0.15, 0.14, 0.12, 0.11]], caches: 3, wall: 3 },
  { name: 'Фейсконтроль', subtitle: 'Агав на входе больше, чем гостей. Гость один — ты.', len: 3750, en: [[0.11, 0.15, 0.03, 0.09], [0.14, 0.19, 0.07, 0.11], [0.15, 0.21, 0.08, 0.11]], caches: 3, wall: 3 },
  { name: 'Пекло', subtitle: 'Солнце выгорело, но печёт по старой памяти. Последний подъём.', len: 3800, en: [[0.12, 0.11, 0.04, 0.1], [0.15, 0.15, 0.08, 0.12], [0.17, 0.17, 0.09, 0.12]], caches: 3, wall: 4 },
  {
    name: 'Пьедестал',
    subtitle: 'Абсолютный Кактус тысячу лет на сушке. Юниор был у него разминкой.',
    len: 2800,
    en: [[0.08, 0.06, 0.02, 0.09], [0.11, 0.1, 0.04, 0.09], [0.12, 0.12, 0.05, 0.09]],
    caches: 1,
    wall: 1,
    boss: { name: 'Абсолютный Кактус', hp: 2700000, arena: 250, scale: 1, patterns: ['ring', 'volley', 'spikes', 'summon'] },
  },
];

const W3_TUNE: WorldTune = {
  hp: 3.8,
  hpStep: 0.013,
  reward: 1.3,
  price: 1.3,
  priceStep: 0.02,
  threat: 2.4,
  walls: [
    { startU: -270, speedBase: 26, speedPerU: 0.0095, maxGap: 540, catchUp: 2.9, dps: 62 },
    { startU: -255, speedBase: 30, speedPerU: 0.0101, maxGap: 490, catchUp: 3.1, dps: 72 },
    { startU: -245, speedBase: 32, speedPerU: 0.0106, maxGap: 460, catchUp: 3.2, dps: 78 },
    { startU: -245, speedBase: 34, speedPerU: 0.011, maxGap: 440, catchUp: 3.3, dps: 82 },
    { startU: -235, speedBase: 36, speedPerU: 0.0114, maxGap: 420, catchUp: 3.4, dps: 86 },
  ],
  coins: 400,
  coinsStep: 20,
  coinsMiniBoss: 700,
  coinsBoss: 1000,
};

/** Записи миров без вычисляемых полей (levels, first). */
// в рекламном демо миров нет: там один уровень DEMO (src/levels.ts)
const SPECS: Omit<WorldDef, 'levels' | 'first'>[] = __GAME__
  ? [
      {
        id: 'w1',
        number: 1,
        name: 'Верда',
        biome: biomeById('forest'),
        plan: W1_PLAN,
        tune: W1_TUNE,
        chests: [{ coins: 300, bpAny: 8 }, { amber: 15, bpAny: 12 }, { amber: 30, coins: 600, bpAny: 20 }],
      },
      {
        id: 'w2',
        number: 2,
        name: 'Грибная луна',
        biome: biomeById('mushroom'),
        plan: W2_PLAN,
        tune: W2_TUNE,
        chests: [{ coins: 600, bpAny: 12 }, { amber: 25, bpAny: 16 }, { amber: 45, coins: 1200, bpAny: 26 }],
      },
      {
        id: 'w3',
        number: 3,
        name: 'Каньон Ой',
        biome: biomeById('canyon'),
        plan: W3_PLAN,
        tune: W3_TUNE,
        chests: [{ coins: 1000, bpAny: 16 }, { amber: 35, bpAny: 20 }, { amber: 60, coins: 2000, bpAny: 32 }],
      },
    ]
  : [];

export const WORLDS: WorldDef[] = [];
for (const s of SPECS) {
  const prev = WORLDS[WORLDS.length - 1];
  WORLDS.push({ ...s, levels: s.plan.map((_, i) => `${s.id}-${i + 1}`), first: prev ? prev.first + prev.plan.length : 1 });
}

/** Собрать уровень n (1…15) мира из строки плана: раскладка зон, станций, кладов, цены. */
export function buildLevel(world: WorldDef, n: number, lengthK = 1): LevelDef {
  const row = world.plan[n - 1];
  const T = world.tune;
  // lengthK растягивает или сжимает уровень целиком: зоны, станции, клады и сундук стоят в долях длины
  const L = Math.round(row.len * lengthK);
  const f = T.hp * (1 + T.hpStep * (n - 1)); // деревья понемногу крепчают к концу мира
  const hp = (a: number, b: number): [number, number] => [Math.round(a * f), Math.round(b * f)];
  const reward = (x: number): number => Math.round(x * T.reward);
  const zw = world.biome.zoneSpecies;
  const enemies = (m: Mix): ZoneDef['enemies'] => ({ shooter: m[0], slammer: m[1], spawner: m[2], boomer: m[3] });
  const boss = !!row.boss;
  const last = n === world.plan.length;
  const three = row.en.length === 3;
  const z1 = Math.round(L * (boss ? 0.315 : three ? 0.37 : 0.49));
  const z2 = Math.round(L * (boss ? 0.54 : 0.685));
  const zones: ZoneDef[] = [
    { from: 0, hp: hp(45, 80), reward: reward(boss ? 120 : 100), species: zw[0], enemies: enemies(row.en[0]) },
    { from: z1, hp: hp(three ? 700 : 450, three ? 1200 : 810), reward: reward(boss ? 240 : 200), species: zw[1], enemies: enemies(row.en[1]) },
  ];
  if (three) zones.push({ from: z2, hp: hp(6500, 11000), reward: reward(boss ? 360 : 300), species: zw[2], enemies: enemies(row.en[2]) });
  const pk = T.price * (1 + T.priceStep * (n - 1));
  const price = (x: number): number => Math.round((x * pk) / 50) * 50;
  let stations: { u: number; price: number }[];
  if (boss) {
    stations = [
      { u: Math.round(L * 0.215), price: price(400) },
      { u: z1, price: price(1000) },
      { u: z2, price: price(2400) },
      { u: z2 + Math.round(L * 0.146), price: price(4000) },
    ];
  } else if (!three) {
    stations = [
      { u: Math.round(L * 0.2), price: price(500) },
      { u: z1, price: price(1500) },
      { u: z1 + Math.round(L * 0.23), price: price(2400) },
    ];
  } else {
    stations = [
      { u: Math.round(L * 0.16), price: price(500) },
      { u: z1, price: price(1500) },
      { u: Math.round((z1 + z2) / 2), price: price(2600) },
      { u: z2, price: price(4000) },
    ];
    if (n >= 6) stations.push({ u: z2 + Math.round(L * 0.16), price: price(5500) });
  }
  const caches: [number, number][] = [];
  for (let i = 0; i < row.caches; i++) {
    const u = row.caches === 1 ? L * (boss ? 0.4 : 0.37) : L * (0.28 + (0.5 * i) / (row.caches - 1));
    caches.push([Math.round(u), i % 2 === 0 ? 112 : -112]);
  }
  const chestPrice = boss ? 0 : !three ? price(3000) : price(4500 + 100 * Math.max(0, n - 3));
  const nextWorld = WORLDS[WORLDS.indexOf(world) + 1];
  return {
    id: world.levels[n - 1],
    world: world.id,
    number: n,
    name: row.name,
    biome: world.biome,
    // после босса мира «Дальше» ведёт в следующий мир
    next: last ? nextWorld?.levels[0] : world.levels[n],
    coins: boss ? (last ? T.coinsBoss : T.coinsMiniBoss) : T.coins + T.coinsStep * (n - 1),
    seedOffset: (world.first + n - 1) * 7919,
    subtitle: row.subtitle,
    length: L,
    start: { u: 40, v: 0 },
    zones,
    trees: {
      countMin: Math.round((L - 170) * 0.058),
      countMax: Math.round((L - 170) * 0.062),
      emptyUntil: 170,
      upperOnlyUntil: 0,
      enemyFrom: n <= 2 ? 420 : 360,
      stationClearing: boss ? 112 : 118,
    },
    stations,
    stationMode: 'cards',
    chest: { u: L - (boss ? 180 : 170), v: 0, price: chestPrice },
    caches,
    heroHp: boss ? 120 : 100,
    threat: T.threat,
    wall: row.wall === null ? null : T.walls[row.wall],
    boss: row.boss ? { ...row.boss, u: L - 360 } : undefined,
  };
}

/** Мир открыт: первый — всегда, следующий — после победы над боссом предыдущего (последний уровень мира). */
export function worldUnlocked(save: Pick<Save, 'stars'>, world: WorldDef): boolean {
  const i = WORLDS.indexOf(world);
  if (i <= 0) return true;
  const prev = WORLDS[i - 1];
  return (save.stars[prev.levels[prev.levels.length - 1]] ?? 0) > 0;
}
