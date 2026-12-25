package app.ascend.training;

import android.app.Activity;
import android.content.pm.ActivityInfo;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// The enlarged map of Route may be landscape; the rest of the app stays upright
// (android:screenOrientation="portrait" in the manifest, 2026-11-11-portrait-only.md). `free` lets the app turn
// with the phone (and follows the user's rotation lock), `portrait` puts it back. Called through
// src/integrations/deviceShell.ts#freeRotation. No permission, no network.
@CapacitorPlugin(name = "Orientation")
public class OrientationPlugin extends Plugin {
    @PluginMethod
    public void free(PluginCall call) {
        set(ActivityInfo.SCREEN_ORIENTATION_FULL_USER);
        call.resolve();
    }

    @PluginMethod
    public void portrait(PluginCall call) {
        set(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        call.resolve();
    }

    private void set(int value) {
        Activity activity = getActivity();
        if (activity == null) return;
        activity.runOnUiThread(() -> activity.setRequestedOrientation(value));
    }
}
