package app.ascend.training;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;

// The lock screen of the phone, for what may stand above it: a guided run and Forge.
final class PhoneLock {
    private PhoneLock() { }

    static KeyguardManager of(Context context) { return (KeyguardManager) context.getSystemService(Context.KEYGUARD_SERVICE); }

    /** Asks for the code when the phone is locked; `unlocked` is false when you do not give it. On the main thread. */
    static void unlock(Activity activity, PluginCall call, Runnable opened) {
        if (!of(activity).isKeyguardLocked()) {
            opened.run();
            answer(call, true);
            return;
        }
        of(activity).requestDismissKeyguard(activity, new KeyguardManager.KeyguardDismissCallback() {
            @Override public void onDismissSucceeded() {
                opened.run();
                answer(call, true);
            }
            @Override public void onDismissCancelled() { answer(call, false); }
            @Override public void onDismissError() { answer(call, false); }
        });
    }

    private static void answer(PluginCall call, boolean unlocked) {
        JSObject out = new JSObject();
        out.put("unlocked", unlocked);
        call.resolve(out);
    }
}
