package app.ascend.training;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

import java.io.File;
import java.io.IOException;
import java.util.List;
import java.util.Map;

// Follows your place during a guided run and plays the cues, also with the screen off or the app swiped away. The place
// stays in memory and is gone when it stops, and nothing is sent. Only in the test mode, which you turn on yourself, it is
// also written to a file on the phone (RunLog).
public class RouteCueService extends Service implements LocationListener {
    /** What the web app gives for one run. */
    static final class Guide {
        RouteFollower follower;
        Map<String, CuePlayer.Sound> sounds;
        Map<String, String> labels;
        boolean vibrate;
        String language;
        String channel;
        String stop;
        String waiting;
        /** "{m}" becomes the metres to the turn. */
        String distance;
        /** Called once on the main thread: whether the run really started. */
        Started started;
        /** The test mode: what stands on top of the log, as JSON. Null keeps nothing. */
        String log;
        /** Under the notification while the log is written. */
        String logging;
        double[] lat;
        double[] lon;
        List<RouteFollower.Cue> cues;
        double leadSec;
    }

    interface Started { void onStarted(boolean good); }

    /** What the screen shows; every field is from the last place. */
    static final class State {
        String phase = "waiting";
        /** Your place on the route is known: false before the start, and when the place was lost beside the route. */
        boolean found;
        double alongM;
        String nextKey;
        double nextM;
        boolean hasPlace;
        double lat;
        double lon;
        double accuracyM;
        double bearing = Double.NaN;
        /** Null without the test mode, otherwise "on" or "failed". */
        String log;
    }

    interface Listener { void onState(State state); }

    private static final String STOP = "app.ascend.training.STOP_ROUTE_CUES";
    private static final String CHANNEL = "route-cues";
    private static final int NOTIFICATION = 7350;
    private static final long TICK_MS = 5000;
    private static final long END_SOUND_MS = 7000;
    // Forgotten: nobody runs this long, or stays off the route this long and still follows it.
    private static final long MAX_RUN_MS = 6 * 60 * 60_000L;
    private static final long MAX_AWAY_MS = 45 * 60_000L;
    private static final long MAX_STILL_MS = 30 * 60_000L;

    private static Guide pending;
    private static volatile State state;
    private static volatile Listener listener;
    /** The log that is being written now, or null. */
    private static volatile String openLog;
    private static volatile String stopWhy = "system";

    private HandlerThread thread;
    private Handler handler;
    private LocationManager places;
    private PowerManager.WakeLock wake;
    private Guide guide;
    private CuePlayer player;
    private RunLog log;
    private long startedMs;
    private String shown = "";
    private final Runnable tick = this::tick;
    private int runId;
    private boolean closing;

    static void start(Context context, Guide guide) {
        if (pending != null) pending.started.onStarted(false);
        pending = guide;
        try {
            // The app is on the screen, so a plain start may; startForegroundService stops the app when begin() is refused.
            context.startService(new Intent(context, RouteCueService.class));
        } catch (RuntimeException e) {
            pending = null;
            throw e;
        }
    }

    static void stop(Context context) {
        state = null;
        stopWhy = "app";
        context.stopService(new Intent(context, RouteCueService.class));
    }

    /** Null when nothing runs. A run that ended by itself stays "done" or "stopped" until the next start or stop, for a screen that wakes later. */
    static State current() { return state; }

    static boolean isRunning() {
        State now = state;
        return now != null && !now.phase.equals("done") && !now.phase.equals("stopped");
    }

    /** Its name, so that nobody shares or deletes it halfway. */
    static String openLog() { return openLog; }

    static void listen(Listener next) { listener = next; }

    /** Only your own: a new screen may be there before the old one is gone. */
    static void unlisten(Listener old) {
        if (listener == old) listener = null;
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && STOP.equals(intent.getAction())) {
            stopWhy = "notification";
            stopSelf();
            return START_NOT_STICKY;
        }
        Guide next = pending;
        pending = null;
        if (next == null) {
            if (guide == null) stopSelf();
            else runId = startId;
            return START_NOT_STICKY;
        }
        end();
        runId = startId;
        closing = false;
        try {
            begin(next);
            next.started.onStarted(true);
        } catch (RuntimeException e) {
            // The permission was withdrawn between the tap and here, or this phone has no gps.
            next.started.onStarted(false);
            stopSelf(startId);
        }
        return START_NOT_STICKY;
    }

    @SuppressLint("MissingPermission") // RouteCuesPlugin starts this only with the permission; a refusal lands in onStartCommand.
    private synchronized void begin(Guide next) {
        guide = next;
        state = new State();
        stopWhy = "system";
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        NotificationChannel channel = new NotificationChannel(CHANNEL, guide.channel, NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
        ServiceCompat.startForeground(this, NOTIFICATION, notification(guide.waiting), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);

        thread = new HandlerThread("route-cues");
        thread.start();
        handler = new Handler(thread.getLooper());
        player = new CuePlayer(this, handler, guide.sounds, guide.vibrate, guide.language);
        startedMs = SystemClock.elapsedRealtime();
        startLog(next);
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        wake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ascend:route-cues");
        wake.acquire(MAX_RUN_MS);
        places = (LocationManager) getSystemService(LOCATION_SERVICE);
        places.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, thread.getLooper());
        handler.postDelayed(tick, TICK_MS);
    }

    private void startLog(Guide next) {
        if (next.log == null) return;
        try {
            long now = System.currentTimeMillis();
            File folder = new File(getFilesDir(), RunLog.FOLDER);
            RunLog.kept(folder, now);
            RunLog fresh = RunLog.open(folder, now);
            fresh.head(now, Build.MANUFACTURER + " " + Build.MODEL + ", Android " + Build.VERSION.RELEASE, battery(), next.log);
            fresh.route(next.lat, next.lon, next.cues, next.leadSec);
            openLog = fresh.name;
            log = fresh;
            player.tell((key, how, said) -> fresh.heard(SystemClock.elapsedRealtime() - startedMs, key, how, said));
        } catch (IOException | RuntimeException e) {
            // Without a log the run goes on; the screen says that nothing is kept.
            log = null;
        }
        state.log = logState(next);
    }

    private String logState(Guide now) { return now.log == null ? null : log != null && log.isGood() ? "on" : "failed"; }

    private int battery() {
        BatteryManager power = (BatteryManager) getSystemService(BATTERY_SERVICE);
        return power == null ? -1 : power.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
    }

    // Places and ticks come on the thread of the run, start and stop on the main thread: one at a time.
    @Override
    public synchronized void onLocationChanged(Location place) {
        Guide now = guide;
        if (now == null || closing || now.follower.isDone()) return;
        long ms = SystemClock.elapsedRealtime();
        String sound = now.follower.fix(place.getLatitude(), place.getLongitude(),
            place.hasAccuracy() ? place.getAccuracy() : Double.NaN,
            place.hasSpeed() ? place.getSpeed() : Double.NaN,
            place.hasBearing() ? place.getBearing() : Double.NaN,
            ms);
        State made = after(now, sound, place);
        if (log != null) log.place(ms - startedMs, place.getLatitude(), place.getLongitude(),
            place.hasAccuracy() ? place.getAccuracy() : Float.NaN,
            place.hasSpeed() ? place.getSpeed() : Float.NaN,
            place.hasBearing() ? place.getBearing() : Float.NaN,
            made.phase, now.follower.alongM(), sound);
    }

    private synchronized void tick() {
        Guide now = guide;
        if (now == null || closing || now.follower.isDone()) return;
        long ms = SystemClock.elapsedRealtime();
        if (ms - startedMs > MAX_RUN_MS || now.follower.awayMs(ms) > MAX_AWAY_MS || now.follower.stillMs(ms) > MAX_STILL_MS) {
            // Silence means straight on, so it does not stop without a sound.
            closing = true;
            player.play(RouteFollower.STOP, 0);
            if (log != null) log.event(ms - startedMs, "stopped by itself");
            State stopped = new State();
            stopped.phase = "stopped";
            stopped.log = logState(now);
            stopped.alongM = now.follower.alongM();
            state = stopped;
            Listener to = listener;
            if (to != null) to.onState(stopped);
            int id = runId;
            handler.postDelayed(() -> stopSelf(id), END_SOUND_MS);
            return;
        }
        String sound = now.follower.tick(ms);
        State made = after(now, sound, null);
        if (log != null) log.tick(ms - startedMs, made.phase, now.follower.alongM(), sound);
        handler.postDelayed(tick, TICK_MS);
    }

    // Gives the state it made: the static field can be null a moment later, when you tap stop on the main thread.
    private State after(Guide now, String sound, Location place) {
        RouteFollower follower = now.follower;
        if (sound != null) player.play(sound, place == null ? 0 : SpokenMetres.of(follower.toTurnM(), place.hasSpeed() ? place.getSpeed() : 0, place.hasAccuracy() ? place.getAccuracy() : Double.NaN, player.voiceWaitSec()));
        State last = state;
        State next = new State();
        next.log = logState(now);
        next.phase = follower.isDone() ? "done" : follower.isLost() ? "lost" : follower.isOff() ? "off" : follower.isMatched() ? "on" : "waiting";
        next.found = follower.isMatched() && !(follower.isLost() && follower.isOff());
        next.alongM = follower.alongM();
        RouteFollower.Cue cue = follower.nextCue();
        next.nextKey = cue == null ? RouteFollower.END : cue.key;
        next.nextM = Math.max(0, (cue == null ? follower.totalM() : cue.atM) - next.alongM);
        // At the end the place is no longer needed, and this state stays for a screen that wakes later.
        if (follower.isDone()) next.hasPlace = false;
        else if (place != null) {
            next.hasPlace = true;
            next.lat = place.getLatitude();
            next.lon = place.getLongitude();
            next.accuracyM = place.hasAccuracy() ? place.getAccuracy() : 0;
            if (place.hasBearing()) next.bearing = place.getBearing();
        } else if (last != null) {
            next.hasPlace = last.hasPlace;
            next.lat = last.lat;
            next.lon = last.lon;
            next.accuracyM = last.accuracyM;
            next.bearing = last.bearing;
        }
        state = next;
        Listener to = listener;
        if (to != null) to.onState(next);
        show(now, next);
        // The last sound may finish first.
        // With the number of this run, so it cannot stop a next one.
        int id = runId;
        if (follower.isDone()) handler.postDelayed(() -> stopSelf(id), END_SOUND_MS);
        return next;
    }

    private void show(Guide now, State state) {
        String text;
        if (state.phase.equals("on")) {
            // Steps of 50 m: the notification is a glance, not a counter.
            long metres = Math.max(50, Math.round(state.nextM / 50) * 50);
            text = label(now, state.nextKey) + ", " + now.distance.replace("{m}", String.valueOf(metres));
        } else if (state.phase.equals("waiting")) text = now.waiting;
        else text = label(now, state.phase.equals("done") ? RouteFollower.END : state.phase);
        if (text.equals(shown)) return;
        shown = text;
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NOTIFICATION, notification(text));
    }

    private static String label(Guide guide, String key) {
        String label = guide.labels.get(key);
        return label == null ? "" : label;
    }

    private Notification notification(String text) {
        PendingIntent open = PendingIntent.getActivity(this, 0,
            new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent stop = PendingIntent.getService(this, 1,
            new Intent(this, RouteCueService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_ascend)
            .setContentTitle(text)
            .setSubText(log != null && log.isGood() ? guide.logging : null)
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .addAction(0, guide.stop, stop)
            .build();
    }

    // Before Android 11 these have no body of their own, and a call without one stops the app.
    @Override public synchronized void onProviderEnabled(String provider) { gps("gps on"); }
    @Override public synchronized void onProviderDisabled(String provider) { gps("gps off"); }
    @Override public void onStatusChanged(String provider, int status, Bundle extras) { }

    private void gps(String what) {
        if (log != null) log.event(SystemClock.elapsedRealtime() - startedMs, what);
    }

    @Override
    public void onDestroy() {
        end();
        State last = state;
        boolean done = last != null && (last.phase.equals("done") || last.phase.equals("stopped"));
        if (!done) state = null;
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        Listener to = listener;
        if (to != null && !done) to.onState(null);
        super.onDestroy();
    }

    private synchronized void end() {
        if (log != null) {
            State last = state;
            boolean itself = last != null && (last.phase.equals("done") || last.phase.equals("stopped"));
            log.close(SystemClock.elapsedRealtime() - startedMs, itself ? last.phase : stopWhy, battery());
            log = null;
            openLog = null;
        }
        guide = null;
        shown = "";
        if (places != null) places.removeUpdates(this);
        places = null;
        if (handler != null) {
            CuePlayer old = player;
            HandlerThread worker = thread;
            handler.removeCallbacksAndMessages(null);
            handler.post(() -> {
                if (old != null) old.release();
                worker.quitSafely();
            });
        }
        handler = null;
        thread = null;
        player = null;
        if (wake != null && wake.isHeld()) wake.release();
        wake = null;
    }
}
