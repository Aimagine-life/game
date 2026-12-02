// Данные нового ядра: враги из частей, расписание главы, навыки забега. Движок (scene.ts) читает только их:
// новый враг, глава или навык — запись здесь, а не условие в коде.

/** Как враг ходит, бьёт и что оставляет после смерти. */
export interface FoeDef {
  id: string;
  name: string;
  /** ключ текстуры из art.ts и масштаб рисунка */
  art: 'runner' | 'shooter' | 'slammer' | 'spawner' | 'boomer';
  scale: number;
  hp: number;
  speed: number;
  /** урон касанием (в секунду, пока касается) */
  touch: number;
  /** ход: идёт на бобра; рывок — время от времени разгоняется; стоит — держится на расстоянии */
  move: 'chase' | 'dash' | 'keep';
  /** атака издалека: бросок шишки в точку, где стоит бобёр (метка на земле) */
  shot?: { every: number; dmg: number; radius: number; flight: number };
  /** смерть: взрыв по метке вокруг себя */
  burst?: { radius: number; dmg: number; fuse: number };
  /** опыт за убийство: 1 — зелёная щепка, 2 — синяя, 3 — золотая */
  xp: 1 | 2 | 3;
}

export const FOES: Record<string, FoeDef> = {
  sapling: { id: 'sapling', name: 'Пень-бегун', art: 'runner', scale: 0.9, hp: 7, speed: 58, touch: 4, move: 'chase', xp: 1 },
  oak: { id: 'oak', name: 'Дуб-тяжеловес', art: 'slammer', scale: 0.72, hp: 34, speed: 30, touch: 7, move: 'chase', xp: 2 },
  cone: { id: 'cone', name: 'Ель-шишкомёт', art: 'shooter', scale: 0.7, hp: 20, speed: 40, touch: 5, move: 'keep', shot: { every: 2.6, dmg: 14, radius: 34, flight: 1.1 }, xp: 2 },
  bush: { id: 'bush', name: 'Куст-рывок', art: 'spawner', scale: 0.66, hp: 14, speed: 52, touch: 5, move: 'dash', xp: 1 },
  resin: { id: 'resin', name: 'Смоляк', art: 'boomer', scale: 0.66, hp: 12, speed: 46, touch: 4, move: 'chase', burst: { radius: 62, dmg: 22, fuse: 0.7 }, xp: 2 },
};

/** Событие расписания главы. */
export type ChapterEvent =
  | { at: number; kind: 'elite'; foe: string; n: number }
  | { at: number; kind: 'miniboss' }
  | { at: number; kind: 'boss' }
  | { at: number; kind: 'surge'; dur: number }
  | { at: number; kind: 'notice'; text: string }
  /**
   * Волна-стена: n врагов одним строем с края экрана (сверху, снизу, слева, справа) или кольцом вокруг бобра. За 2 с до неё —
   * красная полоса-предупреждение. Так у референса: волны с одного края и пустые окна между ними.
   */
  | { at: number; kind: 'wave'; foe: string; n: number; side: 'top' | 'left' | 'right' | 'bottom' | 'ring'; warn: string };

export interface ChapterDef {
  id: string;
  name: string;
  /** длительность до босса, с */
  length: number;
  /** сколько врагов держать на поле: точки (время, с → число), между ними линейно */
  density: [number, number][];
  /** с какой секунды какой вид входит в смесь и с каким весом */
  roster: { foe: string; from: number; weight: number }[];
  /** множитель здоровья врагов: 1 + hpGrowth · минута */
  hpGrowth: number;
  events: ChapterEvent[];
  miniboss: { name: string; hp: number };
  boss: { name: string; hp: number };
}

export const CHAPTERS: ChapterDef[] = [
  {
    id: 'c1',
    name: 'Опушка',
    length: 480,
    // фон — редкая мелочь, главное давление дают волны-стены (ниже, в events) с передышками между ними
    density: [
      [0, 26],
      [60, 38],
      [180, 45],
      [300, 65],
      [420, 85],
      [480, 95],
    ],
    roster: [
      { foe: 'sapling', from: 0, weight: 6 },
      { foe: 'oak', from: 45, weight: 2 },
      { foe: 'cone', from: 60, weight: 2 },
      { foe: 'bush', from: 95, weight: 3 },
      { foe: 'resin', from: 300, weight: 2 },
    ],
    hpGrowth: 0.2,
    events: [
      { at: 60, kind: 'notice', text: 'Ели научились кидаться шишками. Уходи с красного круга!' },
      { at: 95, kind: 'notice', text: 'Кусты бегают рывками. Не стой у них на пути.' },
      { at: 120, kind: 'wave', foe: 'sapling', n: 45, side: 'top', warn: 'Лес идёт стеной!' },
      { at: 150, kind: 'wave', foe: 'sapling', n: 28, side: 'left', warn: 'Слева пни!' },
      { at: 180, kind: 'elite', foe: 'oak', n: 1 },
      { at: 210, kind: 'wave', foe: 'bush', n: 26, side: 'right', warn: 'Справа кусты!' },
      { at: 240, kind: 'miniboss' },
      { at: 290, kind: 'wave', foe: 'sapling', n: 60, side: 'top', warn: 'Лес идёт стеной!' },
      { at: 300, kind: 'notice', text: 'Смоляки взрываются. Добивай издалека!' },
      { at: 330, kind: 'wave', foe: 'oak', n: 18, side: 'ring', warn: 'Окружают!' },
      { at: 375, kind: 'wave', foe: 'bush', n: 26, side: 'bottom', warn: 'Сзади кусты!' },
      { at: 360, kind: 'elite', foe: 'bush', n: 2 },
      { at: 400, kind: 'wave', foe: 'sapling', n: 50, side: 'left', warn: 'Слева пни!' },
      { at: 420, kind: 'wave', foe: 'resin', n: 24, side: 'right', warn: 'Справа смоляки!' },
      { at: 450, kind: 'surge', dur: 30 },
      { at: 460, kind: 'wave', foe: 'sapling', n: 70, side: 'top', warn: 'Последняя волна!' },
      { at: 480, kind: 'boss' },
    ],
    miniboss: { name: 'Корневой Страж', hp: 900 },
    boss: { name: 'Гнилой Дуб', hp: 4200 },
  },
];

/** Навык забега: активный (бьёт сам) или пассивный (усиливает). Уровни 1–5. */
export interface SkillDef {
  id: string;
  name: string;
  kind: 'active' | 'passive';
  /** что даёт каждый уровень — строка для карточки */
  levels: string[];
}

export const SKILLS: SkillDef[] = [
  { id: 'cone', name: 'Шишкострел', kind: 'active', levels: ['Стреляет шишками в ближайшего', '+30% урона', '+1 шишка за выстрел', '+30% урона', '+1 шишка за выстрел'] },
  { id: 'raccoon', name: 'Енот с базукой', kind: 'active', levels: ['Енот бежит рядом и бьёт ракетой по толпе', 'Стреляет чаще', 'Второй енот', 'Взрыв шире', 'Третий енот'] },
  { id: 'slipper', name: 'Бабушкин тапок', kind: 'active', levels: ['Тапок летит во врага и возвращается, бьёт всех на пути', 'Два тапка', 'Летит дальше', 'Кидает чаще', 'Три тапка'] },
  { id: 'saw', name: 'Бензопила «Нежность»', kind: 'active', levels: ['Две пилы кружат вокруг бобра', 'Третья пила', 'Кружат быстрее', 'Четвёртая пила', 'Круг шире'] },
  { id: 'goose', name: 'Гусь возмездия', kind: 'active', levels: ['Гусь сам находит врага и клюёт', 'Летает быстрее', 'Второй гусь', '+50% урона', 'Третий гусь'] },
  { id: 'zeus', name: 'Розетка Зевса', kind: 'active', levels: ['Молния прыгает по трём врагам', '+2 прыжка', 'Бьёт чаще', '+50% урона', '+3 прыжка'] },
  { id: 'resin', name: 'Смоломёт', kind: 'active', levels: ['Бутылка смолы оставляет горящую лужу', 'Две бутылки', 'Лужа шире', 'Кидает чаще', 'Три бутылки'] },
  { id: 'disco', name: 'Дискошар', kind: 'active', levels: ['Шар над бобром бьёт лучами по трём врагам', '+2 луча', 'Бьёт чаще', '+2 луча', 'Достаёт дальше'] },
  { id: 'icicle', name: 'Сосулька судьбы', kind: 'active', levels: ['Ледяное кольцо бьёт и замедляет всех рядом', 'Кольцо шире', 'Бьёт чаще', '+50% урона', 'Замедляет дольше'] },
  { id: 'rate', name: 'Кофе лесоруба', kind: 'passive', levels: ['+12% темп всех атак', '+12% темп', '+12% темп', '+12% темп', '+12% темп'] },
  { id: 'might', name: 'Тяжёлые шишки', kind: 'passive', levels: ['+15% урона всему', '+15% урона', '+15% урона', '+15% урона', '+15% урона'] },
  { id: 'paws', name: 'Быстрые лапы', kind: 'passive', levels: ['+10% скорость бобра', '+10% скорость', '+10% скорость', '+10% скорость', '+10% скорость'] },
  { id: 'hide', name: 'Толстая шкура', kind: 'passive', levels: ['+25 к здоровью и лечение', '+25 к здоровью', '+25 к здоровью', '+25 к здоровью', '+25 к здоровью'] },
  { id: 'magnet', name: 'Магнит', kind: 'passive', levels: ['Купюры и щепки летят к бобру издалека: +45%', '+45% к притяжению', '+45% к притяжению', '+45% к притяжению', '+45% к притяжению'] },
];


/** Сколько щепок до следующего уровня бобра в забеге. Первый уровень — за пару секунд. */
export function xpNeed(lvl: number): number {
  return Math.round(2 + 1.3 * Math.pow(lvl, 1.45));
}

/** Число врагов на поле в момент t по точкам density. */
export function densityAt(c: ChapterDef, t: number): number {
  const d = c.density;
  if (t <= d[0][0]) return d[0][1];
  for (let i = 1; i < d.length; i++) {
    if (t <= d[i][0]) {
      const [t0, n0] = d[i - 1];
      const [t1, n1] = d[i];
      return n0 + ((n1 - n0) * (t - t0)) / (t1 - t0);
    }
  }
  return d[d.length - 1][1];
}
