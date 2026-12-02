// Арсенал: 20 видов оружия. Здесь только данные и расчёт силы; поведение — в entities/weapons.ts,
// рисунки в лапах — в render/weapons/, снаряды и эффекты — в render/weaponfx.ts.
//
// Баланс держится на «бюджете урона»: у каждой ступени (0–3, её поднимают станции на уровне) есть базовый
// урон в секунду — как у Шишкострела. Любое оружие тратит за выстрел BASE_DPS × перезарядка × power × редкость,
// а дальше делит это по-своему: веером, по линии, по площади.
import { CFG } from './config';

export const WEAPON_IDS = [
  'cone',
  'acorn',
  'bow',
  'resin',
  'saw',
  'slipper',
  'goose',
  'icicle',
  'zeus',
  'micro',
  'catbag',
  'sword',
  'disco',
  'blaster',
  'pointer',
  'rail',
  'hole',
  'nuke',
  'moon',
  'eraser',
] as const;
export type WeaponId = (typeof WEAPON_IDS)[number];

/** Как оружие стреляет (реализация — entities/weapons.ts). */
export type FireKind =
  | 'bullet' // прицельные пули (Шишкострел — старый код)
  | 'fan' // веер дроби, каждая дробина бьёт первое дерево на пути
  | 'pierce' // снаряд пробивает всех на линии
  | 'lob' // навесной снаряд, взрыв по площади
  | 'aura' // ближний бой: всё в радиусе вокруг бобра
  | 'boomerang' // летит туда и обратно, бьёт на обоих путях
  | 'swarm' // самонаводящиеся, после удара ищут следующую цель
  | 'chain' // молния прыгает по соседним деревьям
  | 'stream' // конус перед бобром, бьёт непрерывно
  | 'rays' // несколько мгновенных лучей по разным целям
  | 'beam' // луч прожигает всех на линии
  | 'hole' // сингулярность: висит и перемалывает всё вокруг
  | 'orbital' // удар с орбиты по площади с задержкой
  | 'erase'; // кольцо от бобра стирает всё, до чего дойдёт

/**
 * Бонус «дальше и шире» (перк ricochet) у каждого оружия свой:
 * bounce — снаряд отскакивает в соседнее дерево; area — шире радиус; count — больше прыжков или лучей;
 * wide — шире конус или луч; pecks — больше клевков.
 */
export type ReachKind = 'bounce' | 'area' | 'count' | 'wide' | 'pecks';

export const RARITY_NAMES = ['Обычное', 'Редкое', 'Эпическое', 'Легендарное'] as const;
export const RARITY_COLORS = ['#8a9a6a', '#4aa3e0', '#b06be0', '#f0a020'] as const;
/** со ступенью оружие стреляет чаще */
const TIER_CD = [1, 0.94, 0.88, 0.82] as const;

export interface WeaponDef {
  id: WeaponId;
  /** короткое имя для карточек на уровне */
  short: string;
  name: string;
  /** шутка в карточке */
  joke: string;
  /** как у этого оружия называются бонусы урона, темпа и дальности на уровне (перки heavy, rapid, range) */
  heavy: string;
  rapid: string;
  far: string;
  /** аналог бонуса «дальше и шире» для этого оружия: что именно он делает и как называется */
  reach: { kind: ReachKind; title: string; desc: string };
  /** что делает, одной строкой */
  how: string;
  rarity: 0 | 1 | 2 | 3;
  kind: FireKind;
  /** цена открытия в монетах и нужный уровень бобра */
  price: number;
  needLevel: number;
  /** перезарядка на ступени 0, с */
  cd: number;
  /** дальность, на которой бобёр выбирает цель */
  range: number;
  /** доля бюджета урона за выстрел: для одиночных — по цели, для вееров и роёв — на весь залп в одну цель */
  power: number;
  /** снаряды / цели / прыжки по ступеням */
  n?: readonly [number, number, number, number];
  /** радиус взрыва, ауры, сингулярности */
  radius?: number;
  /** поджог: доля базового урона в секунду */
  burn?: number;
  /** заморозка, с */
  freeze?: number;
  /** цвет заряда по ступеням и светлая сердцевина */
  colors: readonly [string, string, string, string];
  core: string;
}

const W = (d: WeaponDef): WeaponDef => d;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  cone: W({
    id: 'cone',
    short: 'Шишкострел',
    name: 'Шишкострел',
    joke: 'Классика. Шишки бесплатные, лес сам виноват.',
    heavy: 'Тяжёлые шишки',
    rapid: 'Скорострельность',
    far: 'Дальнобойные шишки',
    reach: { kind: 'bounce', title: 'Рикошет', desc: 'Шишка отскакивает в соседнее дерево (50% урона)' },
    how: 'Точные очереди по ближайшему дереву.',
    rarity: 0,
    kind: 'bullet',
    price: 0,
    needLevel: 1,
    cd: 0.33,
    range: 300,
    power: 1,
    colors: ['#fff3a0', '#5fd0ff', '#ff9a2e', '#ff2f6d'],
    core: '#ffffff',
  }),
  acorn: W({
    id: 'acorn',
    short: 'Дробовик',
    name: 'Дробовик «Жёлудь в лоб»',
    joke: 'Стреляет желудями. Дубы считают это каннибализмом и подали жалобу.',
    heavy: 'Жёлуди покрупнее',
    rapid: 'Быстрая перезарядка',
    far: 'Длинный ствол',
    reach: { kind: 'bounce', title: 'Прыгучие жёлуди', desc: 'Жёлудь отскакивает в соседнее дерево (50% урона)' },
    how: 'Веер дроби. Чем ближе, тем больнее.',
    rarity: 0,
    kind: 'fan',
    price: 150,
    needLevel: 2,
    cd: 0.62,
    range: 210,
    power: 1.3,
    n: [5, 6, 7, 9],
    colors: ['#c98a4a', '#e0a050', '#ffb03a', '#ffd23f'],
    core: '#fff1d6',
  }),
  bow: W({
    id: 'bow',
    short: 'Арбалет',
    name: 'Арбалет «Зубочистка»',
    joke: 'Прошивает лес насквозь, как неловкая пауза — семейный ужин.',
    heavy: 'Зубочистка из дуба',
    rapid: 'Лёгкий взвод',
    far: 'Тетива потуже',
    reach: { kind: 'bounce', title: 'Зубочистка с отскоком', desc: 'Отскакивает в соседнее дерево (50% урона)' },
    how: 'Болт пробивает все деревья на линии. Бьёт далеко.',
    rarity: 0,
    kind: 'pierce',
    price: 250,
    needLevel: 2,
    cd: 0.7,
    range: 430,
    power: 0.8,
    colors: ['#e8d9b0', '#bfe8ff', '#ffd27a', '#ff9ad0'],
    core: '#ffffff',
  }),
  resin: W({
    id: 'resin',
    short: 'Смоломёт',
    name: 'Смоломёт «Липкий четверг»',
    joke: 'Плюётся горящей смолой. Отстирать нельзя, проще сжечь лес.',
    heavy: 'Смола погуще',
    rapid: 'Насос помощнее',
    far: 'Напор посильнее',
    reach: { kind: 'area', title: 'Лужа пошире', desc: 'Смола накрывает площадь на 30% шире' },
    how: 'Сгусток поджигает дерево и всех соседей.',
    rarity: 0,
    kind: 'lob',
    price: 350,
    needLevel: 3,
    cd: 0.6,
    range: 290,
    power: 0.35,
    radius: 58,
    burn: 0.8,
    colors: ['#e0902a', '#ffa53a', '#ff7a2e', '#ff4a2e'],
    core: '#ffe9a8',
  }),
  saw: W({
    id: 'saw',
    short: 'Бензопила',
    name: 'Бензопила «Нежность»',
    joke: 'Только ближний бой, только объятия. Прежний владелец машет вам оставшейся рукой.',
    heavy: 'Заточенная цепь',
    rapid: 'Больше оборотов',
    far: 'Вытянутые лапы',
    reach: { kind: 'area', title: 'Длинная шина', desc: 'Пила достаёт на 30% дальше' },
    how: 'Пилит всё вплотную вокруг бобра. Очень больно, очень близко.',
    rarity: 0,
    kind: 'aura',
    price: 450,
    needLevel: 3,
    cd: 0.14,
    range: 74,
    power: 1.5,
    radius: 74,
    colors: ['#d9dde6', '#ffd23f', '#ff9a2e', '#ff4a4a'],
    core: '#ffffff',
  }),
  slipper: W({
    id: 'slipper',
    short: 'Тапок',
    name: 'Бабушкин тапок',
    joke: 'Летит, бьёт, возвращается. От него ещё никто не уходил.',
    heavy: 'Подошва со свинцом',
    rapid: 'Лёгкая рука',
    far: 'Замах пошире',
    reach: { kind: 'bounce', title: 'Тапок-рецидивист', desc: 'После удара отлетает в соседнее дерево (50% урона)' },
    how: 'Бумеранг: бьёт всех на пути туда и обратно.',
    rarity: 0,
    kind: 'boomerang',
    price: 550,
    needLevel: 4,
    cd: 0.95,
    range: 250,
    power: 0.62,
    colors: ['#c0564a', '#4a8ac0', '#7a4ac0', '#ffd23f'],
    core: '#fff1d6',
  }),
  goose: W({
    id: 'goose',
    short: 'Гусь',
    name: 'Гусь возмездия',
    joke: 'Гусь не патрон. Гусь — образ жизни. Клюёт всех по очереди и ни о чём не жалеет.',
    heavy: 'Гусь не в духе',
    rapid: 'Гусь на кофе',
    far: 'Гусь-путешественник',
    reach: { kind: 'pecks', title: 'Гусь не наелся', desc: 'Ещё один клевок за вылет' },
    how: 'Гусь сам находит цель, клюёт и летит к следующей.',
    rarity: 1,
    kind: 'swarm',
    price: 800,
    needLevel: 5,
    cd: 0.9,
    range: 330,
    power: 1.25,
    n: [1, 1, 1, 2],
    colors: ['#ffffff', '#fff1d6', '#ffe14a', '#ff9a2e'],
    core: '#ffffff',
  }),
  icicle: W({
    id: 'icicle',
    short: 'Сосулька',
    name: 'Сосулька судьбы',
    joke: 'Упала с крыши ЖЭКа, обрела сознание и цель. Замораживает и врагов, и разговор.',
    heavy: 'Сосулька потолще',
    rapid: 'Сквозняк',
    far: 'Попутный ветер',
    reach: { kind: 'bounce', title: 'Осколки', desc: 'Осколок отлетает в соседнее дерево (50% урона)' },
    how: 'Ледяные осколки замораживают: дерево не атакует и получает больше урона.',
    rarity: 1,
    kind: 'bullet',
    price: 950,
    needLevel: 5,
    cd: 0.4,
    range: 300,
    power: 0.85,
    n: [1, 2, 2, 3],
    freeze: 1,
    colors: ['#bfeaff', '#8ad8ff', '#6ac0ff', '#e0f6ff'],
    core: '#ffffff',
  }),
  zeus: W({
    id: 'zeus',
    short: 'Розетка',
    name: 'Розетка Зевса',
    joke: '220 вольт божественного гнева. Заземления нет, совести тоже.',
    heavy: '380 вольт',
    rapid: 'Розеток побольше',
    far: 'Провод подлиннее',
    reach: { kind: 'count', title: 'Удлинитель', desc: 'Молния прыгает ещё на 2 дерева' },
    how: 'Молния прыгает с дерева на дерево.',
    rarity: 1,
    kind: 'chain',
    price: 1100,
    needLevel: 6,
    cd: 0.55,
    range: 280,
    power: 0.8,
    n: [2, 3, 4, 5],
    colors: ['#ffe14a', '#bff0ff', '#c9a0ff', '#ffffff'],
    core: '#ffffff',
  }),
  micro: W({
    id: 'micro',
    short: 'Микроволновка',
    name: 'Микроволновка «Разогрев»',
    joke: 'Дверца сломана, поэтому греет всё впереди. Не кладите в неё лес. Хотя кладите.',
    heavy: '900 ватт',
    rapid: 'Режим «Попкорн»',
    far: 'Шнур подлиннее',
    reach: { kind: 'wide', title: 'Дверца нараспашку', desc: 'Греет шире на треть и чуть дальше' },
    how: 'Конус перед бобром: жарит и поджигает всех, кто близко.',
    rarity: 1,
    kind: 'stream',
    price: 1250,
    needLevel: 6,
    cd: 0.1,
    range: 165,
    power: 0.55,
    burn: 0.25,
    colors: ['#ffb03a', '#ff8a3a', '#ff5a3a', '#ff3a6a'],
    core: '#fff3a0',
  }),
  catbag: W({
    id: 'catbag',
    short: 'Кот в мешке',
    name: 'Кот в мешке',
    joke: 'Вы не знаете, что внутри. Кот тоже. Взрыв, лёд, огонь или истошный ор — как повезёт.',
    heavy: 'Кот покрупнее',
    rapid: 'Мешков побольше',
    far: 'Бросок посильнее',
    reach: { kind: 'area', title: 'Мешок побольше', desc: 'Взрыв накрывает площадь на 30% шире' },
    how: 'Мешок летит навесом. Эффект каждый раз случайный.',
    rarity: 1,
    kind: 'lob',
    price: 1400,
    needLevel: 7,
    cd: 0.85,
    range: 300,
    power: 0.6,
    radius: 70,
    colors: ['#b08a5a', '#c9a06a', '#e0b070', '#ffd23f'],
    core: '#fff1d6',
  }),
  sword: W({
    id: 'sword',
    short: 'Кладенец',
    name: 'Меч-кладенец, б/у',
    joke: 'Один владелец, богатырь. Не бит, не крашен, торг у дуба.',
    heavy: 'Свежая заточка',
    rapid: 'Лёгкая рукоять',
    far: 'Клинок подлиннее',
    reach: { kind: 'area', title: 'Широкий замах', desc: 'Волна на 30% шире' },
    how: 'Рубящая волна проходит сквозь всех перед бобром.',
    rarity: 1,
    kind: 'pierce',
    price: 1550,
    needLevel: 7,
    cd: 0.5,
    range: 200,
    power: 0.75,
    radius: 44,
    colors: ['#dfe6f2', '#bfe8ff', '#ffe9a8', '#ffb0e0'],
    core: '#ffffff',
  }),
  disco: W({
    id: 'disco',
    short: 'Дискошар',
    name: 'Дискошар',
    joke: 'Деревья не танцуют. Деревья падают. В ритм.',
    heavy: 'Басы погромче',
    rapid: 'Темп 180',
    far: 'Зал побольше',
    reach: { kind: 'count', title: 'Ещё два луча', desc: 'На два луча больше за вспышку' },
    how: 'Лучи бьют сразу по нескольким деревьям.',
    rarity: 2,
    kind: 'rays',
    price: 2000,
    needLevel: 8,
    cd: 0.32,
    range: 260,
    power: 1.15,
    n: [3, 4, 5, 6],
    colors: ['#ff5ad0', '#5ad0ff', '#aaff5a', '#ffd23f'],
    core: '#ffffff',
  }),
  blaster: W({
    id: 'blaster',
    short: 'Бластер',
    name: 'Бластер «Гарантия истекла»',
    joke: 'Из будущего. Чек потерян, плазма настоящая. Сервисный центр ещё не построили.',
    heavy: 'Плазма погорячее',
    rapid: 'Разгон',
    far: 'Оптика из будущего',
    reach: { kind: 'bounce', title: 'Плазма с отскоком', desc: 'Заряд отскакивает в соседнее дерево (50% урона)' },
    how: 'Скорострельная плазма, брызги задевают соседей.',
    rarity: 2,
    kind: 'bullet',
    price: 2400,
    needLevel: 9,
    cd: 0.13,
    range: 310,
    power: 0.9,
    radius: 36,
    colors: ['#7affc0', '#5affff', '#5ab0ff', '#d07aff'],
    core: '#ffffff',
  }),
  pointer: W({
    id: 'pointer',
    short: 'Указка',
    name: 'Указка для очень большого кота',
    joke: 'Обычная лазерная указка. Просто кот был ОЧЕНЬ большой.',
    heavy: 'Указка помощнее',
    rapid: 'Свежие батарейки',
    far: 'Указка до соседнего двора',
    reach: { kind: 'wide', title: 'Толстый луч', desc: 'Луч втрое толще и задевает больше деревьев' },
    how: 'Сплошной луч прожигает всех на линии.',
    rarity: 2,
    kind: 'beam',
    price: 2800,
    needLevel: 10,
    cd: 0.07,
    range: 350,
    power: 0.8,
    colors: ['#ff3b30', '#ff5a8a', '#ff8a3a', '#ffffff'],
    core: '#ffffff',
  }),
  rail: W({
    id: 'rail',
    short: 'Рельсотрон',
    name: 'Рельсотрон из трамвая',
    joke: 'Стреляет рельсами. Трамвай №7 больше не придёт. Никогда.',
    heavy: 'Рельс потяжелее',
    rapid: 'Трамвай по расписанию',
    far: 'Разгон подлиннее',
    reach: { kind: 'bounce', title: 'Рельс с осколком', desc: 'От первого дерева осколок летит в соседнее (50% урона)' },
    how: 'Редкий, но страшный выстрел через весь экран.',
    rarity: 2,
    kind: 'pierce',
    price: 3200,
    needLevel: 11,
    cd: 1.15,
    range: 620,
    power: 1.1,
    radius: 30,
    colors: ['#9ad0ff', '#7ab0ff', '#b08aff', '#ffffff'],
    core: '#ffffff',
  }),
  hole: W({
    id: 'hole',
    short: 'Чёрная дыра',
    name: 'Карманная чёрная дыра',
    joke: 'Не открывать в помещении, в лесу и вообще. Носки из стирки пропадали именно сюда.',
    heavy: 'Дыра поглубже',
    rapid: 'Дыры почаще',
    far: 'Дыра с доставкой',
    reach: { kind: 'area', title: 'Дыра пошире', desc: 'Затягивает с площади на 30% шире' },
    how: 'Дыра висит на месте и перемалывает всё вокруг.',
    rarity: 3,
    kind: 'hole',
    price: 4500,
    needLevel: 12,
    cd: 2.6,
    range: 300,
    power: 1,
    radius: 100,
    colors: ['#7a3ad0', '#9a4af0', '#c06aff', '#ff7ad0'],
    core: '#120818',
  }),
  nuke: W({
    id: 'nuke',
    short: 'Ядрёна шишка',
    name: 'Ядрёна шишка',
    joke: 'Шишка, которая слишком много о себе думала. Один выстрел — одна поляна.',
    heavy: 'Шишка позлее',
    rapid: 'Конвейер шишек',
    far: 'Запас хода',
    reach: { kind: 'area', title: 'Шишка покрупнее', desc: 'Взрыв на 30% шире' },
    how: 'Огромный взрыв. Долго заряжается.',
    rarity: 3,
    kind: 'lob',
    price: 6000,
    needLevel: 14,
    cd: 2.8,
    range: 330,
    power: 0.8,
    radius: 175,
    colors: ['#b7ff4a', '#d8ff5a', '#ffe14a', '#ffffff'],
    core: '#ffffff',
  }),
  moon: W({
    id: 'moon',
    short: 'Луна-грызун',
    name: 'Луна-грызун',
    joke: 'Личная луна с зубами. Висит над бобром и грызёт лес с орбиты. Приливы теперь по расписанию бобра.',
    heavy: 'Зубы поострее',
    rapid: 'Лунный аппетит',
    far: 'Орбита повыше',
    reach: { kind: 'area', title: 'Пасть пошире', desc: 'Укус накрывает площадь на 30% шире' },
    how: 'Удар с неба по площади.',
    rarity: 3,
    kind: 'orbital',
    price: 8000,
    needLevel: 16,
    cd: 1.5,
    range: 380,
    power: 0.85,
    radius: 90,
    colors: ['#9affd0', '#7af0ff', '#b0a0ff', '#ffffff'],
    core: '#ffffff',
  }),
  eraser: W({
    id: 'eraser',
    short: 'Ластик',
    name: 'Ластик вселенных',
    joke: 'Школьный ластик, три рубля. Оказалось, вселенная нарисована карандашом.',
    heavy: 'Ластик пожёстче',
    rapid: 'Стираем чаще',
    far: 'Рука подлиннее',
    reach: { kind: 'area', title: 'Ластик побольше', desc: 'Стирает на 30% дальше' },
    how: 'Раз в несколько секунд стирает всё вокруг бобра.',
    rarity: 3,
    kind: 'erase',
    price: 12000,
    needLevel: 20,
    cd: 4.2,
    range: 400,
    power: 0.55,
    radius: 400,
    colors: ['#ff9ab8', '#ffb0c8', '#ffd0e0', '#ffffff'],
    core: '#ffffff',
  }),
};

export const TIERS = CFG.weapons.length;

/** Базовый урон в секунду на ступени — как у Шишкострела по одной цели. */
export const BASE_DPS: number[] = CFG.weapons.map((w) => (w.dmg * w.bullets) / w.cd);

/** Перезарядка оружия на ступени (без перков и прокачки). */
export function weaponCd(def: WeaponDef, tier: number): number {
  if (def.id === 'cone') return CFG.weapons[tier].cd;
  return def.cd * TIER_CD[tier];
}

/** Бюджет урона одного выстрела на ступени (до перков, прокачки и критов). */
/**
 * Класс оружия — его место в арсенале. Арсенал упорядочен по тому, когда оружие открывается: чем позже, тем
 * выше класс. Класс задаёт силу (урон за выстрел относительно бюджета ступени) и силу особого эффекта
 * (радиус, поджог, заморозка). Так позднее оружие всегда сильнее раннего, а не просто выглядит иначе.
 */
export function weaponRank(def: WeaponDef): number {
  return WEAPON_IDS.indexOf(def.id);
}

/** Шаг силы за ступень класса: последнее оружие арсенала бьёт в 1 + 19 × шаг раз сильнее первого. */
const CLASS_STEP = 0.075;
/** Шаг особого эффекта (радиус, поджог, заморозка) за ступень класса. */
const EFFECT_STEP = 0.025;

/** Во сколько раз оружие этого класса сильнее Шишкострела (без прокачки). */
export function classK(def: WeaponDef): number {
  return 1 + CLASS_STEP * weaponRank(def);
}

/** Во сколько раз сильнее особый эффект оружия этого класса. */
export function effectK(def: WeaponDef): number {
  return 1 + EFFECT_STEP * weaponRank(def);
}

export function shotBudget(def: WeaponDef, tier: number): number {
  return BASE_DPS[tier] * weaponCd(def, tier) * def.power * classK(def);
}

const TIER_SUFFIX = ['', ' Плюс', ' Про', ' Ультра Макс'] as const;

/** Название ступени: у Шишкострела исторические имена, у остальных — рост амбиций. */
export function tierName(def: WeaponDef, tier: number): string {
  return def.id === 'cone' ? CFG.weapons[tier].name : def.short + TIER_SUFFIX[tier];
}

/** Число снарядов / целей / прыжков на ступени. */
export function countOf(def: WeaponDef, tier: number): number {
  return def.n ? def.n[tier] : 1;
}

// ---------- Прокачка оружия в мастерской ----------
export const WEAPON_MAX_LEVEL = 10;
/** за каждый уровень оружия сверх первого */
export const WLV_DMG = 0.08;
export const WLV_RATE = 0.04;

/** Цена следующего уровня оружия (с уровня lvl на lvl + 1); редкое дороже. */
export function weaponUpCost(def: WeaponDef, lvl: number): number {
  return Math.round((90 * Math.pow(1.5, lvl - 1) * (1 + def.rarity * 0.35)) / 10) * 10;
}

/** Уровни оружия, на которых оно получает новый облик и отделку. */
const LOOK_LEVELS = [3, 6, WEAPON_MAX_LEVEL] as const;

/**
 * Облик оружия — какой из четырёх рисунков у него в лапах, на плитке и на витрине. Облик покупается прокачкой
 * в мастерской: уровни 1–2 — первый, 3–5 — второй, 6–9 — третий, 10-й — четвёртый. Следующий облик игрок
 * видит, только когда до него дошёл: это интрига и видимый итог прокачки.
 * Станции на уровне облик не меняют — они поднимают мощность оружия на время забега (Hero.level).
 */
export function weaponLook(lvl: number): 0 | 1 | 2 | 3 {
  return LOOK_LEVELS.filter((l) => lvl >= l).length as 0 | 1 | 2 | 3;
}

/**
 * Грейд оружия — тот же облик, названный для игрока: I, II, III, IV. С какого уровня начинается каждый грейд.
 * Шкала прокачки в мастерской разбита на грейды, чтобы было видно, сколько улучшений осталось до нового облика.
 */
export const GRADE_FROM = [1, ...LOOK_LEVELS] as const;
export const GRADE_NAMES = ['I', 'II', 'III', 'IV'] as const;

/** Сколько улучшений осталось до следующего грейда (нового облика); 0 — грейд высший. */
export function toNextGrade(lvl: number): number {
  const next = LOOK_LEVELS.find((l) => l > lvl);
  return next ? next - lvl : 0;
}

/** Облик только что открытого оружия (призы, оружие недели). */
export const LOOK_NEW = 0;

/** На каком уровне оружие получит следующий облик; null — последний облик уже есть. */
export function nextLookLevel(lvl: number): number | null {
  return LOOK_LEVELS.find((l) => l > lvl) ?? null;
}

/** Как называется мощность оружия после станции на уровне: I — стартовая, дальше II, III, IV. */
export function powerName(tier: number): string {
  return `Мощность ${['I', 'II', 'III', 'IV'][tier] ?? tier + 1}`;
}

/**
 * Сила оружия в процентах от Шишкострела первого уровня: класс и прокачка в одном числе.
 * Каждое следующее оружие арсенала на 7.5% сильнее; каждый уровень прокачки — ещё +8% урона.
 */
export function weaponPower(def: WeaponDef, lvl: number): number {
  return Math.round(100 * classK(def) * (1 + WLV_DMG * (Math.max(1, lvl) - 1)));
}

/** Характеристики оружия для мастерской: сила (%), выстрелов в секунду, дальность (юниты). */
export interface WeaponStats {
  power: number;
  rate: number;
  range: number;
}

export function weaponStats(def: WeaponDef, lvl: number): WeaponStats {
  const l = Math.max(1, lvl);
  return {
    power: weaponPower(def, l),
    rate: (1 / weaponCd(def, 0)) * (1 + WLV_RATE * (l - 1)),
    range: def.kind === 'aura' ? (def.radius ?? def.range) * effectK(def) : def.range,
  };
}

/** Отделка оружия появляется вместе с новым обликом: 0 — нет, 1 — бронзовый брелок (с 3-го), 2 — золотой брелок и бант (с 6-го), 3 — ещё и сияние (10-й). */
export function trimRank(lvl: number): 0 | 1 | 2 | 3 {
  return weaponLook(lvl);
}
