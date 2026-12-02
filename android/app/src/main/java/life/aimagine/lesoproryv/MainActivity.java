package life.aimagine.lesoproryv;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // свои плагины регистрируются до super.onCreate: там создаётся мост к WebView
        registerPlugin(YandexAdsPlugin.class);
        registerPlugin(RuStorePayPlugin.class);
        super.onCreate(savedInstanceState);
        if (savedInstanceState == null) RuStorePayPlugin.proceed(getIntent());
        EdgeToEdge.enable(this);
        // Панели прячет плагин SystemBars (capacitor.config.json: hidden). Здесь только поведение: свайп от края показывает их ненадолго.
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView())
            .setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        // возврат из СБП или SberPay после оплаты
        RuStorePayPlugin.proceed(intent);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // после шторки уведомлений или возврата в приложение панели снова прячем
        if (hasFocus) hideSystemBars();
    }

    private void hideSystemBars() {
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).hide(WindowInsetsCompat.Type.systemBars());
    }
}
