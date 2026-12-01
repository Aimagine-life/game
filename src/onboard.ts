// Онбординг: при первой встрече с новым врагом или механикой игра встаёт на паузу
// и показывает окно с картинкой и коротким описанием. Что уже показано — хранится в сохранении.
import type { LevelDef } from './levels';

export type InfoKey = 'shooter' | 'slammer' | 'spawner' | 'boomer' | 'wall' | 'cache' | 'boss' | 'mines';

export interface InfoView {
  /** надпись на ярлыке над заголовком */
  tag: string;
  tagColor: string;
  title: string;
  /** описание в окне (2–3 строки) */
  text: string;
  /** короткое напоминание, которое висит над игрой после закрытия окна */
  short: string;
}

const ENEMY = { tag: 'Новый враг', tagColor: '#d9534a' };

const INFO: Record<Exclude<InfoKey, 'boss'>, InfoView> = {
  shooter: {
    ...ENEMY,
    title: 'Ель-шишкомёт',
    text: 'Целится в бобра и бросает шишку. Красный круг на земле — туда она упадёт. Уйди с круга!',
    short: 'Уйди с красного круга!',
  },
  slammer: {
    ...ENEMY,
    title: 'Дуб-корнелом',
    text: 'Бьёт корнями вокруг себя. Земля вокруг краснеет и трескается — отбеги подальше.',
    short: 'Дуб замахнулся — отбеги!',
  },
  spawner: {
    ...ENEMY,
    title: 'Дупло',
    text: 'Выпускает пни-бегунов, которые кусают бобра. Бобёр и еноты бьют их первыми. Сруби дупло — пни кончатся.',
    short: 'Сруби дупло — пни кончатся',
  },
  boomer: {
    ...ENEMY,
    title: 'Смоляк',
    text: 'Подстреленный раздувается и взрывается, валя соседние деревья. Бобра тоже задевает — отойди от оранжевого круга.',
    short: 'Смоляк взорвётся — отойди!',
  },
  wall: {
    tag: 'Опасность',
    tagColor: '#7a3d9a',
    title: 'Поросль',
    text: 'Ползёт следом и поглощает всё позади. Не задерживайся — пробивайся к сундуку.',
    short: 'Поросль сзади — вперёд!',
  },
  cache: {
    tag: 'Находка',
    tagColor: '#c98a1c',
    title: 'Тайник',
    text: 'Спрятан в чаще. Прорубись к нему и выбери один из трёх бонусов.',
    short: 'Прорубись к тайнику!',
  },
  mines: {
    tag: 'Новое умение',
    tagColor: '#3f8fd0',
    title: 'Мины',
    text: 'Справа внизу появилась кнопка мины. Когда круг заполнится — жми, и бобёр поставит мину прямо под собой.',
    short: 'Круг заполнен — жми мину!',
  },
};

const PATTERN_WORDS: Record<string, string> = {
  ring: 'кольцо корней',
  volley: 'залпы шишек',
  spikes: 'дорожка шипов',
  summon: 'пни-помощники',
};

export function infoView(level: LevelDef, key: InfoKey): InfoView {
  if (key !== 'boss') return INFO[key];
  const b = level.boss;
  const moves = (b?.patterns ?? []).map((p) => PATTERN_WORDS[p]).join(', ');
  const rage = b && b.scale >= 1 ? ' На половине здоровья — ярость.' : '';
  return {
    tag: b && b.scale < 1 ? 'Мини-босс' : 'Босс',
    tagColor: '#9a4ad0',
    title: b?.name ?? 'Босс',
    text: `Красные метки — его удары: ${moves}. Стреляй и не стой на месте.${rage}`,
    short: 'Не стой на красных метках!',
  };
}

/** Ключ в сохранении: каждого босса представляем отдельно. */
export function seenKey(level: LevelDef, key: InfoKey): string {
  return key === 'boss' ? `boss:${level.boss?.name ?? ''}` : key;
}
