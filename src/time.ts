// Время для всей меты: сутки, недели, таймеры. Всё считается по часам устройства — игра работает без сети.
// Брать время напрямую из Date.now() в мете нельзя: тесты сдвигают часы через shiftClock().

export const SEC = 1000;
export const HOUR = 3600 * SEC;
export const DAY = 24 * HOUR;

let offset = 0;

/** Текущее время, мс. */
export function now(): number {
  return Date.now() + offset;
}

/** Сдвинуть часы игры (тесты и отладка): +1 сутки, −2 часа и т. п. */
export function shiftClock(ms: number): void {
  offset += ms;
}

/** Номер суток по местному времени устройства: меняется в местную полночь. */
export function dayIndex(t = now()): number {
  return Math.floor((t - new Date(t).getTimezoneOffset() * 60 * SEC) / DAY);
}

/** Номер недели: меняется в понедельник в местную полночь. */
export function weekIndex(t = now()): number {
  // 1 января 1970 — четверг; +3 сдвигает границу недели на понедельник
  return Math.floor((dayIndex(t) + 3) / 7);
}

/** «2 ч 15 мин», «45 с» — для таймеров на кнопках. */
export function fmtLeft(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / SEC));
  if (s >= 86400) return `${Math.floor(s / 86400)} д ${Math.floor((s % 86400) / 3600)} ч`;
  if (s >= 3600) return `${Math.floor(s / 3600)} ч ${Math.floor((s % 3600) / 60)} мин`;
  if (s >= 60) return `${Math.floor(s / 60)} мин ${s % 60} с`;
  return `${s} с`;
}

/**
 * Правило для всего, что привязано к суткам или неделе (награда дня, задания, событие, счётчики рекламы):
 * время идёт только вперёд. Запись в сохранении обновляется, когда номер суток или недели стал больше.
 * Часы перевели назад или сменили часовой пояс — ничего не сбрасывается и повторно не выдаётся.
 * Исключение — запись больше чем на неделю в будущем: значит, часы тогда ошибались (опечатка в годе),
 * и ждать той даты незачем. Перевод часов вперёд офлайн не ловится: в одиночной игре это вредит только самому игроку.
 */
const AHEAD_DAYS = 7;
const AHEAD_WEEKS = 1;

/** Наступили ли новые сутки после записанных. */
export function dayPassed(saved: number, t = now()): boolean {
  const d = dayIndex(t);
  return d > saved || saved - d > AHEAD_DAYS;
}

/** Наступила ли новая неделя после записанной. */
export function weekPassed(saved: number, t = now()): boolean {
  const w = weekIndex(t);
  return w > saved || saved - w > AHEAD_WEEKS;
}

/** Через сколько мс наступят сутки, следующие за записанными (для «следующая награда через…»). */
export function msToDayAfter(saved: number, t = now()): number {
  const day = Math.max(dayIndex(t), saved);
  return (day + 1) * DAY + new Date(t).getTimezoneOffset() * 60 * SEC - t;
}

/** Через сколько мс кончится записанная неделя; shiftDays сдвигает срок (событие закрывается раньше конца недели). */
export function msToWeekEnd(saved: number, shiftDays = 0, t = now()): number {
  const week = Math.max(weekIndex(t), saved);
  return ((week + 1) * 7 - 3 + shiftDays) * DAY + new Date(t).getTimezoneOffset() * 60 * SEC - t;
}
