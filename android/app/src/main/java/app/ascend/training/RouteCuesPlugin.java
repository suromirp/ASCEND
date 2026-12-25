package app.ascend.training;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;

// The bridge between the screen of a guided run (src/integrations/routeCues.ts) and RouteCueService. The web app gives
// the line, the cues, the sounds and the texts, so those change without a new app.
@CapacitorPlugin(name = "RouteCues")
public class RouteCuesPlugin extends Plugin {
    private static final int MAX_POINTS = 50_000;
    private final Handler main = new Handler(Looper.getMainLooper());
    private CuePlayer preview;
    private boolean visible = true;
    // With the screen off nobody looks; the screen asks for `status` when it is back.
    private final RouteCueService.Listener listener = state -> {
        if (visible || state == null) notifyListeners("state", describe(state));
    };

    @Override
    public void load() {
        RouteCueService.listen(listener);
    }

    // The end may have come in between, also when the page itself never went away.
    @Override
    protected void handleOnResume() {
        visible = true;
        RouteCueService.State state = RouteCueService.current();
        if (state != null) notifyListeners("state", describe(state));
    }

    @Override protected void handleOnPause() { visible = false; }

    /** What is missing before a run can start. */
    @PluginMethod
    public void check(PluginCall call) {
        Context context = getContext();
        LocationManager places = (LocationManager) context.getSystemService(Context.LOCATION_SERVICE);
        JSObject out = new JSObject();
        out.put("place", precise());
        out.put("gps", places != null && places.isProviderEnabled(LocationManager.GPS_PROVIDER));
        out.put("notifications", NotificationManagerCompat.from(context).areNotificationsEnabled());
        out.put("earbuds", earbuds());
        call.resolve(out);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!precise()) {
            call.reject("no precise location", "place");
            return;
        }
        RouteCueService.Guide guide;
        try {
            guide = guide(call);
        } catch (JSONException | IllegalArgumentException e) {
            call.reject("unreadable route", "route");
            return;
        }
        guide.started = good -> {
            if (good) call.resolve();
            else call.reject("not started", "refused");
        };
        // On the main thread, like the service itself.
        main.post(() -> {
            try {
                RouteCueService.start(getContext(), guide);
            } catch (RuntimeException e) {
                // Android refuses this when the app is not on the screen.
                call.reject("not started", "refused");
            }
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            RouteCueService.stop(getContext());
            call.resolve();
        });
    }

    @PluginMethod
    public void status(PluginCall call) { call.resolve(describe(RouteCueService.current())); }

    /** Lets you hear one sound, the way it sounds during a run. */
    @PluginMethod
    public void preview(PluginCall call) {
        Map<String, CuePlayer.Sound> sounds;
        try {
            sounds = sounds(call.getObject("sounds", new JSObject()));
        } catch (JSONException | IllegalArgumentException e) {
            call.reject("unreadable sound", "sound");
            return;
        }
        String key = call.getString("key", "left");
        boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", false));
        String language = call.getString("language", "nl-NL");
        main.post(() -> {
            if (preview != null) preview.release();
            CuePlayer player = new CuePlayer(getContext(), main, sounds, vibrate, language);
            preview = player;
            CuePlayer.Sound sound = sounds.get(key);
            // The voice needs a moment to wake up.
            main.postDelayed(() -> player.play(key), sound != null && sound.say != null ? 700 : 0);
            player.releaseAfter(8000);
            call.resolve();
        });
    }

    @Override
    protected void handleOnDestroy() {
        RouteCueService.unlisten(listener);
        main.post(() -> {
            if (preview != null) preview.release();
            preview = null;
        });
    }

    private boolean precise() {
        return ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean earbuds() {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio == null) return false;
        for (AudioDeviceInfo device : audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            switch (device.getType()) {
                case AudioDeviceInfo.TYPE_BLUETOOTH_A2DP:
                case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
                case AudioDeviceInfo.TYPE_WIRED_HEADSET:
                case AudioDeviceInfo.TYPE_USB_HEADSET:
                case AudioDeviceInfo.TYPE_HEARING_AID:
                case AudioDeviceInfo.TYPE_BLE_HEADSET:
                    return true;
                default:
            }
        }
        return false;
    }

    private static RouteCueService.Guide guide(PluginCall call) throws JSONException {
        JSArray line = call.getArray("line");
        if (line == null || line.length() < 2 || line.length() > MAX_POINTS) throw new IllegalArgumentException("line");
        double[] lat = new double[line.length()];
        double[] lon = new double[line.length()];
        for (int i = 0; i < lat.length; i++) {
            JSONArray point = line.getJSONArray(i);
            lat[i] = point.getDouble(0);
            lon[i] = point.getDouble(1);
        }
        List<RouteFollower.Cue> cues = new ArrayList<>();
        JSArray given = call.getArray("cues", new JSArray());
        for (int i = 0; i < given.length(); i++) {
            JSONObject cue = given.getJSONObject(i);
            cues.add(new RouteFollower.Cue(cue.getString("key"), cue.getDouble("atM"), cue.getDouble("lastM")));
        }
        JSObject texts = call.getObject("texts");
        if (texts == null) throw new IllegalArgumentException("texts");
        RouteCueService.Guide guide = new RouteCueService.Guide();
        guide.follower = new RouteFollower(lat, lon, cues, call.getDouble("leadSec", 8.0));
        guide.sounds = sounds(call.getObject("sounds", new JSObject()));
        guide.vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", false));
        guide.language = call.getString("language", "nl-NL");
        guide.channel = texts.getString("channel", "ASCEND");
        guide.stop = texts.getString("stop", "Stop");
        guide.waiting = texts.getString("waiting", "");
        guide.distance = texts.getString("distance", "{m} m");
        guide.labels = new HashMap<>();
        JSONObject labels = texts.optJSONObject("labels");
        if (labels != null) for (Iterator<String> keys = labels.keys(); keys.hasNext(); ) {
            String key = keys.next();
            guide.labels.put(key, labels.getString(key));
        }
        return guide;
    }

    private static Map<String, CuePlayer.Sound> sounds(JSONObject given) throws JSONException {
        Map<String, CuePlayer.Sound> out = new HashMap<>();
        for (Iterator<String> keys = given.keys(); keys.hasNext(); ) {
            String key = keys.next();
            JSONObject sound = given.getJSONObject(key);
            WavSound wav = sound.has("wav") ? WavSound.parse(Base64.decode(sound.getString("wav"), Base64.DEFAULT)) : null;
            if (sound.has("wav") && wav == null) throw new IllegalArgumentException("wav");
            out.put(key, new CuePlayer.Sound(wav, sound.has("say") ? sound.getString("say") : null, (float) sound.optDouble("pan", 0)));
        }
        return out;
    }

    private static JSObject describe(RouteCueService.State state) {
        JSObject out = new JSObject();
        out.put("phase", state == null ? "none" : state.phase);
        if (state == null) return out;
        out.put("found", state.found);
        out.put("alongM", state.alongM);
        if (state.nextKey != null) {
            out.put("nextKey", state.nextKey);
            out.put("nextM", state.nextM);
        }
        if (state.hasPlace) {
            out.put("lat", state.lat);
            out.put("lon", state.lon);
            out.put("accuracyM", state.accuracyM);
            if (!Double.isNaN(state.bearing)) out.put("bearing", state.bearing);
        }
        return out;
    }
}
