// Магазин: товары за настоящие деньги и то, на что тратится янтарь.
// Покупка идёт через поставщика (StoreProvider): настоящий биллинг магазина приложений или тестовая заглушка.
// Игра выдаёт товар только после подтверждения поставщика — и только через grant().
// Настоящий магазин присылает purchaseId: по нему покупка выдаётся ровно один раз (квитанция в сохранении пишется
// до того, как магазину сообщают «выдано»), а оплаченное, пока игра была закрыта, выдаёт restorePurchases().
import { emit } from '../bus';
import { logEvent } from '../log';
import { RECEIPTS_MAX, writeSave, type Save } from '../meta';
import { DAY, now } from '../time';
import { grant, type Reward } from './wallet';
import { byId } from '../util';

export interface Product {
  id: string;
  name: string;
  /** что внутри, одной-двумя строками */
  desc: string;
  /** цена для показа, пока магазин не сообщил свою (в заглушке — всегда она) */
  price: string;
  reward: Reward;
  /** покупается один раз */
  once?: boolean;
  /** подпись-ярлык: «выгодно», «хит» */
  tag?: string;
}

/** Сколько длится предложение стартового набора с первой сессии. */
export const STARTER_DAYS = 3;

export const PRODUCTS: Product[] = [
  {
    id: 'starter',
    name: 'Набор молодого бобра',
    desc: '300 янтаря, 3 000 монет, Гусь возмездия (уже есть — его чертежи) и Золотая каска. Один раз и только первые три дня.',
    price: '99 ₽',
    reward: { amber: 300, coins: 3000, weapon: 'goose', gadgets: ['hat_gold'] },
    once: true,
    tag: 'в 5 раз выгоднее',
  },
  {
    id: 'premium',
    name: 'Бобёр-премиум',
    desc: 'Все награды «за рекламу» выдаются сразу, без просмотра. Навсегда. И 100 янтаря сверху.',
    price: '299 ₽',
    reward: { premium: true, amber: 100 },
    once: true,
    tag: 'без рекламы',
  },
  { id: 'amber_s', name: 'Горсть янтаря', desc: '80 янтаря', price: '79 ₽', reward: { amber: 80 } },
  { id: 'amber_m', name: 'Банка янтаря', desc: '250 янтаря', price: '199 ₽', reward: { amber: 250 }, tag: '+25%' },
  { id: 'amber_l', name: 'Ведро янтаря', desc: '700 янтаря', price: '449 ₽', reward: { amber: 700 }, tag: '+55%' },
  { id: 'amber_xl', name: 'Тачка янтаря', desc: '1 600 янтаря', price: '899 ₽', reward: { amber: 1600 }, tag: '+78%' },
];

export const PRODUCT_BY_ID: Record<string, Product> = /*#__PURE__*/ byId(PRODUCTS);

/** Поставщик покупок: магазин приложений или тестовая заглушка. */
export interface StoreProvider {
  name: string;
  /** цена от магазина (с валютой игрока); null — магазин ещё не ответил, показываем цену из записи */
  price(id: string): string | null;
  /** начать покупку; done(true) — оплата подтверждена; purchaseId — номер покупки у настоящего магазина */
  buy(id: string, done: (paid: boolean, purchaseId?: string) => void): void;
  /** сообщить магазину, что покупка выдана (после записи квитанции в сохранение) */
  confirm?(purchaseId: string): void;
  /** оплаченные покупки игрока у магазина: для выдачи пропущенного и восстановления после переустановки */
  paid?(): Promise<PaidPurchase[]>;
}

/** Оплаченная покупка у магазина. confirmed — магазину уже сообщили, что она выдана. */
export interface PaidPurchase {
  id: string;
  purchaseId: string;
  confirmed: boolean;
}

/**
 * Состояние для окна тестовой покупки (панель buyMock): какой товар ждёт подтверждения.
 */
export const storeState: { pending: string | null; done: ((paid: boolean) => void) | null } = { pending: null, done: null };

/**
 * Тестовый магазин: вместо оплаты показывает окно «Тестовая покупка — деньги не списываются».
 * Стоит по умолчанию, пока не подключён биллинг магазина приложений.
 */
export const mockStore: StoreProvider = {
  name: 'mock',
  price: () => null,
  buy: (id, done) => {
    storeState.pending = id;
    storeState.done = done;
  },
};

let provider: StoreProvider = mockStore;
/** идёт оплата у настоящего магазина: вторую покупку не начинаем */
let buying = false;
/** куда показать то, что выдано восстановлением (окно «Получено»); ставит main.ts */
let onRestored: ((got: Reward) => void) | null = null;

export function setRestoredHandler(fn: (got: Reward) => void): void {
  onRestored = fn;
}

/** Подключить настоящий биллинг (один раз при старте, если он есть). */
export function setStoreProvider(p: StoreProvider): void {
  provider = p;
}

/**
 * Можно ли продавать за деньги. С тестовой заглушкой — только на dev-сервере и в тестовой сборке: в сборке
 * для игроков заглушка выдала бы товар бесплатно. Пока биллинг магазина не подключён, лавки у игрока нет.
 */
export function storeOpen(): boolean {
  return !storeFlags.closed && (__DEV_HOOK__ || provider !== mockStore);
}

/** Тесты и скриншоты: показать игру такой, какой её видит игрок без подключённого биллинга. */
export const storeFlags = { closed: false };

export function storeProviderName(): string {
  return provider.name;
}

export function priceOf(p: Product): string {
  return provider.price(p.id) ?? p.price;
}

/** Сколько ещё действует стартовый набор, мс (0 — время вышло или уже куплен). */
export function starterLeft(s: Save): number {
  if (s.bought.starter || !s.firstSeen) return 0;
  return Math.max(0, s.firstSeen + STARTER_DAYS * DAY - now());
}

/** Можно ли сейчас купить товар. */
export function canBuy(s: Save, p: Product): boolean {
  if (p.once && s.bought[p.id]) return false;
  if (p.id === 'starter') return starterLeft(s) > 0;
  return true;
}

/**
 * Выдать оплаченный товар. С purchaseId — ровно один раз: уже выданную покупку только подтверждаем магазину.
 * null — выдавать нечего (повтор).
 */
function deliver(s: Save, p: Product, purchaseId: string | undefined, src: string): Reward | null {
  if (purchaseId && s.receipts.includes(purchaseId)) {
    provider.confirm?.(purchaseId);
    return null;
  }
  s.bought[p.id] = (s.bought[p.id] ?? 0) + 1;
  const got = grant(s, p.reward, `${src}:${p.id}`);
  emit(s, 'purchase', 1, p.id);
  if (purchaseId) s.receipts = [...s.receipts, purchaseId].slice(-RECEIPTS_MAX);
  writeSave(s);
  logEvent('buy', { id: p.id, src, purchaseId: purchaseId ?? null, provider: provider.name });
  if (purchaseId) provider.confirm?.(purchaseId);
  return got;
}

/** Купить товар. onDone получает то, что реально выдано, или null, если покупка не состоялась. */
export function purchase(s: Save, id: string, onDone: (got: Reward | null) => void): void {
  const p = PRODUCT_BY_ID[id];
  if (!p || !canBuy(s, p) || storeState.pending || buying) {
    onDone(null);
    return;
  }
  buying = true;
  provider.buy(id, (paid, purchaseId) => {
    buying = false;
    storeState.pending = null;
    storeState.done = null;
    if (!paid) {
      logEvent('buyCancel', { id });
      onDone(null);
      // «отменено» могло прийти, когда деньги уже списаны (закрыли окно банка после оплаты): сверяемся с магазином
      restorePurchases(s);
      return;
    }
    onDone(deliver(s, p, purchaseId, 'store'));
  });
}

/**
 * Сверить покупки с магазином и выдать оплаченное, но не выданное: оплату, которая прошла, пока игра была закрыта,
 * и разовые товары (премиум, набор) после переустановки. Расходуемое, о выдаче которого магазин уже знает, повторно
 * не выдаётся. Выданное показывается окном «Получено» через setRestoredHandler().
 */
export function restorePurchases(s: Save): void {
  const list = provider.paid?.();
  if (!list) return;
  void list.then(
    (items) => {
      for (const it of items) {
        const p = PRODUCT_BY_ID[it.id];
        if (!p) continue;
        // разовый товар — по факту владения; расходуемый — пока магазин не знает, что он выдан
        const owed = p.once ? !s.bought[p.id] : !it.confirmed;
        if (!owed) {
          // выдано, а «выдано» до магазина не дошло (у разовых товаров сюда попадаем и при повторной сверке)
          if (!it.confirmed && s.receipts.includes(it.purchaseId)) provider.confirm?.(it.purchaseId);
          continue;
        }
        const got = deliver(s, p, it.purchaseId, 'restore');
        if (got) onRestored?.(got);
      }
    },
    (e: unknown) => logEvent('restoreFail', { provider: provider.name, msg: String((e as { message?: string })?.message ?? e) }),
  );
}

/** Тестовый магазин: игрок подтвердил или отменил покупку. */
export function finishMockPurchase(paid: boolean): void {
  storeState.done?.(paid);
}
