// Онбординг: при первой встрече с новым врагом или механикой игра встаёт на паузу
// и показывает окно с картинкой и коротким описанием. Что уже показано — хранится в сохранении.
// Названия и тексты врагов и приёмов босса берутся из биома уровня (src/content/biomes/).
import type { LevelDef } from './levels';
import { ENEMY_ROLES, type EnemyRole } from './content/biomes';

export type InfoKey = EnemyRole | 'wall' | 'cache' | 'boss' | 'waves';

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

const INFO: Record<'wall' | 'cache' | 'waves', InfoView> = {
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
    title: 'Клад',
    text: 'Горшок с золотом в чаще. Прорубись к нему — внутри монеты и случайный бонус, а когда клад открыт впервые, ещё и янтарь. Выбирать не надо: забираешь всё.',
    short: 'Прорубись к кладу!',
  },
  waves: {
    tag: 'Новое умение',
    tagColor: '#3f8fd0',
    title: 'Волна',
    text: 'Справа внизу появилась кнопка волны. Когда круг заполнится — жми: вал уйдёт вперёд по тропе и заденет всех, кто там стоит.',
    short: 'Круг заполнен — жми волну!',
  },
};

const isRole = (key: InfoKey): key is EnemyRole => (ENEMY_ROLES as readonly string[]).includes(key);

export function infoView(level: LevelDef, key: InfoKey): InfoView {
  if (isRole(key)) {
    const e = level.biome.enemies[key];
    return { tag: 'Новый враг', tagColor: '#d9534a', title: e.name, text: e.text, short: e.short };
  }
  if (key !== 'boss') return INFO[key];
  const b = level.boss;
  const words = level.biome.boss.moves;
  const moves = (b?.patterns ?? []).map((p) => words[p]).join(', ');
  const rage = b && b.scale >= 1 ? ' На половине здоровья — ярость.' : '';
  return {
    tag: b && b.scale < 1 ? 'Мини-босс' : 'Босс',
    tagColor: '#9a4ad0',
    title: b?.name ?? 'Босс',
    text: `Красные метки — его удары: ${moves}. Стреляй и не стой на месте.${rage}`,
    short: 'Не стой на красных метках!',
  };
}

/** Ключ в сохранении: каждого босса и каждый облик врага представляем отдельно. */
export function seenKey(level: LevelDef, key: InfoKey): string {
  if (key === 'boss') return `boss:${level.boss?.name ?? ''}`;
  return isRole(key) ? level.biome.enemies[key].id : key;
}
