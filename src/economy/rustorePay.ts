// Покупки через RuStore Pay — поставщик StoreProvider для Android-сборки.
// SDK живёт в нативном плагине (android/…/RuStorePayPlugin.java), сюда приходит через мост Capacitor.
// Поставщик появляется, только если RuStore разрешает платить (монетизация включена) и в консоли заведены
// все товары игры: иначе лавка остаётся закрытой (storeOpen()), а не продаёт то, чего нет в магазине.
import { logEvent } from '../log';
import { PRODUCTS, type PaidPurchase, type StoreProvider } from './store';

interface Bridge {
  isNativePlatform?: () => boolean;
  nativePromise: (plugin: string, method: string, options?: object) => Promise<unknown>;
}

const PLUGIN = 'RuStorePay';

/** Поставщик RuStore Pay или null: не Android, платежи недоступны или в консоли нет товаров игры. */
export async function rustorePay(): Promise<StoreProvider | null> {
  const cap = (globalThis as { Capacitor?: Bridge }).Capacitor;
  if (!cap?.isNativePlatform?.() || typeof cap.nativePromise !== 'function') return null;
  const call = <T>(method: string, options?: object): Promise<T> => cap.nativePromise(PLUGIN, method, options) as Promise<T>;

  try {
    const av = await call<{ ok: boolean; reason?: string }>('available');
    if (!av.ok) {
      logEvent('payOff', { reason: av.reason ?? '' });
      return null;
    }
    const ids = PRODUCTS.map((p) => p.id);
    const got = await call<{ items: { id: string; price: string | null }[] }>('products', { ids });
    const prices = new Map(got.items.map((p) => [p.id, p.price]));
    const missing = ids.filter((id) => !prices.has(id));
    if (missing.length) {
      logEvent('payOff', { reason: 'products', missing });
      return null;
    }

    return {
      name: 'rustore',
      price: (id) => prices.get(id) ?? null,
      buy: (id, done) => {
        // свой номер заказа: по нему покупку видно в отчётах RuStore
        const orderId = `${id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        call<{ status: string; purchaseId?: string; reason?: string; sandbox?: boolean }>('purchase', { id, orderId }).then(
          (r) => {
            if (r.status === 'paid' && r.purchaseId) {
              if (r.sandbox) logEvent('paySandbox', { id });
              done(true, r.purchaseId);
              return;
            }
            if (r.status !== 'cancelled') logEvent('buyFail', { id, reason: r.reason ?? r.status });
            done(false);
          },
          (e: { message?: string }) => {
            logEvent('buyFail', { id, reason: e?.message ?? 'bridge' });
            done(false);
          },
        );
      },
      // не дошло до магазина — не страшно: покупка останется «не выданной», квитанция в сохранении не даст
      // выдать её второй раз, а сверка при следующем запуске повторит подтверждение
      confirm: (purchaseId) => {
        call('acknowledge', { purchaseId }).catch((e: { message?: string }) => logEvent('ackFail', { purchaseId, msg: e?.message ?? '' }));
      },
      paid: async (): Promise<PaidPurchase[]> => {
        const r = await call<{ items: { id: string; purchaseId: string; status: string; ack: string }[] }>('purchases');
        // одностадийная оплата: «CONFIRMED» — деньги списаны; остальные статусы — не оплачено или возвращено
        return r.items.filter((p) => p.status === 'CONFIRMED').map((p) => ({ id: p.id, purchaseId: p.purchaseId, confirmed: p.ack === 'ACKNOWLEDGED' }));
      },
    };
  } catch (e) {
    logEvent('payOff', { reason: String((e as { message?: string })?.message ?? e) });
    return null;
  }
}
