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

/** Сколько осталось до местной полночи, мс. */
export function msToMidnight(t = now()): number {
  return (dayIndex(t) + 1) * DAY + new Date(t).getTimezoneOffset() * 60 * SEC - t;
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
 * Защита от перевода часов назад. Сохранение помнит последнее увиденное время; если сейчас заметно раньше —
 * часы откатили, и ежедневные награды не выдаются, пока время не догонит. Перевод вперёд офлайн не ловится —
 * в одиночной игре это вредит только самому игроку.
 */
export function clockOk(save: { clock: number }): boolean {
  const t = now();
  if (t + 10 * 60 * SEC < save.clock) return false;
  save.clock = t;
  return true;
}
