// Реклама за награду из Рекламной сети Яндекса — поставщик AdProvider для Android-сборки.
// Сам SDK живёт в нативном плагине (android/…/YandexAdsPlugin.java); сюда он приходит через мост Capacitor,
// который Android-обёртка кладёт в window.Capacitor. В браузере моста нет — остаётся тестовая реклама.
// Ролик грузится заранее: кнопка «за рекламу» не ждёт сети. Не загрузился — пробуем позже, с растущей паузой.
import { logEvent } from '../log';
import type { AdProvider } from './ads';

interface Bridge {
  isNativePlatform?: () => boolean;
  nativePromise: (plugin: string, method: string, options?: object) => Promise<unknown>;
}

const PLUGIN = 'YandexAds';
/** паузы между попытками загрузить ролик, с: сразу после неудачи SDK просит не повторять */
const RETRY_SEC = [15, 30, 60, 120, 300];

/** Поставщик рекламы Яндекса или null, если игра запущена не в Android-обёртке. */
export function yandexAds(): AdProvider | null {
  const cap = (globalThis as { Capacitor?: Bridge }).Capacitor;
  if (!cap?.isNativePlatform?.() || typeof cap.nativePromise !== 'function') return null;

  let loaded = false;
  let loading = false;
  let fails = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const load = (): void => {
    if (loaded || loading) return;
    loading = true;
    if (timer) clearTimeout(timer);
    timer = null;
    cap.nativePromise(PLUGIN, 'loadRewarded').then(
      () => {
        loading = false;
        loaded = true;
        fails = 0;
      },
      (e: { code?: string; message?: string }) => {
        loading = false;
        logEvent('adLoadFail', { provider: 'yandex', code: e?.code, msg: e?.message, try: fails + 1 });
        if (e?.code === 'NO_UNIT') return; // сборка без блока рекламы: повторять бесполезно
        const wait = RETRY_SEC[Math.min(fails, RETRY_SEC.length - 1)];
        fails++;
        timer = setTimeout(load, wait * 1000);
      },
    );
  };

  // сеть вернулась — не ждём конца паузы
  globalThis.addEventListener?.('online', () => {
    fails = 0;
    load();
  });
  load();

  return {
    name: 'yandex',
    ready: () => loaded,
    show: (done) => {
      loaded = false;
      // ролик — через кадр: холст успевает закраситься (renderer, adState.onAir), и игра не проглядывает
      // по краям ролика, где он не закрывает экран (вырез камеры, системная панель)
      const later = (fn: () => void): void => void requestAnimationFrame(() => requestAnimationFrame(fn));
      later(() => cap.nativePromise(PLUGIN, 'showRewarded').then(
        (r) => {
          const res = r as { shown?: boolean; rewarded?: boolean };
          done(res.rewarded === true, res.shown !== true);
          load();
        },
        () => {
          done(false, true);
          load();
        },
      ));
    },
  };
}
