// Внешние ссылки игры. Политика конфиденциальности обязана открываться из самой игры (правила RuStore):
// ссылка — в настройках. Текст политики лежит в docs/store/privacy.html и выкладывается по этому адресу.

export const PRIVACY_URL = 'https://wildbots.ru/berezhem-prirodu/privacy.html';

/**
 * Открыть страницу во внешнем браузере. В Android-обёртке Capacitor сам уводит переход на чужой адрес
 * в системный браузер, а игра остаётся открытой; в обычном браузере — новая вкладка.
 */
export function openExternal(url: string): void {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap?.isNativePlatform?.()) location.href = url;
  else window.open(url, '_blank', 'noopener');
}
