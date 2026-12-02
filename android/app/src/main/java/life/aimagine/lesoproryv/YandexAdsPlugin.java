package life.aimagine.lesoproryv;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.yandex.mobile.ads.common.AdError;
import com.yandex.mobile.ads.common.AdRequest;
import com.yandex.mobile.ads.common.AdRequestError;
import com.yandex.mobile.ads.common.ImpressionData;
import com.yandex.mobile.ads.common.YandexAds;
import com.yandex.mobile.ads.rewarded.Reward;
import com.yandex.mobile.ads.rewarded.RewardedAd;
import com.yandex.mobile.ads.rewarded.RewardedAdEventListener;
import com.yandex.mobile.ads.rewarded.RewardedAdLoadListener;
import com.yandex.mobile.ads.rewarded.RewardedAdLoader;

/**
 * Реклама за награду из Рекламной сети Яндекса. Мост для src/economy/yandexAds.ts.
 * loadRewarded — загрузить ролик заранее; showRewarded — показать, ответ { shown, rewarded }.
 * Награду игра выдаёт только при rewarded = true. Блок рекламы — BuildConfig.YANDEX_REWARDED_ID:
 * в отладочной сборке демо-блок Яндекса, в релизной — из gradle-свойства yandexRewardedId.
 */
@CapacitorPlugin(name = "YandexAds")
public class YandexAdsPlugin extends Plugin {

    private RewardedAdLoader loader;
    private RewardedAd ad;

    @Override
    public void load() {
        // в отладочной сборке SDK пишет в logcat (тег YandexAds), почему ролик не загрузился
        if (BuildConfig.DEBUG) YandexAds.enableLogging(true);        YandexAds.initialize(getContext(), () -> {});
        loader = new RewardedAdLoader(getContext());
    }

    @PluginMethod
    public void loadRewarded(PluginCall call) {
        String unit = BuildConfig.YANDEX_REWARDED_ID;
        if (unit.isEmpty()) {
            call.reject("в сборке не задан блок рекламы (yandexRewardedId)", "NO_UNIT");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (ad != null) {
                call.resolve();
                return;
            }
            loader.loadAd(new AdRequest.Builder(unit).build(), new RewardedAdLoadListener() {
                @Override
                public void onAdLoaded(RewardedAd loaded) {
                    ad = loaded;
                    call.resolve();
                }

                @Override
                public void onAdFailedToLoad(AdRequestError error) {
                    call.reject(error.getDescription(), String.valueOf(error.getCode()));
                }
            });
        });
    }

    @PluginMethod
    public void showRewarded(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            RewardedAd shown = ad;
            ad = null;
            if (shown == null) {
                finish(call, false, false);
                return;
            }
            final boolean[] rewarded = { false };
            shown.setAdEventListener(new RewardedAdEventListener() {
                @Override
                public void onAdShown() {}

                @Override
                public void onAdFailedToShow(AdError error) {
                    shown.setAdEventListener(null);
                    finish(call, false, false);
                }

                @Override
                public void onAdDismissed() {
                    shown.setAdEventListener(null);
                    finish(call, true, rewarded[0]);
                }

                @Override
                public void onAdClicked() {}

                @Override
                public void onAdImpression(ImpressionData data) {}

                @Override
                public void onRewarded(Reward reward) {
                    rewarded[0] = true;
                }
            });
            shown.show(getActivity());
        });
    }

    private static void finish(PluginCall call, boolean shown, boolean rewarded) {
        JSObject res = new JSObject();
        res.put("shown", shown);
        res.put("rewarded", rewarded);
        call.resolve(res);
    }
}
