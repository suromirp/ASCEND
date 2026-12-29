package app.ascend.training;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Base64;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONObject;

// Forge on a locked phone (src/integrations/forgeLock.ts). While you train the app may stand above the lock screen; the
// page then lays its own screen over everything else, so it has to hear in time that the phone locks. The notification
// is only to look at: a tap on a button would have to wake the page, and that is not certain on a sleeping phone.
@CapacitorPlugin(name = "ForgeLock")
public class ForgeLockPlugin extends Plugin {
    private static final String CHANNEL = "ascend-forge-live";
    private static final int NOTIFICATION = 7360;
    // A training that was left behind takes its notification away by itself.
    private static final long GONE_MS = 3 * 60 * 60 * 1000L;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable restOver = this::post;
    private final Runnable lookAgain = () -> { if (interactive() && !locked()) { standAgain(); tell(false); } };
    private boolean above;
    // Back on the lock screen: the phone's own lock screen stands there until the next time you unlock.
    private boolean gaveWay;
    private final Runnable behindLock = () -> { if (gaveWay) stand(false); };
    private JSObject notice;
    private long goneAt;
    private boolean resting;

    private final BroadcastReceiver phone = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            // Many phones only lock a few seconds after the screen goes dark. Covering at once keeps the rest of Forge
            // out of sight; when it did not lock after all, the screen going on says so.
            // Just after the code Android can still call the phone locked, so then its word counts, not the question.
            String what = intent.getAction();
            if (Intent.ACTION_USER_PRESENT.equals(what)) standAgain();
            tell(Intent.ACTION_SCREEN_OFF.equals(what) || (!(Intent.ACTION_USER_PRESENT.equals(what) && interactive()) && locked()));
            // The timer below stands still while the phone sleeps. Only then: a notification you swiped away stays away.
            if (Intent.ACTION_SCREEN_ON.equals(intent.getAction()) && resting && restLeft() <= 0) post();
        }
    };

    @Override
    public void load() {
        // Left over from an app that Android ended.
        manager().cancel(NOTIFICATION);
        IntentFilter filter = new IntentFilter(Intent.ACTION_SCREEN_OFF);
        filter.addAction(Intent.ACTION_SCREEN_ON);
        filter.addAction(Intent.ACTION_USER_PRESENT);
        ContextCompat.registerReceiver(getContext(), phone, filter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnResume() {
        if (!locked()) standAgain();
        tell(locked());
    }

    @Override
    protected void handleOnDestroy() {
        getContext().unregisterReceiver(phone);
        main.removeCallbacks(lookAgain);
        main.removeCallbacks(behindLock);
        clear();
    }

    private void tell(boolean locked) {
        if (above) notifyListeners("locked", state(locked));
        main.removeCallbacks(lookAgain);
        if (!locked) return;
        // Coming back after the code, Android can call the phone locked for a moment longer.
        main.postDelayed(lookAgain, 500);
        main.postDelayed(lookAgain, 2000);
    }

    private boolean interactive() { return getContext().getSystemService(PowerManager.class).isInteractive(); }

    private boolean locked() { return PhoneLock.of(getContext()).isKeyguardLocked(); }

    private static JSObject state(boolean locked) {
        JSObject out = new JSObject();
        out.put("locked", locked);
        return out;
    }

    /** Forge may stand above the lock screen from now on, or no longer. */
    @PluginMethod
    public void overLock(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        main.post(() -> {
            // Also when it already was on: a fresh page starts behind the lock (MainActivity).
            if (on || above) stand(on);
            above = on;
            gaveWay = false;
            call.resolve(state(locked()));
        });
    }

    private void stand(boolean on) { if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).overLock(MainActivity.FORGE, on); }

    private void standAgain() {
        if (gaveWay && above) stand(true);
        gaveWay = false;
    }

    /** Shows the lock screen of the phone itself. */
    @PluginMethod
    public void aside(PluginCall call) {
        main.post(() -> {
            if (above && locked()) {
                gaveWay = true;
                // First out of sight and only then behind the lock: the other way round Android leaves it standing.
                getActivity().moveTaskToBack(true);
                main.postDelayed(behindLock, 400);
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void unlock(PluginCall call) { main.post(() -> PhoneLock.unlock(getActivity(), call, () -> tell(false))); }

    @PluginMethod
    public void show(PluginCall call) {
        main.post(() -> {
            notice = call.getData();
            goneAt = System.currentTimeMillis() + GONE_MS;
            post();
            call.resolve();
        });
    }

    @PluginMethod
    public void hide(PluginCall call) {
        main.post(() -> {
            clear();
            call.resolve();
        });
    }

    /** A fresh page starts without a training on the screen. */
    void pageStarted() {
        above = false;
        gaveWay = false;
        clear();
    }

    private long restLeft() {
        JSONObject rest = notice == null ? null : notice.optJSONObject("rest");
        return rest == null ? 0 : rest.optLong("endsAt") - System.currentTimeMillis();
    }

    private void clear() {
        notice = null;
        resting = false;
        main.removeCallbacks(restOver);
        manager().cancel(NOTIFICATION);
    }

    private void post() {
        main.removeCallbacks(restOver);
        if (notice == null) return;
        if (System.currentTimeMillis() >= goneAt) {
            clear();
            return;
        }
        long left = restLeft();
        resting = left > 0;
        if (left > 0) main.postDelayed(restOver, left);
        try {
            manager().createNotificationChannel(channel());
            manager().notify(NOTIFICATION, notification(notice.optJSONObject("rest"), resting));
        } catch (RuntimeException e) {
            // Without the notification the training goes on.
        }
    }

    private NotificationChannel channel() {
        // Not a quiet channel: many lock screens hide those. Without sound and vibration it is just as calm.
        NotificationChannel channel = new NotificationChannel(CHANNEL, notice.optString("channel", "Forge"), NotificationManager.IMPORTANCE_DEFAULT);
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        channel.setShowBadge(false);
        return channel;
    }

    /** Your set. With a rest the phone itself counts down, and on past the end until your next set. */
    private Notification notification(JSONObject rest, boolean resting) {
        PendingIntent open = PendingIntent.getActivity(getContext(), 2,
            new Intent(getContext(), MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String title = notice.optString("title");
        NotificationCompat.Builder made = new NotificationCompat.Builder(getContext(), CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_ascend)
            .setContentTitle(rest == null ? title : rest.optString(resting ? "title" : "over") + " · " + title)
            .setContentText(notice.optString("text"))
            .setLargeIcon(picture())
            .setColor(ContextCompat.getColor(getContext(), rest == null ? R.color.ascend_action : R.color.ascend_status))
            .setContentIntent(open)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setTimeoutAfter(Math.max(1, goneAt - System.currentTimeMillis()))
            // Android 16 and newer: stays on top, also on the lock screen, with the clock or the set in the status bar.
            .setRequestPromotedOngoing(true);
        if (rest != null) made.setShowWhen(true).setWhen(rest.optLong("endsAt")).setUsesChronometer(true).setChronometerCountDown(resting);
        else made.setShowWhen(false).setShortCriticalText(notice.optString("chip", null));
        NotificationCompat.Style line = line();
        if (line != null) made.setStyle(line);
        return made.build();
    }

    /** A piece per exercise, as long as it has sets, filled as far as you are in the training. */
    private NotificationCompat.Style line() {
        JSONArray parts = notice.optJSONArray("parts");
        if (parts == null || parts.length() == 0) return null;
        int mint = ContextCompat.getColor(getContext(), R.color.ascend_action);
        NotificationCompat.ProgressStyle line = new NotificationCompat.ProgressStyle();
        int done = 0;
        for (int i = 0; i < parts.length(); i++) {
            JSONObject part = parts.optJSONObject(i);
            if (part == null) continue;
            done += part.optInt("done");
            line.addProgressSegment(new NotificationCompat.ProgressStyle.Segment(Math.max(1, part.optInt("total", 1))).setColor(mint));
        }
        return line.setProgress(done);
    }

    private Bitmap picture() {
        String png = notice.optString("picture", "");
        if (png.isEmpty()) return null;
        try {
            byte[] bytes = Base64.decode(png, Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private NotificationManager manager() { return (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE); }
}
