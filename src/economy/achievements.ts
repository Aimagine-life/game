// Достижения: долгие цели со ступенями. Каждая ступень даёт янтарь один раз.
// Достижение — запись: что считать и пороги. Счётчики за всё время ведутся здесь же, по шине событий.
import { WEAPON_IDS, WEAPON_MAX_LEVEL } from '../arsenal';
import { on, type GameEvent } from '../bus';
import type { Save } from '../meta';
import { fmt, plural, byId } from '../util';
import { grant, type Reward } from './wallet';

export interface AchievementDef {
  id: string;
  name: string;
  /** текст цели для порога n (со склонением) */
  text: (n: number) => string;
  /** пороги ступеней по возрастанию */
  tiers: number[];
  /** текущее значение для этого сохранения */
  value(s: Save): number;
}

/** Янтарь за ступени: первая, вторая, третья и дальше. */
const TIER_AMBER = [5, 15, 40, 80];

/** Какие события складываются в счётчики за всё время (s.stat[событие]). */
const COUNTED: GameEvent[] = ['tree', 'win', 'boss', 'bills', 'station', 'cache', 'perfect', 'ad'];

const stat = (key: string) => (s: Save): number => s.stat[key] ?? 0;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'lumber', name: 'Лесоповал', text: (n) => `Сруби ${fmt(n)} ${plural(n, 'дерево', 'дерева', 'деревьев')}`, tiers: [500, 5000, 30000, 150000], value: stat('tree') },
  { id: 'wins', name: 'Ходок', text: (n) => `Пройди ${fmt(n)} ${plural(n, 'уровень', 'уровня', 'уровней')}`, tiers: [10, 50, 150, 400], value: stat('win') },
  { id: 'bosses', name: 'Гроза пней', text: (n) => `Победи ${fmt(n)} ${plural(n, 'босса', 'боссов', 'боссов')}`, tiers: [1, 5, 20, 60], value: stat('boss') },
  { id: 'stars', name: 'Отличник', text: (n) => `Собери ${fmt(n)} ${plural(n, 'звезду', 'звезды', 'звёзд')}`, tiers: [15, 45, 90, 135], value: (s) => Object.values(s.stars).reduce((a, b) => a + b, 0) },
  { id: 'arsenal', name: 'Коллекционер', text: (n) => `Открой ${fmt(n)} ${plural(n, 'вид', 'вида', 'видов')} оружия`, tiers: [3, 8, 14, 20], value: (s) => WEAPON_IDS.filter((id) => s.wlv[id] > 0).length },
  { id: 'master', name: 'Мастер', text: (n) => `Прокачай до максимума ${fmt(n)} ${plural(n, 'оружие', 'оружия', 'оружий')}`, tiers: [1, 3, 8, 20], value: (s) => WEAPON_IDS.filter((id) => s.wlv[id] >= WEAPON_MAX_LEVEL).length },
  { id: 'rich', name: 'Купюры не пахнут', text: (n) => `Собери ${fmt(n)} ${plural(n, 'купюру', 'купюры', 'купюр')}`, tiers: [100000, 1000000, 10000000, 100000000], value: stat('bills') },
  { id: 'clean', name: 'Ни царапины', text: (n) => `Пройди без урона ${fmt(n)} ${plural(n, 'уровень', 'уровня', 'уровней')}`, tiers: [1, 10, 40, 120], value: stat('perfect') },
  { id: 'zen', name: 'Просветлённый', text: (n) => `Пройди в дзене ${fmt(n)} м за один забег`, tiers: [300, 1000, 2500, 5000], value: stat('zenBest') },
  { id: 'dandy', name: 'Модник', text: (n) => `Собери ${fmt(n)} ${plural(n, 'примочку', 'примочки', 'примочек')}`, tiers: [2, 5, 9, 13], value: (s) => Object.keys(s.gadgets).length },
  { id: 'beaver', name: 'Матёрый', text: (n) => `Дорасти бобра до ${fmt(n)} уровня`, tiers: [5, 12, 20, 30], value: (s) => s.level },
];

export const ACHIEVEMENT_BY_ID: Record<string, AchievementDef> = /*#__PURE__*/ byId(ACHIEVEMENTS);

export interface AchievementState {
  /** сколько ступеней забрано */
  claimed: number;
  /** порог следующей ступени; null — все пройдены */
  goal: number | null;
  value: number;
  /** следующая ступень выполнена и её можно забрать */
  ready: boolean;
  reward: Reward | null;
}

export function achievementState(s: Save, a: AchievementDef): AchievementState {
  const claimed = Math.min(a.tiers.length, s.ach[a.id] ?? 0);
  const goal = claimed < a.tiers.length ? a.tiers[claimed] : null;
  const value = a.value(s);
  return { claimed, goal, value, ready: goal !== null && value >= goal, reward: goal === null ? null : { amber: TIER_AMBER[Math.min(claimed, TIER_AMBER.length - 1)] } };
}

export function achievementText(a: AchievementDef, goal: number): string {
  return a.text(goal);
}

export function claimAchievement(s: Save, id: string): Reward | null {
  const a = ACHIEVEMENT_BY_ID[id];
  if (!a) return null;
  const st = achievementState(s, a);
  if (!st.ready || !st.reward) return null;
  s.ach[id] = st.claimed + 1;
  return grant(s, st.reward, `ach:${id}:${st.claimed + 1}`);
}

/** Есть что забрать (для значка на кнопке). */
export function achievementsBadge(s: Save): boolean {
  return ACHIEVEMENTS.some((a) => achievementState(s, a).ready);
}

// Счётчики за всё время. Дзен хранит лучший забег, остальное складывается.
// в рекламном демо меты нет: без подписки модуль в его сборку не попадает
if (__GAME__) on((s, e, n) => {
  if (e === 'zen') s.stat.zenBest = Math.max(s.stat.zenBest ?? 0, n);
  else if (COUNTED.includes(e)) s.stat[e] = (s.stat[e] ?? 0) + n;
});
