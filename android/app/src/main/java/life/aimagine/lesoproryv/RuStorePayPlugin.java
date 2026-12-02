package life.aimagine.lesoproryv;

import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import ru.rustore.sdk.pay.PurchaseInteractor;
import ru.rustore.sdk.pay.RuStorePayClient;
import ru.rustore.sdk.pay.model.AcknowledgementState;
import ru.rustore.sdk.pay.model.OrderId;
import ru.rustore.sdk.pay.model.PreferredPurchaseType;
import ru.rustore.sdk.pay.model.Product;
import ru.rustore.sdk.pay.model.ProductId;
import ru.rustore.sdk.pay.model.ProductPurchase;
import ru.rustore.sdk.pay.model.ProductPurchaseParams;
import ru.rustore.sdk.pay.model.Purchase;
import ru.rustore.sdk.pay.model.PurchaseAvailabilityResult;
import ru.rustore.sdk.pay.model.ProductPurchaseStatus;
import ru.rustore.sdk.pay.model.PurchaseId;
import ru.rustore.sdk.pay.model.PurchaseType;
import ru.rustore.sdk.pay.model.RuStorePaymentException;
import ru.rustore.sdk.pay.model.SdkTheme;

/**
 * Покупки через RuStore Pay SDK. Мост для src/economy/rustorePay.ts.
 * available — можно ли платить (монетизация включена, приложение и игрок не заблокированы);
 * products — цены товаров из консоли; purchase — одностадийная оплата;
 * purchases — покупки игрока (для выдачи оплаченного, пока игра была закрыта, и восстановления после переустановки);
 * acknowledge — отметить покупку выданной, чтобы расходуемый товар не выдать второй раз.
 * Без console_app_id (BuildConfig.RUSTORE_APP_ID пуст) SDK не создаётся, и available отвечает «нет».
 */
@CapacitorPlugin(name = "RuStorePay")
public class RuStorePayPlugin extends Plugin {

    /** Клиент SDK или null, если в сборке не задан ID приложения в консоли RuStore. */
    static RuStorePayClient client() {
        if (BuildConfig.RUSTORE_APP_ID.isEmpty()) return null;
        try {
            return RuStorePayClient.Companion.getInstance();
        } catch (Exception e) {
            return null;
        }
    }

    /** Возврат из платёжного приложения (СБП, SberPay): SDK должен увидеть интент. */
    static void proceed(Intent intent) {
        RuStorePayClient c = client();
        if (c == null || intent == null) return;
        c.getIntentInteractor().proceedIntent(intent, SdkTheme.LIGHT);
    }

    private static PurchaseInteractor interactor(PluginCall call) {
        RuStorePayClient c = client();
        if (c == null) call.reject("RuStore Pay не подключён в этой сборке", "NO_APP_ID");
        return c == null ? null : c.getPurchaseInteractor();
    }

    private static String reason(Throwable e) {
        return e == null ? "" : e.getClass().getSimpleName() + (e.getMessage() != null ? ": " + e.getMessage() : "");
    }

    @PluginMethod
    public void available(PluginCall call) {
        RuStorePayClient c = client();
        JSObject res = new JSObject();
        if (c == null) {
            res.put("ok", false);
            res.put("reason", "NO_APP_ID");
            call.resolve(res);
            return;
        }
        c.getPurchaseInteractor().getPurchaseAvailability()
            .addOnSuccessListener(r -> {
                boolean ok = r instanceof PurchaseAvailabilityResult.Available;
                res.put("ok", ok);
                if (!ok) res.put("reason", reason(((PurchaseAvailabilityResult.Unavailable) r).getCause()));
                call.resolve(res);
            })
            .addOnFailureListener(e -> {
                res.put("ok", false);
                res.put("reason", reason(e));
                call.resolve(res);
            });
    }

    @PluginMethod
    public void products(PluginCall call) {
        RuStorePayClient c = client();
        if (c == null) {
            call.reject("RuStore Pay не подключён в этой сборке", "NO_APP_ID");
            return;
        }
        List<ProductId> ids = new ArrayList<>();
        JSArray arr = call.getArray("ids", new JSArray());
        for (int i = 0; i < arr.length(); i++) ids.add(new ProductId(arr.optString(i)));
        c.getProductInteractor().getProducts(ids)
            .addOnSuccessListener(list -> {
                JSArray items = new JSArray();
                for (Product p : list) {
                    JSObject o = new JSObject();
                    o.put("id", p.getProductId().getValue());
                    o.put("price", p.getAmountLabel() != null ? p.getAmountLabel().getValue() : null);
                    items.put(o);
                }
                JSObject res = new JSObject();
                res.put("items", items);
                call.resolve(res);
            })
            .addOnFailureListener(e -> call.reject(reason(e), "PRODUCTS"));
    }

    @PluginMethod
    public void purchase(PluginCall call) {
        PurchaseInteractor pi = interactor(call);
        if (pi == null) return;
        String id = call.getString("id", "");
        String order = call.getString("orderId", "");
        // количество, payload и данные игрока не передаём: аккаунтов в игре нет
        ProductPurchaseParams params = new ProductPurchaseParams(new ProductId(id), null, new OrderId(order), null, null, null);
        getActivity().runOnUiThread(() ->
            pi.purchase(params, PreferredPurchaseType.ONE_STEP, SdkTheme.LIGHT, null)
                .addOnSuccessListener(p -> {
                    JSObject res = new JSObject();
                    res.put("id", p.getProductId().getValue());
                    res.put("purchaseId", p.getPurchaseId().getValue());
                    res.put("sandbox", p.getSandbox());
                    if (p.getPurchaseType() != PurchaseType.TWO_STEP) {
                        res.put("status", "paid");
                        call.resolve(res);
                        return;
                    }
                    // ONE_STEP — только пожелание: если магазин провёл двухстадийно, деньги лишь заморожены.
                    // Списываем их сразу; товар выдаём, только когда списание подтверждено
                    pi.confirmTwoStepPurchase(p.getPurchaseId(), null)
                        .addOnSuccessListener(u -> {
                            res.put("status", "paid");
                            call.resolve(res);
                        })
                        .addOnFailureListener(e -> {
                            res.put("status", "failed");
                            res.put("reason", reason(e));
                            call.resolve(res);
                        });
                })
                .addOnFailureListener(e -> {
                    JSObject res = new JSObject();
                    if (e instanceof RuStorePaymentException.ProductPurchaseCancelled) {
                        res.put("status", "cancelled");
                    } else {
                        res.put("status", "failed");
                        res.put("reason", reason(e));
                    }
                    call.resolve(res);
                })
        );
    }

    @PluginMethod
    public void purchases(PluginCall call) {
        PurchaseInteractor pi = interactor(call);
        if (pi == null) return;
        pi.getPurchases(null, null, null)
            .addOnSuccessListener(list -> {
                JSArray items = new JSArray();
                for (Purchase o : list) {
                    if (!(o instanceof ProductPurchase)) continue; // подписок в игре нет
                    ProductPurchase p = (ProductPurchase) o;
                    // заморожено двухстадийной оплатой и не списано (оплата прервалась): списываем, к следующей сверке
                    // покупка станет CONFIRMED и выдастся; до того она не выдаётся
                    if (p.getStatus() == ProductPurchaseStatus.PAID) pi.confirmTwoStepPurchase(p.getPurchaseId(), null);
                    JSObject j = new JSObject();
                    j.put("id", p.getProductId().getValue());
                    j.put("purchaseId", p.getPurchaseId().getValue());
                    j.put("status", String.valueOf(p.getStatus()));
                    j.put("type", String.valueOf(p.getProductType()));
                    j.put("ack", String.valueOf(p.getAcknowledgementState()));
                    j.put("sandbox", p.getSandbox());
                    items.put(j);
                }
                JSObject res = new JSObject();
                res.put("items", items);
                call.resolve(res);
            })
            .addOnFailureListener(e -> call.reject(reason(e), "PURCHASES"));
    }

    @PluginMethod
    public void acknowledge(PluginCall call) {
        PurchaseInteractor pi = interactor(call);
        if (pi == null) return;
        PurchaseId id = new PurchaseId(call.getString("purchaseId", ""));
        pi.updateAcknowledgementState(id, AcknowledgementState.ACKNOWLEDGED, null)
            .addOnSuccessListener(r -> call.resolve())
            .addOnFailureListener(e -> call.reject(reason(e), "ACK"));
    }
}
