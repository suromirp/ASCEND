package app.ascend.training;

import android.app.KeyguardManager;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.WindowManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final long AGAIN_MS = 30_000;
    private static long goneMs = -AGAIN_MS;
    private boolean aboveLock;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The own bridge to the widget (src/integrations/widgetBridge.ts); before super, as Capacitor requires.
        registerPlugin(WidgetBridgePlugin.class);
        // Offering a file to another app (src/integrations/fileSender.ts).
        registerPlugin(FileOpenPlugin.class);
        // Other audio goes softer while the rest bell sounds (src/integrations/deviceShell.ts).
        registerPlugin(AudioFocusPlugin.class);
        // The enlarged map of Route may be landscape (src/integrations/deviceShell.ts#freeRotation).
        registerPlugin(OrientationPlugin.class);
        // Short cues at a turn while you run a loop (src/integrations/routeCues.ts).
        registerPlugin(RouteCuesPlugin.class);
        // The live heart rate of a chest strap (src/integrations/heartStrap.ts).
        registerPlugin(HeartStrapPlugin.class);
        // Forge above the lock screen, with its live notification (src/integrations/forgeLock.ts).
        registerPlugin(ForgeLockPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null) getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) { return keepRunning(); }

            // A fresh page opens on the app itself, and that stays behind the lock screen.
            @Override
            public void onPageStarted(WebView view) { overLock(false); }
        });
    }

    /** Only a guided run (RouteCuesPlugin) and a training in Forge (ForgeLockPlugin) ask for this. */
    void overLock(boolean on) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) setShowWhenLocked(on);
        else if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED);
        // Android can leave a screen that already stood above the lock there until something else happens.
        if (aboveLock && !on && getSystemService(KeyguardManager.class).isKeyguardLocked() && getSystemService(PowerManager.class).isInteractive()) moveTaskToBack(true);
        aboveLock = on;
    }

    // Android may end the page when memory is short, and then ends the whole app unless told otherwise. During a guided
    // run that would silence the cues, so only the screen starts again; when that fails twice in a row it closes.
    private boolean keepRunning() {
        if (!RouteCueService.isRunning()) return false;
        long now = SystemClock.elapsedRealtime();
        boolean again = now - goneMs < AGAIN_MS;
        goneMs = now;
        if (again) finish();
        else recreate();
        return true;
    }
}
