// Журнал игры — чтобы разбирать жалобы вида «посреди уровня стало слабо стрелять».
// Каждая запись идёт в консоль (в Android-приложении это logcat: `adb logcat | grep "\[LP\]"`),
// последние MAX записей держатся в памяти и сохраняются в localStorage (`lesoproryv.log.v1`).
const KEY = 'lesoproryv.log.v1';
const MAX = 400;

const buf: string[] = [];
let restored = false;

function restore(): void {
  if (restored) return;
  restored = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const old = JSON.parse(raw) as unknown;
      if (Array.isArray(old)) for (const x of old) if (typeof x === 'string') buf.push(x);
    }
  } catch {
    /* хранилище недоступно — журнал только в памяти */
  }
}

/** Записать событие: короткий тег и плоские данные. */
export function logEvent(tag: string, data: Record<string, unknown> = {}): void {
  restore();
  const line = `[LP] ${new Date().toISOString().slice(5, 19).replace('T', ' ')} ${tag} ${JSON.stringify(data)}`;
  buf.push(line);
  if (buf.length > MAX) buf.splice(0, buf.length - MAX);
  console.log(line);
}

/** Сохранить журнал (вызывать не каждый кадр: на снимках состояния и в конце уровня). */
export function flushLog(): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(buf));
  } catch {
    /* хранилище недоступно — не страшно */
  }
}

export function readLog(): string[] {
  restore();
  return buf.slice();
}
