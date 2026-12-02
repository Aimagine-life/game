// Задания дня: три задания из набора, новые каждые сутки. За все три — сундук с янтарём.
// Задание — запись: какое событие считать, сколько нужно, что дать. Прогресс идёт сам через шину событий.
import { on, type GameEvent } from '../bus';
import { writeSave, type Save } from '../meta';
import { mulberry32 } from '../rng';
import { dayIndex, dayPassed } from '../time';
import { fmt, plural, byId } from '../util';
import { grant, type Reward } from './wallet';

export interface QuestDef {
  id: string;
  /** текст задания для цели n (со склонением) */
  text: (n: number) => string;
  event: GameEvent;
  goal: number;
  reward: Reward;
}

/** Набор заданий. Ни одно не требует смотреть рекламу или платить. */
export const QUESTS: QuestDef[] = [
  { id: 'trees_s', text: (n) => `Сруби ${fmt(n)} ${plural(n, 'дерево', 'дерева', 'деревьев')}`, event: 'tree', goal: 80, reward: { coins: 120, bpAny: 4 } },
  { id: 'trees_l', text: (n) => `Сруби ${fmt(n)} ${plural(n, 'дерево', 'дерева', 'деревьев')}`, event: 'tree', goal: 200, reward: { coins: 250 } },
  { id: 'wins_s', text: (n) => `Пройди ${fmt(n)} ${plural(n, 'уровень', 'уровня', 'уровней')}`, event: 'win', goal: 2, reward: { coins: 150, bpAny: 4 } },
  { id: 'wins_l', text: (n) => `Пройди ${fmt(n)} ${plural(n, 'уровень', 'уровня', 'уровней')}`, event: 'win', goal: 4, reward: { coins: 300 } },
  { id: 'bills', text: (n) => `Собери ${fmt(n)} ${plural(n, 'купюру', 'купюры', 'купюр')}`, event: 'bills', goal: 20000, reward: { coins: 180, bpAny: 4 } },
  { id: 'stations', text: (n) => `Оплати ${fmt(n)} ${plural(n, 'станцию', 'станции', 'станций')}`, event: 'station', goal: 6, reward: { coins: 150 } },
  { id: 'caches', text: (n) => `Открой ${fmt(n)} ${plural(n, 'клад', 'клада', 'кладов')}`, event: 'cache', goal: 3, reward: { coins: 200, bpAny: 4 } },
  { id: 'stars', text: (n) => `Заработай ${fmt(n)} ${plural(n, 'звезду', 'звезды', 'звёзд')}`, event: 'stars', goal: 5, reward: { coins: 220 } },
  { id: 'perfect', text: () => 'Пройди уровень без единой царапины', event: 'perfect', goal: 1, reward: { amber: 3 } },
  { id: 'zen', text: (n) => `Пройди ${fmt(n)} ${plural(n, 'метр', 'метра', 'метров')} в дзене`, event: 'zen', goal: 600, reward: { coins: 200, bpAny: 4 } },
  { id: 'upgrade', text: () => 'Улучши любое оружие', event: 'weaponUp', goal: 1, reward: { coins: 150 } },
];

export const QUEST_BY_ID: Record<string, QuestDef> = /*#__PURE__*/ byId(QUESTS);

/** Заданий в день и награда за все. */
export const QUESTS_PER_DAY = 3;
export const QUEST_CHEST: Reward = { amber: 5 };

export function questText(q: QuestDef): string {
  return q.text(q.goal);
}

/**
 * Выдать задания на сегодня, если наступили новые сутки. Набор зависит от номера суток — у всех один и тот же.
 * Сутки идут только вперёд (как у награды дня): перевод часов назад или смена часового пояса ничего не сбрасывают.
 */
export function rollQuests(s: Save): void {
  if (!dayPassed(s.quests.day) && s.quests.list.length) return;
  const day = dayIndex();
  const r = mulberry32((day * 2654435761) >>> 0);
  const pool = QUESTS.slice();
  const list: Save['quests']['list'] = [];
  while (list.length < QUESTS_PER_DAY && pool.length) {
    const q = pool.splice(Math.floor(r() * pool.length), 1)[0];
    // два задания на одно и то же событие в один день не выдаём
    if (list.some((x) => QUEST_BY_ID[x.id].event === q.event)) continue;
    list.push({ id: q.id, n: 0, claimed: false });
  }
  s.quests = { day, list, chest: false };
  writeSave(s);
}

/** Задание выполнено и награда не забрана. */
export function questReady(q: Save['quests']['list'][number]): boolean {
  const def = QUEST_BY_ID[q.id];
  return !!def && !q.claimed && q.n >= def.goal;
}

export function claimQuest(s: Save, i: number): Reward | null {
  const q = s.quests.list[i];
  if (!q || !questReady(q)) return null;
  q.claimed = true;
  return grant(s, QUEST_BY_ID[q.id].reward, `quest:${q.id}`);
}

/** Все задания дня забраны, а сундук ещё нет. */
export function questChestReady(s: Save): boolean {
  return !s.quests.chest && s.quests.list.length > 0 && s.quests.list.every((q) => q.claimed);
}

export function claimQuestChest(s: Save): Reward | null {
  if (!questChestReady(s)) return null;
  s.quests.chest = true;
  return grant(s, QUEST_CHEST, 'quest:chest');
}

/** Есть что забрать (для значка на кнопке). */
export function questsBadge(s: Save): boolean {
  return s.quests.list.some(questReady) || questChestReady(s);
}

// Прогресс копится в памяти; на диск его кладёт игра — раз в несколько секунд боя и в конце уровня.
// в рекламном демо меты нет: без подписки модуль в его сборку не попадает
if (__GAME__) on((s, e, n) => {
  for (const q of s.quests.list) {
    const def = QUEST_BY_ID[q.id];
    if (!def || def.event !== e || q.claimed || q.n >= def.goal) continue;
    q.n = Math.min(def.goal, q.n + n);
  }
});
