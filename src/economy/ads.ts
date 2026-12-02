// Реклама за награду. В игре нет принудительной рекламы: показ начинается только по кнопке игрока.
// Правило: награда выдаётся, только если показ действительно состоялся. Нет сети, реклама не загрузилась или
// игрок закрыл её раньше времени — окно закрывается, игра продолжается, награды нет.
// Игра не знает, настоящая это реклама или тестовая: показ идёт через поставщика (AdProvider).
import { emit } from '../bus';
import { logEvent } from '../log';
import { writeSave, type Save } from '../meta';
import { SEC, dayIndex, dayPassed, now } from '../time';
import { pay } from './wallet';

/**
 * Размещения: revive — второй шанс после поражения; double — удвоить монеты за уровень;
 * chest — сундук янтаря по таймеру на карте; reroll — перевыбрать бонусы на станции; daily — удвоить ежедневную награду.
 */
export type PlacementId = 'revive' | 'double' | 'chest' | 'reroll' | 'daily';

export interface Placement {
  id: PlacementId;
  /** не больше стольких показов в сутки */
  perDay: number;
  /** пауза между показами этого размещения, с */
  cooldown: number;
  /** цена янтарём, за которую награду можно взять без рекламы (нет поля — только реклама) */
  amber?: number;
}

export const PLACEMENTS: Record<PlacementId, Placement> = {
  revive: { id: 'revive', perDay: 30, cooldown: 0, amber: 15 },
  double: { id: 'double', perDay: 30, cooldown: 0 },
  chest: { id: 'chest', perDay: 4, cooldown: 3 * 3600 },
  reroll: { id: 'reroll', perDay: 30, cooldown: 0 },
  daily: { id: 'daily', perDay: 1, cooldown: 0 },
};

/** Поставщик рекламы: настоящий SDK или тестовая заглушка. */
export interface AdProvider {
  name: string;
  /** реклама загружена и может быть показана прямо сейчас */
  ready(): boolean;
  /** показать; done(true) — досмотрено, награду можно выдавать; failed — ролик так и не показался */
  show(done: (watched: boolean, failed?: boolean) => void): void;
}

/** Длительность тестовой рекламы, с. */
export const MOCK_AD_SEC = 4;

/**
 * Состояние для окон интерфейса:
 * showing — идёт тестовая реклама (окно рисует панель adMock), failed — реклама не загрузилась (панель adFail).
 */
export const adState: {
  phase: 'idle' | 'showing' | 'failed';
  /** почему награды нет: реклама не загрузилась или игрок закрыл её раньше времени */
  reason: 'unavailable' | 'closed';
  placement: PlacementId | null;
  /** когда начался тестовый показ, мс */
  t0: number;
  done: ((watched: boolean) => void) | null;
  /** тесты: считать, что реклама не загружается */
  forceFail: boolean;
  /** тесты: тестовая реклама «досматривается» мгновенно */
  instant: boolean;
  /**
   * Ролик на экране — у любого поставщика, от вызова show() до ответа. Пока он идёт, игра стоит на паузе,
   * звук остановлен, а холст закрыт (src/main.ts, src/render/renderer.ts): из-под ролика ничего не видно и не слышно.
   */
  onAir: boolean;
} = { phase: 'idle', reason: 'unavailable', placement: null, t0: 0, done: null, forceFail: false, instant: false, onAir: false };

/**
 * Тестовая реклама: окно-заглушка с отсчётом. Стоит по умолчанию, пока не подключён настоящий рекламный SDK,
 * и ведёт себя как он: без сети не «загружается», закрытая раньше времени не засчитывается.
 */
export const mockAds: AdProvider = {
  name: 'mock',
  ready: () => !adState.forceFail && (typeof navigator === 'undefined' || navigator.onLine !== false),
  show: (done) => {
    adState.phase = 'showing';
    adState.t0 = now();
    adState.done = done;
  },
};

let provider: AdProvider = mockAds;

/**
 * Что сделать, когда ролик встаёт на экран и уходит (main.ts ставит сюда остановку звука). Зовётся сразу,
 * а не из кадра: под роликом настоящего SDK WebView может перестать рисовать кадры, а звук при этом идёт.
 */
export const adHooks: { air: (on: boolean) => void } = { air: () => {} };

/** Подключить настоящий рекламный SDK (вызывается один раз при старте, если SDK есть). */
export function setAdProvider(p: AdProvider): void {
  provider = p;
}

export function adProviderName(): string {
  return provider.name;
}

function today(s: Save): void {
  if (dayPassed(s.ads.day)) s.ads = { day: dayIndex(), n: {}, last: s.ads.last };
}

/** Можно ли предложить это размещение сейчас. wait — сколько мс ждать (для таймера на кнопке). */
export function adOffer(s: Save, id: PlacementId): { ok: boolean; reason: 'limit' | 'cooldown' | null; wait: number } {
  today(s);
  const p = PLACEMENTS[id];
  if ((s.ads.n[id] ?? 0) >= p.perDay) return { ok: false, reason: 'limit', wait: 0 };
  const wait = (s.ads.last[id] ?? 0) + p.cooldown * SEC - now();
  if (wait > 0) return { ok: false, reason: 'cooldown', wait };
  return { ok: true, reason: null, wait: 0 };
}

/**
 * Взять награду размещения без рекламы, за янтарь. Работает и без сети; в счёт показов не идёт.
 * true — оплачено и награда выдана.
 */
export function buyOut(s: Save, id: PlacementId, onReward: () => void): boolean {
  const amber = PLACEMENTS[id].amber;
  if (!amber || !pay(s, { amber }, `buyout:${id}`)) return false;
  onReward();
  return true;
}

/**
 * Игрок нажал кнопку «за рекламу». onReward вызывается, только если награда положена:
 * реклама досмотрена или у игрока «Бобёр-премиум» (тогда без показа).
 */
export function requestAd(s: Save, id: PlacementId, onReward: () => void): void {
  if (!adOffer(s, id).ok || adState.phase === 'showing') return;
  const rewarded = (): void => {
    today(s);
    s.ads.n[id] = (s.ads.n[id] ?? 0) + 1;
    s.ads.last[id] = now();
    writeSave(s);
    logEvent('ad', { placement: id, premium: s.premium, provider: provider.name, today: s.ads.n[id] });
    emit(s, 'ad', 1, id);
    onReward();
  };
  if (s.premium) {
    rewarded();
    return;
  }
  adState.placement = id;
  if (!provider.ready()) {
    // реклама не загрузилась: показываем окно «не получилось», награды нет
    adState.phase = 'failed';
    adState.reason = 'unavailable';
    logEvent('adFail', { placement: id, provider: provider.name });
    return;
  }
  adState.onAir = true;
  adHooks.air(true);
  provider.show((watched, failed) => {
    adState.onAir = false;
    adHooks.air(false);
    adState.done = null;
    if (watched) {
      adState.phase = 'idle';
      rewarded();
    } else {
      // не показался или закрыт раньше времени: говорим об этом прямо, награды нет
      adState.phase = 'failed';
      adState.reason = failed ? 'unavailable' : 'closed';
      logEvent(failed ? 'adFail' : 'adSkip', { placement: id, provider: provider.name });
    }
  });
}

/** Тестовая реклама: закончить показ. watched = false — игрок закрыл раньше времени. */
export function finishMockAd(watched: boolean): void {
  adState.done?.(watched);
}

/** Закрыть окно «реклама не загрузилась». */
export function dismissAdFail(): void {
  adState.phase = 'idle';
  adState.placement = null;
}
