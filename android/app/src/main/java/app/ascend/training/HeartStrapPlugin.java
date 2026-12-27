package app.ascend.training;

import android.Manifest;
import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.content.Context;
import android.content.Intent;
import android.location.LocationManager;
import android.os.Handler;
import android.os.Looper;

import androidx.activity.result.ActivityResult;
import androidx.core.location.LocationManagerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

// The bridge between the screens (src/integrations/heartStrap.ts) and HeartStrap. The strap stays connected while a screen
// listens, and with the screen off only during a guided run, whose service keeps the app awake.
@CapacitorPlugin(name = "HeartStrap", permissions = {
    @Permission(alias = "strap", strings = { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT }),
    @Permission(alias = "place", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
})
public class HeartStrapPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private HeartStrap strap;
    private boolean visible = true;

    @Override
    public void load() {
        strap = HeartStrap.of(getContext());
        strap.attach(this, state -> {
            if (visible) notifyListeners("state", describe(state));
        }, () -> RouteCueService.isRunning() || (visible && hasListeners("state")));
    }

    @Override
    protected void handleOnStart() {
        visible = true;
        HeartStrap.guarded(() -> notifyListeners("state", describe(strap.state())));
        HeartStrap.guarded(strap::look);
    }

    // Not in handleOnPause: the question of Android for a permission pauses the app too.
    @Override protected void handleOnStop() { visible = false; }

    @Override
    protected void handleOnDestroy() { strap.detach(this, RouteCueService::isRunning); }

    /** What the phone has and allows, and which strap is yours. */
    @PluginMethod
    public void check(PluginCall call) {
        main.post(() -> {
            JSObject out = new JSObject();
            out.put("radio", strap.hasRadio());
            out.put("bluetooth", strap.isRadioOn());
            out.put("permission", permission());
            out.put("byPlace", !HeartStrap.ownPermissions());
            out.put("place", placeOn());
            if (strap.name() != null) out.put("name", strap.name());
            call.resolve(out);
        });
    }

    @PluginMethod
    public void ask(PluginCall call) {
        if (strap.mayUse()) asked(call);
        else requestPermissionForAlias(alias(), call, "asked");
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        main.post(() -> {
            strap.wake();
            JSObject out = new JSObject();
            out.put("permission", permission());
            call.resolve(out);
        });
    }

    /** Android asks itself whether Bluetooth may go on. */
    @PluginMethod
    public void turnOn(PluginCall call) {
        try {
            startActivityForResult(call, new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), "turnedOn");
        } catch (RuntimeException e) {
            call.reject("not asked", "refused");
        }
    }

    @ActivityCallback
    private void turnedOn(PluginCall call, ActivityResult result) {
        if (call == null) return;
        boolean on = result.getResultCode() == Activity.RESULT_OK;
        if (on) main.post(strap::wake);
        JSObject out = new JSObject();
        out.put("bluetooth", on);
        call.resolve(out);
    }

    /** Every strap comes as an event `found`, more than once; the call itself ends with the search. */
    @PluginMethod
    public void find(PluginCall call) {
        main.post(() -> strap.find(new HeartStrap.Finder() {
            @Override
            public void onFound(String address, String name, int rssi) {
                JSObject one = new JSObject();
                one.put("id", address);
                one.put("name", name);
                one.put("rssi", rssi);
                notifyListeners("found", one);
            }

            @Override
            public void onEnd(String why) {
                JSObject out = new JSObject();
                if (why != null) out.put("why", why);
                call.resolve(out);
            }
        }));
    }

    @PluginMethod
    public void stopFind(PluginCall call) {
        main.post(() -> {
            strap.endFind(null);
            call.resolve();
        });
    }

    @PluginMethod
    public void pair(PluginCall call) {
        String id = call.getString("id");
        if (id == null || !BluetoothAdapter.checkBluetoothAddress(id)) {
            call.reject("no strap", "strap");
            return;
        }
        main.post(() -> {
            strap.pair(id, call.getString("name", ""));
            call.resolve();
        });
    }

    @PluginMethod
    public void forget(PluginCall call) {
        main.post(() -> {
            strap.forget();
            call.resolve();
        });
    }

    @PluginMethod
    public void start(PluginCall call) {
        main.post(() -> {
            strap.start();
            call.resolve(describe(strap.state()));
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            strap.stop();
            call.resolve();
        });
    }

    private static String alias() { return HeartStrap.ownPermissions() ? "strap" : "place"; }

    // "denied" is only when Android no longer shows its question.
    private String permission() {
        if (strap.mayUse()) return "granted";
        return getPermissionState(alias()) == PermissionState.DENIED ? "denied" : "ask";
    }

    // Before Android 12 a search finds nothing while the location of the phone is off, and says nothing about it.
    private boolean placeOn() {
        if (HeartStrap.ownPermissions()) return true;
        LocationManager places = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        return places != null && LocationManagerCompat.isLocationEnabled(places);
    }

    private static JSObject describe(HeartStrap.State state) {
        JSObject out = new JSObject();
        out.put("phase", state.phase);
        if (state.bpm > 0) out.put("bpm", state.bpm);
        if (state.loose) out.put("loose", true);
        if (state.lost) out.put("lost", true);
        return out;
    }
}
