// Магазин: товары за настоящие деньги и то, на что тратится янтарь.
// Покупка идёт через поставщика (StoreProvider): настоящий биллинг магазина приложений или тестовая заглушка.
// Игра выдаёт товар только после подтверждения поставщика — и только через grant().
import { emit } from '../bus';
import { logEvent } from '../log';
import { writeSave, type Save } from '../meta';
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
  /** начать покупку; done(true) — оплата подтверждена */
  buy(id: string, done: (paid: boolean) => void): void;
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

/** Купить товар. onDone получает то, что реально выдано, или null, если покупка не состоялась. */
export function purchase(s: Save, id: string, onDone: (got: Reward | null) => void): void {
  const p = PRODUCT_BY_ID[id];
  if (!p || !canBuy(s, p) || storeState.pending) {
    onDone(null);
    return;
  }
  provider.buy(id, (paid) => {
    storeState.pending = null;
    storeState.done = null;
    if (!paid) {
      logEvent('buyCancel', { id });
      onDone(null);
      return;
    }
    s.bought[id] = (s.bought[id] ?? 0) + 1;
    const got = grant(s, p.reward, `store:${id}`);
    emit(s, 'purchase', 1, id);
    writeSave(s);
    onDone(got);
  });
}

/** Тестовый магазин: игрок подтвердил или отменил покупку. */
export function finishMockPurchase(paid: boolean): void {
  storeState.done?.(paid);
}
