package app.ascend.training;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.location.GnssStatus;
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
import androidx.core.content.ContextCompat;
import androidx.core.graphics.drawable.IconCompat;

import java.io.File;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Collections;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.Map;

// Follows your place during a guided run and plays the cues, also with the screen off or the app swiped away. The place
// stays in memory and is gone when it stops, and nothing is sent. Only in the test mode, which you turn on yourself, it is
// also written to a file on the phone (RunLog).
public class RouteCueService extends Service implements LocationListener {
    /** What the web app gives for one run. */
    static final class Guide {
        /** Null in a run without a route, until you go back to your start. */
        RouteFollower follower;
        FreeRun free;
        /** Points that end a straight piece nobody runs. */
        int[] jumps = {};
        Map<String, CuePlayer.Sound> sounds;
        Map<String, String> labels;
        boolean vibrate;
        String language;
        String channel;
        String stop;
        String waiting;
        /** "{m}" becomes the metres to the turn. */
        String distance;
        /** The same from a kilometre on, with "{km}". */
        String distanceKm;
        /** "{km}" still to go, and "{time}" back at the start. */
        String left;
        String back;
        /** Instead of those two while the phone saves power. */
        String saver;
        /** Without a route: "{km}" you ran, and "{far}" to your start. */
        String ran;
        String toStart;
        /** The arrow per cue; without one the notification shows the app itself. */
        Map<String, TurnPicture.Sign> signs;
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
        /** Seconds per step of the training, 0 for one that ends with a tap; empty without steps. */
        double[] steps = {};

        boolean isDone() { return follower != null && follower.isDone(); }
        double alongM() { return follower == null ? free.ranM() : follower.alongM(); }
        boolean isForgotten(long ms) { return follower == null ? free.stillMs(ms) > MAX_STILL_MS : follower.awayMs(ms) > MAX_AWAY_MS || follower.stillMs(ms) > MAX_STILL_MS; }
        /** Which of them are up or down a hill; may be shorter than the steps. */
        boolean[] hills = {};
    }

    interface Started { void onStarted(boolean good); }

    /** What the screen shows; every field is from the last place. */
    static final class State {
        String phase = "waiting";
        /** Your place on the route is known: false before the start, and when the place was lost beside the route. */
        boolean found;
        /** You run the route the wrong way round; then `phase` is off too. */
        boolean backwards;
        boolean turned;
        /** How far back your start is then; NaN when you did not leave from it. */
        double homeM = Double.NaN;
        double alongM;
        String nextKey;
        double nextM;
        boolean hasPlace;
        double lat;
        double lon;
        double accuracyM;
        double bearing = Double.NaN;
        /** Metres per second right now, calmed; 0 when you stand still or it is not known. */
        double speedMps;
        /** When you are back at the start, on the clock of the phone; 0 as long as your pace is not known. */
        long backAtMs;
        /** The last sound, so that the screen can say what it was; null when there was none. */
        String heardKey;
        long heardMs;
        /** The phone saves power: with the screen off the gps may then stop. */
        boolean saver;
        /** You chose silence for this run. */
        boolean silent;
        /** The step of your training, -1 without steps; as many as there are when it is over. */
        int step = -1;
        /** On the clock of SystemClock.elapsedRealtime: when it ends, or 0, and when it began. */
        long stepEndsMs;
        long stepSinceMs;
        /** How far along the route you came in it. */
        double stepM;
        /** Without a route: how many places the way you went has. */
        int places;
        /** When the run began, on the clock of SystemClock.elapsedRealtime. */
        long sinceMs;
        /** Null without the test mode, otherwise "on" or "failed". */
        String log;
    }

    interface Listener { void onState(State state); }

    private static final String STOP = "app.ascend.training.STOP_ROUTE_CUES";
    private static final String CHANNEL = "route-cues";
    private static final int NOTIFICATION = 7350;
    private static final long TICK_MS = 1000;
    private static final long LOG_TICK_MS = 5000;
    // The gps is silent: ask again, and not too often, because it may just be searching.
    private static final long SILENT_MS = StayAwake.SILENT_MS;
    private static final long ASK_AGAIN_MS = 30_000;
    // Older than this the clock of the place is not to be trusted.
    private static final long MAX_AGE_MS = 30_000;
    private static final long END_SOUND_MS = 7000;
    // Forgotten: nobody runs this long, or stays off the route this long and still follows it.
    private static final long MAX_RUN_MS = 6 * 60 * 60_000L;
    private static final long MAX_AWAY_MS = 45 * 60_000L;
    private static final long MAX_STILL_MS = 30 * 60_000L;

    private static Guide pending;
    private static volatile State state;
    private static volatile Listener listener;
    private static volatile RouteCueService running;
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
    private String heardKey;
    private long heardMs;
    private long loggedTickMs;
    private boolean saver;
    private long gpsMs;
    /** When the gps was asked again; 0 while it answers. */
    private long askedMs;
    private StayAwake stay;
    /** Held only while a sleeping phone would stop the gps: the first keeps the screen dark in a pocket, the second the phone awake. */
    private PowerManager.WakeLock dark;
    private PowerManager.WakeLock awake;
    // For the log: gone satellites are a tunnel, no word at all is a gps that was switched off.
    private int satellites;
    private int satellitesUsed;
    private long satellitesMs;
    private final GnssStatus.Callback sky = new GnssStatus.Callback() {
        @Override public void onSatelliteStatusChanged(GnssStatus status) { sky(status); }
    };
    private final SparePlaces spares = new SparePlaces();
    private final LocationListener spare = new LocationListener() {
        @Override public void onLocationChanged(Location place) { spare(place); }
        @Override public void onProviderEnabled(String provider) { }
        @Override public void onProviderDisabled(String provider) { }
        @Override public void onStatusChanged(String provider, int status, Bundle extras) { }
    };
    private final BroadcastReceiver phoneChanged = new BroadcastReceiver() {
        @Override public void onReceive(Context context, Intent intent) { phoneChanged(intent.getAction()); }
    };
    private Arrival arrival;
    private StepClock steps;
    private boolean onHill;
    private int measured;
    private double stepFromM;
    private Pace pace;
    // Drawn once per turn, because the notification changes every few seconds.
    private String pictured;
    private IconCompat smallIcon;
    private Bitmap tile;
    private IconCompat dot;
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

    /** Other sounds, or none, while you run. False when nothing runs. */
    static boolean change(Map<String, CuePlayer.Sound> sounds, boolean vibrate, String language) {
        RouteCueService service = running;
        return service != null && service.swap(sounds, vibrate, language);
    }

    private synchronized boolean swap(Map<String, CuePlayer.Sound> sounds, boolean vibrate, String language) {
        if (guide == null || handler == null || closing) return false;
        CuePlayer old = player;
        player = new CuePlayer(this, handler, sounds, vibrate, language);
        logSounds();
        handler.post(old::release);
        return true;
    }

    /** `say` is a cue heard at once, with `sayM` as its metres, or null. Another way chosen while you run, the same up to `sameM`. False when nothing runs, or it is another run. */
    static boolean goOn(Guide other, double sameM, String say, int sayM) {
        RouteCueService service = running;
        return service != null && service.take(other, sameM, say, sayM);
    }

    private synchronized boolean take(Guide other, double sameM, String say, int sayM) {
        Guide now = guide;
        if (now == null || closing || now.isDone()) return false;
        if (now.follower == null) {
            if (!now.free.beginsAt(other.lat[0], other.lon[0])) return false;
            other.follower.goHomeFrom(now.free);
        } else {
            if (other.lat[0] != now.lat[0] || other.lon[0] != now.lon[0]) return false;
            other.follower.goOnFrom(now.follower, sameM);
        }
        now.follower = other.follower;
        now.lat = other.lat;
        now.lon = other.lon;
        now.cues = other.cues;
        now.leadSec = other.leadSec;
        if (log != null) log.route(SystemClock.elapsedRealtime() - startedMs, sameM, now.lat, now.lon, now.cues, now.leadSec, other.jumps);
        if (say != null) sound(say, sayM);
        after(now, null, null, SystemClock.elapsedRealtime());
        return true;
    }

    /** The way you went from place number `from` on; empty when you run a route. */
    static List<double[]> track(int from) {
        RouteCueService service = running;
        return service == null ? Collections.emptyList() : service.way(from);
    }

    private synchronized List<double[]> way(int from) { return guide == null || guide.free == null ? Collections.emptyList() : guide.free.from(from); }

    /** On to the step after `from`. False when nothing runs, or you are not in that step any more. */
    static boolean nextStep(int from) {
        RouteCueService service = running;
        return service != null && service.stepOn(from);
    }

    private synchronized boolean stepOn(int from) {
        long ms = SystemClock.elapsedRealtime();
        if (guide == null || closing || guide.isDone() || steps == null || !steps.next(from, ms)) return false;
        event("step " + steps.index() + " by hand");
        after(guide, null, null, ms);
        return true;
    }

    private void followHill(Guide now) {
        boolean hill = steps != null && steps.index() < now.hills.length && now.hills[steps.index()];
        if (hill != onHill) event(hill ? RunLog.HILL : RunLog.HILL_DONE);
        onHill = hill;
        // Each time: another way or a new route has a follower of its own.
        if (now.follower != null) now.follower.hill(hill);
    }

    // Never at the same moment as a turn, and never in the way of one that comes close.
    private void sayStep(Guide now, long ms) {
        if (steps == null) return;
        int before = steps.index();
        String key = steps.at(ms, heardMs, player.voiceComing() || (!betweenHills(now, ms) && turnSoon(now, ms)));
        if (steps.index() != before) event("step " + steps.index());
        if (key != null) player.play(key, 0);
    }

    // Up and down you turn round on that word, and most times you do not take the turn beside it.
    private boolean betweenHills(Guide now, long ms) {
        int about = steps.about(ms);
        return about > 0 && about < now.hills.length && now.hills[about] && now.hills[about - 1];
    }

    // From just before its sound until you took it.
    private boolean turnSoon(Guide now, long ms) {
        RouteFollower.Cue cue = now.follower != null && now.follower.isMatched() ? now.follower.nextCue() : null;
        double speed = pace.now(ms);
        return cue != null && speed > 0 && (cue.atM - now.follower.alongM()) / speed < now.leadSec + StepClock.AFTER_TURN_MS / 1000.0;
    }

    private void logSounds() {
        RunLog to = log;
        if (to != null) player.tell((key, how, said) -> to.heard(SystemClock.elapsedRealtime() - startedMs, key, how, said));
    }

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
        running = this;
        arrival = new Arrival();
        pace = new Pace();
        steps = next.steps.length == 0 ? null : new StepClock(next.steps, SystemClock.elapsedRealtime());
        onHill = false;
        measured = -1;
        pictured = null;
        state = new State();
        stopWhy = "system";
        NotificationManager manager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        NotificationChannel channel = new NotificationChannel(CHANNEL, guide.channel, NotificationManager.IMPORTANCE_LOW);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
        ServiceCompat.startForeground(this, NOTIFICATION, notification(guide.waiting, null, "waiting", null), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);

        thread = new HandlerThread("route-cues");
        thread.start();
        handler = new Handler(thread.getLooper());
        player = new CuePlayer(this, handler, guide.sounds, guide.vibrate, guide.language);
        startedMs = SystemClock.elapsedRealtime();
        startLog(next);
        heardKey = null;
        loggedTickMs = 0;
        gpsMs = 0;
        askedMs = 0;
        spares.forget();
        satellitesMs = 0;
        stay = new StayAwake();
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        saver = power.isPowerSaveMode();
        state.saver = saver;
        logPower();
        IntentFilter changes = new IntentFilter(PowerManager.ACTION_POWER_SAVE_MODE_CHANGED);
        changes.addAction(Intent.ACTION_SCREEN_ON);
        changes.addAction(Intent.ACTION_SCREEN_OFF);
        ContextCompat.registerReceiver(this, phoneChanged, changes, ContextCompat.RECEIVER_NOT_EXPORTED);
        wake = power.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ascend:route-cues");
        wake.acquire(MAX_RUN_MS);
        places = (LocationManager) getSystemService(LOCATION_SERVICE);
        places.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, thread.getLooper());
        if (next.log != null) places.registerGnssStatusCallback(sky, handler);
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
            if (next.follower == null) fresh.event(0, RunLog.FREE);
            else fresh.route(next.lat, next.lon, next.cues, next.leadSec);
            openLog = fresh.name;
            log = fresh;
            HeartLog.open(fresh, startedMs);
            logSounds();
        } catch (IOException | RuntimeException e) {
            // Without a log the run goes on; the screen says that nothing is kept.
            log = null;
            HeartLog.close();
        }
        state.log = logState(next);
    }

    private String logState(Guide now) { return now.log == null ? null : log != null && log.isGood() ? "on" : "failed"; }

    private int battery() {
        BatteryManager power = (BatteryManager) getSystemService(BATTERY_SERVICE);
        return power == null ? -1 : power.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
    }

    private synchronized void phoneChanged(String what) {
        if (guide == null) return;
        if (Intent.ACTION_SCREEN_ON.equals(what)) event("screen on");
        else if (Intent.ACTION_SCREEN_OFF.equals(what)) event("screen off");
        else {
            saver = ((PowerManager) getSystemService(POWER_SERVICE)).isPowerSaveMode();
            logPower();
        }
    }

    // What the phone does with the gps while it saves power: PowerManager.LOCATION_MODE_*, 0 is nothing.
    private void logPower() {
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        String gps = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? ", gps mode " + power.getLocationPowerSaveMode() : "";
        event("power saving " + (saver ? "on" : "off") + gps + ", unrestricted " + power.isIgnoringBatteryOptimizations(getPackageName()));
    }

    private void event(String what) {
        if (log != null) log.event(SystemClock.elapsedRealtime() - startedMs, what);
    }

    // Places and ticks come on the thread of the run, start and stop on the main thread: one at a time.
    @Override
    public synchronized void onLocationChanged(Location place) {
        gpsMs = SystemClock.elapsedRealtime();
        if (askedMs > 0) {
            askedMs = 0;
            if (places != null) places.removeUpdates(spare);
            event("gps back");
        }
        spares.gps(place.getLatitude(), place.getLongitude(), place.hasSpeed() ? place.getSpeed() : Double.NaN, place.getElapsedRealtimeNanos() / 1_000_000);
        take(place, null);
    }

    // The phone's own mix of sources, only while the gps is silent.
    private synchronized void spare(Location place) {
        if (askedMs == 0 || !spares.counts(place.getLatitude(), place.getLongitude(), place.hasAccuracy() ? place.getAccuracy() : Double.NaN,
            place.getElapsedRealtimeNanos() / 1_000_000, SystemClock.elapsedRealtime())) return;
        place.setSpeed((float) spares.speed());
        take(place, "spare");
    }

    private synchronized void sky(GnssStatus status) {
        satellites = status.getSatelliteCount();
        satellitesUsed = 0;
        for (int i = 0; i < satellites; i++) if (status.usedInFix(i)) satellitesUsed++;
        satellitesMs = SystemClock.elapsedRealtime();
    }

    private String sky(long ms) {
        return satellitesMs == 0 ? "" : ", satellites " + satellitesUsed + " of " + satellites + ", " + (ms - satellitesMs) / 1000 + " s ago";
    }

    /** With a sleeping phone the gps may stop, and then only waking it helps (StayAwake). */
    private void stayAwake(long ms) {
        PowerManager power = (PowerManager) getSystemService(POWER_SERVICE);
        if (awake == null && !power.isInteractive()) lightAgain();
        switch (stay.at(ms, power.isInteractive(), gpsMs > 0, ms - Math.max(gpsMs, startedMs), stopsGpsAsleep(power))) {
            case WAKE:
                event("phone woken for the gps");
                hold(power);
                break;
            case HOLD:
                event("waking helped, phone stays awake");
                break;
            case HELPED:
                event("gps back after waking, phone may sleep");
                letSleep();
                break;
            case LET_GO:
                event("phone may sleep");
                letSleep();
                break;
            default:
        }
    }

    /** Power saving that takes the gps away as long as the phone sleeps. */
    private boolean stopsGpsAsleep(PowerManager power) {
        if (!saver || Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false;
        int mode = power.getLocationPowerSaveMode();
        return mode == PowerManager.LOCATION_MODE_GPS_DISABLED_WHEN_SCREEN_OFF || mode == PowerManager.LOCATION_MODE_ALL_DISABLED_WHEN_SCREEN_OFF
            || mode == PowerManager.LOCATION_MODE_THROTTLE_REQUESTS_WHEN_SCREEN_OFF;
    }

    // A window flag cannot do this: the screen of the run may be gone, and the phone is locked in a pocket.
    @SuppressWarnings("deprecation")
    private void hold(PowerManager power) {
        try {
            // First, so that the screen does not light up in a pocket. Dark by its own sensor a phone still counts as awake.
            if (dark == null && power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)) {
                dark = power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "ascend:route-dark");
                dark.acquire(MAX_RUN_MS);
            }
            awake = power.newWakeLock(PowerManager.SCREEN_DIM_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "ascend:route-awake");
            awake.acquire(MAX_RUN_MS);
        } catch (RuntimeException e) {
            event("waking failed");
            letSleep();
        }
    }

    private void letSleep() {
        if (awake != null && awake.isHeld()) awake.release();
        awake = null;
    }

    /** Only once the phone sleeps: before that the screen would light up in your pocket. */
    private void lightAgain() {
        if (dark != null && dark.isHeld()) dark.release();
        dark = null;
    }

    /** Some phones let the gps sleep with the screen off. Asking again can wake it, and the phone may have another source. */
    private void askAgain(long ms) {
        if (gpsMs == 0 || places == null || ms - gpsMs < SILENT_MS || (askedMs > 0 && ms - askedMs < ASK_AGAIN_MS)) return;
        boolean first = askedMs == 0;
        askedMs = ms;
        event("gps asked again" + sky(ms));
        try {
            places.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 0, this, thread.getLooper());
            if (first && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && places.hasProvider(LocationManager.FUSED_PROVIDER))
                places.requestLocationUpdates(LocationManager.FUSED_PROVIDER, 1000, 0, spare, thread.getLooper());
        } catch (RuntimeException e) {
            // Then the run goes on as it was: you hear it when a turn can come close.
            event("asking again failed");
        }
    }

    private void take(Location place, String source) {
        Guide now = guide;
        if (now == null || closing || now.isDone()) return;
        long ms = SystemClock.elapsedRealtime();
        // With the screen off places can come late and several at once; each counts from the moment it was measured.
        long age = ms - place.getElapsedRealtimeNanos() / 1_000_000;
        if (age < 0 || age > MAX_AGE_MS) age = 0;
        double late = age / 1000.0 + player.startSec() + (source == null ? 0 : SparePlaces.BEHIND_SEC);
        if (now.follower != null) now.follower.late(late);
        followHill(now);
        if (now.follower == null) now.free.fix(place.getLatitude(), place.getLongitude(), place.hasAccuracy() ? place.getAccuracy() : Double.NaN, place.hasSpeed() ? place.getSpeed() : Double.NaN, ms - age);
        String sound = now.follower == null ? null : now.follower.fix(place.getLatitude(), place.getLongitude(),
            place.hasAccuracy() ? place.getAccuracy() : Double.NaN,
            place.hasSpeed() ? place.getSpeed() : Double.NaN,
            place.hasBearing() ? place.getBearing() : Double.NaN,
            ms - age);
        State made = after(now, sound, place, ms - age);
        if (log != null) log.place(ms - startedMs, source, age, late, place.getLatitude(), place.getLongitude(),
            place.hasAccuracy() ? place.getAccuracy() : Float.NaN,
            place.hasSpeed() ? place.getSpeed() : Float.NaN,
            place.hasBearing() ? place.getBearing() : Float.NaN,
            made.phase, now.alongM(), sound);
    }

    private synchronized void tick() {
        Guide now = guide;
        if (now == null || closing || now.isDone()) return;
        long ms = SystemClock.elapsedRealtime();
        if (ms - startedMs > MAX_RUN_MS || now.isForgotten(ms)) {
            // Silence means straight on, so it does not stop without a sound.
            closing = true;
            player.play(RouteFollower.STOP, 0);
            if (log != null) log.event(ms - startedMs, "stopped by itself");
            State stopped = new State();
            stopped.phase = "stopped";
            stopped.log = logState(now);
            stopped.alongM = now.alongM();
            state = stopped;
            Listener to = listener;
            if (to != null) to.onState(stopped);
            int id = runId;
            handler.postDelayed(() -> stopSelf(id), END_SOUND_MS);
            return;
        }
        stayAwake(ms);
        askAgain(ms);
        double late = player.startSec();
        if (now.follower != null) now.follower.late(late);
        followHill(now);
        if (now.follower == null) now.free.tick(ms);
        String sound = now.follower == null ? null : now.follower.tick(ms);
        if (sound == null) sayStep(now, ms);
        State made = after(now, sound, null, ms);
        // Every five seconds is enough to run it again, and every one that sounded.
        if (log != null && (sound != null || ms - loggedTickMs >= LOG_TICK_MS)) {
            loggedTickMs = ms;
            log.tick(ms - startedMs, late, made.phase, now.alongM(), sound);
        }
        handler.postDelayed(tick, TICK_MS);
    }

    private void sound(String key, int metres) {
        player.play(key, metres);
        heardKey = key;
        heardMs = SystemClock.elapsedRealtime();
    }

    // Gives the state it made: the static field can be null a moment later, when you tap stop on the main thread.
    private State after(Guide now, String sound, Location place, long ms) {
        RouteFollower follower = now.follower;
        if (sound != null) sound(sound, place == null ? 0 : SpokenMetres.of(follower.toTurnM(), place.hasSpeed() ? place.getSpeed() : 0, place.hasAccuracy() ? place.getAccuracy() : Double.NaN, player.voiceWaitSec()));
        State last = state;
        State next = new State();
        next.heardKey = heardKey;
        next.heardMs = heardMs;
        next.saver = saver;
        next.silent = player.silent();
        if (steps != null) {
            long nowMs = SystemClock.elapsedRealtime();
            long leftMs = steps.leftMs(nowMs);
            next.step = steps.index();
            if (measured != next.step) stepFromM = now.alongM();
            measured = next.step;
            next.stepM = Math.max(0, now.alongM() - stepFromM);
            next.stepEndsMs = leftMs < 0 ? 0 : nowMs + leftMs;
            next.stepSinceMs = nowMs - steps.goneMs(nowMs);
        }
        next.log = logState(now);
        next.phase = follower == null ? (!now.free.hasStart() ? "waiting" : now.free.isLost(ms) ? "lost" : "free") : follower.isDone() ? "done" : follower.isLost() ? "lost" : follower.isOff() ? "off" : follower.isMatched() ? "on" : "waiting";
        next.found = follower == null ? now.free.hasStart() : follower.isMatched() && !(follower.isLost() && follower.isOff());
        next.backwards = next.phase.equals("off") && follower.isBackwards();
        next.turned = next.backwards && follower.isTurned();
        if (follower != null) next.homeM = follower.homeM();
        next.places = follower == null ? now.free.count() : 0;
        next.sinceMs = startedMs;
        next.alongM = now.alongM();
        if (place != null) pace.at(ms, place.hasSpeed() ? place.getSpeed() : Double.NaN, place.hasAccuracy() ? place.getAccuracy() : Double.NaN);
        next.speedMps = pace.now(ms);
        arrival.at(ms, next.alongM, (follower == null || next.phase.equals("on")) && !onHill);
        long left = follower == null || follower.isDone() || !next.found ? -1 : arrival.leftMs(follower.totalM() - next.alongM);
        next.backAtMs = left < 0 ? 0 : System.currentTimeMillis() + left;
        if (follower != null) {
            RouteFollower.Cue cue = follower.nextCue();
            next.nextKey = cue == null ? RouteFollower.END : cue.key;
            next.nextM = Math.max(0, (cue == null ? follower.totalM() : cue.atM) - next.alongM);
        }
        // At the end the place is no longer needed, and this state stays for a screen that wakes later.
        if (now.isDone()) next.hasPlace = false;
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
        if (now.isDone()) handler.postDelayed(() -> stopSelf(id), END_SOUND_MS);
        return next;
    }

    private void show(Guide now, State state) {
        String key = state.phase.equals("on") ? state.nextKey : state.phase.equals("done") ? RouteFollower.END : state.backwards ? RouteFollower.WRONG_WAY : state.phase;
        String title;
        if (now.follower == null && state.phase.equals("free")) title = now.ran.replace("{km}", kilometres(now, state.alongM));
        else if (state.phase.equals("on")) title = label(now, key) + ", " + far(now, state.nextM);
        else title = state.phase.equals("waiting") ? now.waiting : label(now, key);
        String text = null;
        if (state.saver && !now.saver.isEmpty() && !state.phase.equals("done")) text = now.saver;
        else if (now.follower == null) {
            if (state.found && state.hasPlace) text = now.toStart.replace("{far}", away(now, now.free.homeM(state.lat, state.lon)));
        } else if (state.found && !state.phase.equals("done")) {
            text = now.left.replace("{km}", kilometres(now, now.follower.totalM() - state.alongM));
            if (state.backAtMs > 0) text += ", " + now.back.replace("{time}", new SimpleDateFormat("HH:mm", Locale.ROOT).format(new Date(state.backAtMs)));
        }
        String line = title + "\n" + text;
        if (line.equals(shown)) return;
        shown = line;
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NOTIFICATION, notification(title, text, key, state));
    }

    // A glance, not a counter: steps of 10 m close by and of 50 m further away.
    private static String metres(double m) {
        long step = m < 100 ? 10 : 50;
        return String.valueOf(Math.max(step, Math.round(m / step) * step));
    }

    private static String kilometres(Guide now, double m) { return String.format(Locale.forLanguageTag(now.language), "%.1f", Math.max(0, m) / 1000); }

    private static String away(Guide now, double m) { return m < 975 ? metres(m) + " m" : kilometres(now, m) + " km"; }

    private static String far(Guide now, double m) { return m < 975 ? now.distance.replace("{m}", metres(m)) : now.distanceKm.replace("{km}", kilometres(now, m)); }

    private static String label(Guide guide, String key) {
        String label = guide.labels.get(key);
        // A web part from before this word.
        if (label == null && key.equals(RouteFollower.WRONG_WAY)) label = guide.labels.get(RouteFollower.OFF);
        return label == null ? "" : label;
    }

    /** `state` is null before the first place. */
    private Notification notification(String title, String text, String key, State state) {
        PendingIntent open = PendingIntent.getActivity(this, 0,
            new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent stop = PendingIntent.getService(this, 1,
            new Intent(this, RouteCueService.class).setAction(STOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        picture(key);
        NotificationCompat.Builder made = new NotificationCompat.Builder(this, CHANNEL)
            .setContentTitle(title)
            .setContentText(text)
            .setSubText(log != null && log.isGood() ? guide.logging : null)
            .setLargeIcon(tile)
            .setColor(ContextCompat.getColor(this, R.color.ascend_action))
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            // Android 16 and newer: stays on top, also on the lock screen, with the arrow and the metres in the status bar.
            .setRequestPromotedOngoing(true)
            // On a locked phone Android 12 and newer asks for your code first.
            .addAction(new NotificationCompat.Action.Builder(0, guide.stop, stop).setAuthenticationRequired(true).build());
        if (smallIcon != null) made.setSmallIcon(smallIcon);
        else made.setSmallIcon(R.drawable.ic_stat_ascend);
        if (state != null && state.phase.equals("on")) made.setShortCriticalText(state.nextM < 975 ? metres(state.nextM) + " m" : kilometres(guide, state.nextM) + " km");
        if (state != null && state.found && guide.follower != null) made.setStyle(route(state));
        return made.build();
    }

    /** The loop as a line, with you on it and the next turn. */
    private NotificationCompat.Style route(State state) {
        int mint = ContextCompat.getColor(this, R.color.ascend_action);
        int totalM = (int) Math.max(1, Math.round(guide.follower.totalM()));
        int atM = (int) Math.max(0, Math.min(totalM, Math.round(state.alongM)));
        if (dot == null) dot = IconCompat.createWithBitmap(TurnPicture.dot(mint, ContextCompat.getColor(this, R.color.ascend_bg)));
        NotificationCompat.ProgressStyle line = new NotificationCompat.ProgressStyle()
            .addProgressSegment(new NotificationCompat.ProgressStyle.Segment(totalM).setColor(mint))
            .setProgress(atM)
            .setProgressTrackerIcon(dot);
        int turnM = (int) Math.round(state.alongM + state.nextM);
        if (state.phase.equals("on") && turnM > atM && turnM < totalM) line.addProgressPoint(new NotificationCompat.ProgressStyle.Point(turnM).setColor(ContextCompat.getColor(this, R.color.ascend_status)));
        return line;
    }

    private void picture(String key) {
        if (key.equals(pictured)) return;
        pictured = key;
        smallIcon = null;
        tile = null;
        TurnPicture.Sign sign = guide.signs.get(key);
        if (sign == null) return;
        try {
            boolean alert = key.equals("off") || key.equals(RouteFollower.WRONG_WAY) || key.equals("lost");
            smallIcon = IconCompat.createWithBitmap(TurnPicture.small(sign));
            tile = TurnPicture.tile(sign, ContextCompat.getColor(this, alert ? R.color.ascend_warning : R.color.ascend_action), ContextCompat.getColor(this, R.color.ascend_bg));
        } catch (RuntimeException e) {
            // Without the arrow the words are still there.
        }
    }

    // Before Android 11 these have no body of their own, and a call without one stops the app.
    @Override public synchronized void onProviderEnabled(String provider) { event("gps on"); }
    @Override public synchronized void onProviderDisabled(String provider) { event("gps off"); }
    @Override public void onStatusChanged(String provider, int status, Bundle extras) { }


    @Override
    public void onDestroy() {
        if (running == this) running = null;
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
        HeartLog.close();
        if (log != null) {
            State last = state;
            boolean itself = last != null && (last.phase.equals("done") || last.phase.equals("stopped"));
            log.close(SystemClock.elapsedRealtime() - startedMs, itself ? last.phase : stopWhy, battery());
            log = null;
            openLog = null;
        }
        guide = null;
        shown = "";
        if (places != null) {
            places.removeUpdates(this);
            places.removeUpdates(spare);
            places.unregisterGnssStatusCallback(sky);
            unregisterReceiver(phoneChanged);
        }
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
        letSleep();
        lightAgain();
        if (wake != null && wake.isHeld()) wake.release();
        wake = null;
    }
}
