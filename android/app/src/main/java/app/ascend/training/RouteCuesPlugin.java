package app.ascend.training;

import android.Manifest;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Base64;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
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
    private static final int MAX_STEPS = 200;
    private static final long VOICE_WAIT_MS = 3000;
    private final Handler main = new Handler(Looper.getMainLooper());
    private CuePlayer preview;
    private boolean visible = true;
    private boolean toldOff;
    // With the screen off nobody looks; the screen asks for `status` when it is back.
    private final RouteCueService.Listener listener = state -> {
        // The run is over, so the lock screen comes back in front.
        if (!RouteCueService.isRunning()) main.post(() -> overLock(false));
        // Off the route the page asks for a new one, so it hears that too, and once that it is over.
        boolean off = state != null && "off".equals(state.phase);
        if (visible || state == null || off || toldOff) notifyListeners("state", describe(state));
        toldOff = off;
    };

    @Override
    public void load() {
        RouteCueService.listen(listener);
        // Two weeks is two weeks, also when nobody opens the list.
        new Thread(() -> RunLog.kept(logFolder(), System.currentTimeMillis())).start();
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
        PowerManager power = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
        out.put("saver", power != null && power.isPowerSaveMode());
        // What an app from before these parts leaves out.
        out.put("testMode", true);
        out.put("heartLog", true);
        out.put("spokenMetres", true);
        out.put("changeSound", true);
        out.put("roundabouts", true);
        out.put("otherWay", true);
        out.put("newRoute", true);
        out.put("steps", true);
        out.put("saysLonger", true);
        out.put("hills", true);
        out.put("freeRun", true);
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

    /** Another choice of sound while you run; empty sounds without vibration are silence. */
    @PluginMethod
    public void change(PluginCall call) {
        Map<String, CuePlayer.Sound> sounds;
        try {
            sounds = sounds(call.getObject("sounds", new JSObject()));
        } catch (JSONException | IllegalArgumentException e) {
            call.reject("unreadable sound", "sound");
            return;
        }
        boolean vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", false));
        String language = call.getString("language", "nl-NL");
        main.post(() -> {
            if (RouteCueService.change(sounds, vibrate, language)) call.resolve();
            else call.reject("nothing runs", "none");
        });
    }

    /** Another way chosen while you run. The line is the same as the one before up to `sameM`, from the very same first point. */
    @PluginMethod
    public void goOn(PluginCall call) {
        RouteCueService.Guide other = new RouteCueService.Guide();
        try {
            if (!call.getData().has("leadSec")) throw new IllegalArgumentException("leadSec");
            route(call, other);
        } catch (JSONException | IllegalArgumentException e) {
            call.reject("unreadable route", "route");
            return;
        }
        double sameM = call.getDouble("sameM", 0.0);
        String say = call.getString("say");
        int sayM = call.getInt("sayM", 0);
        main.post(() -> {
            if (RouteCueService.goOn(other, sameM, say, sayM)) call.resolve();
            else call.reject("another run, or none", RouteCueService.isRunning() ? "other" : "none");
        });
    }

    /** The way you went in a run without a route, from place number `from` on. */
    @PluginMethod
    public void track(PluginCall call) {
        int from = call.getInt("from", 0);
        main.post(() -> {
            JSArray points = new JSArray();
            for (double[] place : RouteCueService.track(from)) {
                JSArray point = new JSArray();
                point.put((Object) place[0]);
                point.put((Object) place[1]);
                points.put(point);
            }
            JSObject out = new JSObject();
            out.put("points", points);
            call.resolve(out);
        });
    }

    /** You are ready with this step of the training before its time, or it has none. */
    @PluginMethod
    public void nextStep(PluginCall call) {
        int from = call.getInt("from", -1);
        main.post(() -> {
            if (RouteCueService.nextStep(from)) call.resolve();
            else call.reject("another step, or no run", "step");
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        main.post(() -> {
            RouteCueService.stop(getContext());
            call.resolve();
        });
    }

    /** Opens the page of the phone where power saving goes off. */
    @PluginMethod
    public void openSaver(PluginCall call) {
        try {
            // A task of its own: when that page crashes, Android closes the screen that opened it along with it.
            getActivity().startActivity(new Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("no such page", "settings");
        }
    }

    /** Shows the screen of the run above the lock screen, for as long as the run goes on. */
    @PluginMethod
    public void overLock(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        main.post(() -> {
            overLock(on && RouteCueService.isRunning());
            call.resolve();
        });
    }

    private void overLock(boolean on) {
        if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).overLock(MainActivity.RUN, on);
    }

    /** Asks for the code of the phone when it is locked; `unlocked` is false when you do not give it. */
    @PluginMethod
    public void unlock(PluginCall call) {
        main.post(() -> PhoneLock.unlock(getActivity(), call, () -> { }));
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
        int metres = call.getInt("metres", 0);
        main.post(() -> {
            if (preview != null) preview.release();
            CuePlayer player = new CuePlayer(getContext(), main, sounds, vibrate, language);
            preview = player;
            CuePlayer.Sound sound = sounds.get(key);
            boolean speaks = sound != null && sound.say != null;
            hear(player, key, metres, speaks ? SystemClock.elapsedRealtime() + VOICE_WAIT_MS : 0, call);
        });
    }

    // The voice needs a moment to wake up, and a phone without one for this language plays the tone.
    private void hear(CuePlayer player, String key, int metres, long untilMs, PluginCall call) {
        if (player == preview && !player.voiceKnown() && SystemClock.elapsedRealtime() < untilMs) {
            main.postDelayed(() -> hear(player, key, metres, untilMs, call), 100);
            return;
        }
        player.play(key, metres);
        player.releaseAfter(8000);
        JSObject out = new JSObject();
        if (untilMs > 0 && player == preview) out.put("voice", player.voiceReady());
        call.resolve(out);
    }

    /** The logs of the test mode, newest first; `open` is the one that is still being written. */
    @PluginMethod
    public void logs(PluginCall call) {
        JSArray logs = new JSArray();
        for (File file : RunLog.kept(logFolder(), System.currentTimeMillis())) {
            JSObject one = new JSObject();
            long started = RunLog.startedMs(file.getName());
            one.put("name", file.getName());
            one.put("startedMs", started);
            one.put("seconds", Math.max(0, (file.lastModified() - started) / 1000));
            one.put("open", file.getName().equals(RouteCueService.openLog()));
            logs.put(one);
        }
        JSObject out = new JSObject();
        out.put("logs", logs);
        call.resolve(out);
    }

    /** Opens the share sheet of the phone. The app itself sends nothing. */
    @PluginMethod
    public void shareLog(PluginCall call) {
        File file = log(call);
        if (file == null) {
            call.reject("no log", "log");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(file.getName(), uri));
            getActivity().startActivity(Intent.createChooser(send, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
            call.resolve();
        } catch (RuntimeException e) {
            call.reject("not shared", "share");
        }
    }

    @PluginMethod
    public void deleteLog(PluginCall call) {
        File file = log(call);
        // Already gone is good too, but the log of a run that still goes on stays.
        if (file == null ? RouteCueService.openLog() == null : file.delete()) call.resolve();
        else call.reject("not deleted", "log");
    }

    private File logFolder() { return new File(getContext().getFilesDir(), RunLog.FOLDER); }

    private File log(PluginCall call) {
        String name = call.getString("name");
        return name != null && name.equals(RouteCueService.openLog()) ? null : RunLog.named(logFolder(), name);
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

    private static void route(PluginCall call, RouteCueService.Guide guide) throws JSONException {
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
        guide.lat = lat;
        guide.lon = lon;
        guide.cues = cues;
        guide.leadSec = call.getDouble("leadSec", 8.0);
        JSArray jumps = call.getArray("jumps", new JSArray());
        guide.jumps = new int[jumps.length()];
        for (int i = 0; i < guide.jumps.length; i++) guide.jumps[i] = jumps.getInt(i);
        guide.follower = new RouteFollower(lat, lon, cues, guide.leadSec, guide.jumps);
    }

    private static RouteCueService.Guide guide(PluginCall call) throws JSONException {
        JSObject texts = call.getObject("texts");
        if (texts == null) throw new IllegalArgumentException("texts");
        RouteCueService.Guide guide = new RouteCueService.Guide();
        if (Boolean.TRUE.equals(call.getBoolean("free", false))) {
            guide.free = new FreeRun();
            guide.leadSec = call.getDouble("leadSec", 8.0);
        } else route(call, guide);
        JSObject log = call.getObject("log");
        guide.log = log == null ? null : log.toString();
        guide.logging = texts.optString("testMode", "");
        JSArray steps = call.getArray("steps", new JSArray());
        if (steps.length() > MAX_STEPS) throw new IllegalArgumentException("steps");
        guide.steps = new double[steps.length()];
        for (int i = 0; i < guide.steps.length; i++) guide.steps[i] = Math.max(0, steps.getDouble(i));
        JSArray hills = call.getArray("hills", new JSArray());
        guide.hills = new boolean[Math.min(hills.length(), guide.steps.length)];
        for (int i = 0; i < guide.hills.length; i++) guide.hills[i] = hills.getBoolean(i);
        guide.sounds = sounds(call.getObject("sounds", new JSObject()));
        guide.vibrate = Boolean.TRUE.equals(call.getBoolean("vibrate", false));
        guide.language = call.getString("language", "nl-NL");
        guide.channel = texts.getString("channel", "ASCEND");
        guide.stop = texts.getString("stop", "Stop");
        guide.waiting = texts.getString("waiting", "");
        guide.distance = texts.getString("distance", "{m} m");
        guide.distanceKm = texts.optString("distanceKm", "{km} km");
        guide.left = texts.optString("left", "{km} km");
        guide.back = texts.optString("back", "{time}");
        guide.saver = texts.optString("saver", "");
        guide.ran = texts.optString("ran", "{km} km");
        guide.toStart = texts.optString("toStart", "{far}");
        guide.signs = new HashMap<>();
        JSObject signs = call.getObject("signs", new JSObject());
        for (Iterator<String> keys = signs.keys(); keys.hasNext(); ) {
            String key = keys.next();
            JSONObject sign = signs.getJSONObject(key);
            guide.signs.put(key, new TurnPicture.Sign(sign.getString("d"), sign.optBoolean("mirrored")));
        }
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
            out.put(key, new CuePlayer.Sound(wav, sound.has("say") ? sound.getString("say") : null, sound.has("sayAt") ? sound.getString("sayAt") : null, (float) sound.optDouble("pan", 0)));
        }
        return out;
    }

    private JSObject describe(RouteCueService.State state) {
        JSObject out = new JSObject();
        out.put("phase", state == null ? "none" : state.phase);
        if (state == null) return out;
        out.put("found", state.found);
        if (state.backwards) out.put("backwards", true);
        if (state.turned) out.put("turned", true);
        if (state.backwards && !Double.isNaN(state.homeM)) out.put("homeM", state.homeM);
        out.put("alongM", state.alongM);
        if (state.places > 0) out.put("places", state.places);
        if (state.sinceMs > 0) out.put("goneSec", Math.max(0, SystemClock.elapsedRealtime() - state.sinceMs) / 1000.0);
        out.put("locked", PhoneLock.of(getContext()).isDeviceLocked());
        if (state.speedMps > 0) out.put("speedMps", state.speedMps);
        if (state.backAtMs > 0) out.put("backAtMs", state.backAtMs);
        if (state.saver) out.put("saver", true);
        if (state.silent) out.put("silent", true);
        if (state.heardKey != null) {
            out.put("heardKey", state.heardKey);
            out.put("heardSec", (SystemClock.elapsedRealtime() - state.heardMs) / 1000.0);
        }
        if (state.log != null) out.put("log", state.log);
        if (state.step >= 0) {
            out.put("step", state.step);
            long now = SystemClock.elapsedRealtime();
            if (state.stepEndsMs > 0) out.put("stepLeftSec", Math.max(0, state.stepEndsMs - now) / 1000.0);
            out.put("stepSec", Math.max(0, now - state.stepSinceMs) / 1000.0);
            out.put("stepM", state.stepM);
        }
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
