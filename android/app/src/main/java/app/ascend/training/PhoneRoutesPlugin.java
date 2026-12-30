package app.ascend.training;

import android.content.Context;
import android.net.ConnectivityManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Routes worked out on the phone itself (src/integrations/phoneRoutes.ts): fetches the routing data after a tap, keeps it
 * out of the back-up of Android, and answers questions beside the screen. The place you ask about stays on the phone.
 */
@CapacitorPlugin(name = "PhoneRoutes")
public class PhoneRoutesPlugin extends Plugin {
    private static final int WAIT_MS = 20_000;
    private static final int MOST_INDEX_BYTES = 100_000;
    // Room that stays free on the phone.
    private static final long SPARE_BYTES = 200_000_000;
    private static final long FULL_BYTES = 5_000_000;
    private static final long TELL_EVERY_BYTES = 1_000_000;
    private static final String[] PROFILE_FILES = { "hiking-mountain.brf", "lookups.dat" };

    // One question at a time; the data is swapped and wiped in the same row.
    private final ExecutorService planner = Executors.newSingleThreadExecutor();
    private final ExecutorService fetcher = Executors.newSingleThreadExecutor();
    private RouteData data;
    private File profiles;
    private volatile boolean fetching;
    private volatile boolean stopped;
    private volatile HttpURLConnection busyWith;
    private int tagVersion;

    @Override
    public void load() {
        File root = getContext().getNoBackupFilesDir();
        data = new RouteData(new File(root, "routes"));
        profiles = new File(root, "route-profiles");
        planner.execute(() -> data.repair());
    }

    @Override
    protected void handleOnDestroy() {
        stopped = true;
        planner.shutdown();
        fetcher.shutdown();
    }

    @PluginMethod
    public void check(PluginCall call) {
        planner.execute(() -> {
            JSObject out = new JSObject();
            String ready = data.readyIndex();
            String coming = data.comingIndex();
            if (fits(ready)) put(out, "ready", ready);
            if (fits(coming)) put(out, "coming", coming);
            out.put("have", fits(coming) ? data.comingBytes() : 0);
            out.put("fetching", fetching);
            out.put("metered", metered());
            call.resolve(out);
        });
    }

    /** What there is to fetch now. */
    @PluginMethod
    public void look(PluginCall call) {
        String base = base(call);
        if (base == null) return;
        new Thread(() -> {
            try {
                String index = readIndex(base, false);
                if (!fits(index)) throw new IOException("for a newer app");
                JSObject out = new JSObject();
                out.put("index", index);
                call.resolve(out);
            } catch (Exception failed) {
                call.reject("failed");
            }
        }).start();
    }

    @PluginMethod
    public void fetch(PluginCall call) {
        String base = base(call);
        if (base == null) return;
        boolean alsoMetered = Boolean.TRUE.equals(call.getBoolean("metered", false));
        synchronized (this) {
            if (fetching) {
                answer(call, "busy");
                return;
            }
            fetching = true;
            stopped = false;
        }
        fetcher.execute(() -> {
            String outcome = "failed";
            try {
                outcome = bringIn(base, alsoMetered);
            } catch (Throwable failed) {
                if (stopped) outcome = "stopped";
                else if (getContext().getNoBackupFilesDir().getUsableSpace() < FULL_BYTES) outcome = "room";
            } finally {
                busyWith = null;
                fetching = false;
                answer(call, outcome);
            }
        });
    }

    private String bringIn(String base, boolean alsoMetered) throws Exception {
        if (noNetwork()) return "failed";
        if (!alsoMetered && metered()) return "wifi";
        String index = readIndex(base, true);
        if (!fits(index)) return "app";
        List<RouteData.Item> items = items(index);
        long total = 0;
        for (RouteData.Item item : items) total += item.bytes;
        long have = index.equals(data.comingIndex()) ? data.comingBytes() : 0;
        if (getContext().getNoBackupFilesDir().getUsableSpace() < total - have + SPARE_BYTES) return "room";
        final long all = total;
        final long[] told = { -TELL_EVERY_BYTES };
        final boolean[] noWifi = { false };
        RouteData.Outcome outcome = data.fetch(index, items, (file, skip) -> open(base + file, skip, true), (in) -> {
            if (in - told[0] >= TELL_EVERY_BYTES || in == all) {
                told[0] = in;
                JSObject event = new JSObject();
                event.put("have", in);
                event.put("total", all);
                notifyListeners("progress", event);
                if (!alsoMetered && metered()) noWifi[0] = true;
            }
            return !stopped && !noWifi[0];
        });
        if (outcome == RouteData.Outcome.STOPPED) return noWifi[0] ? "wifi" : "stopped";
        if (outcome == RouteData.Outcome.DAMAGED) return "damaged";
        // In the row of the questions, so no route is being worked out on the old data.
        return planner.submit(() -> {
            data.use();
            return "ready";
        }).get();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        quit();
        call.resolve();
    }

    @PluginMethod
    public void remove(PluginCall call) {
        quit();
        fetcher.execute(() -> planner.execute(() -> {
            data.wipeAll();
            call.resolve();
        }));
    }

    @PluginMethod
    public void ask(PluginCall call) {
        String query = call.getString("query");
        int limitMs = call.getInt("limitMs", 1500);
        if (query == null) {
            call.reject("query is needed");
            return;
        }
        planner.execute(() -> {
            File ready = fits(data.readyIndex()) ? data.ready() : null;
            JSObject out = new JSObject();
            if (ready == null) {
                out.put("status", 0);
                out.put("text", "no data");
            } else {
                RoutePlanner.Answer answer;
                try {
                    answer = RoutePlanner.ask(ready, rules(), query, limitMs);
                } catch (IOException noRules) {
                    answer = new RoutePlanner.Answer(500, "no profile");
                }
                out.put("status", answer.status);
                out.put("text", answer.text);
            }
            call.resolve(out);
        });
    }

    // A silent connection would hold the outcome for as long as its time limit.
    private void quit() {
        stopped = true;
        HttpURLConnection now = busyWith;
        if (now != null) new Thread(now::disconnect).start();
    }

    /** Whether this app can read the data of a list: the words in it are numbered by the version of lookups.dat. */
    private synchronized boolean fits(String index) {
        if (index == null) return false;
        try {
            if (tagVersion == 0) {
                try (BufferedReader words = new BufferedReader(new InputStreamReader(getContext().getAssets().open("brouter/lookups.dat"), StandardCharsets.UTF_8))) {
                    tagVersion = Integer.parseInt(words.readLine().replaceAll("\\D", ""));
                }
            }
            return RouteData.fits(new JSONObject(index).optInt("format"), new JSONObject(index).optInt("tagVersion"), tagVersion);
        } catch (IOException | JSONException | RuntimeException unreadable) {
            return false;
        }
    }

    // BRouter reads its rules from files, and they travel in the app. A new app version brings its own.
    private File rules() throws IOException {
        File folder = new File(profiles, Integer.toHexString(getContext().getApplicationInfo().sourceDir.hashCode()));
        if (folder.isDirectory()) return folder;
        wipeRules();
        File making = new File(profiles, "making");
        if (!making.mkdirs() && !making.isDirectory()) throw new IOException("no folder");
        for (String name : PROFILE_FILES) {
            try (InputStream in = getContext().getAssets().open("brouter/" + name); FileOutputStream out = new FileOutputStream(new File(making, name))) {
                copy(in, out, Integer.MAX_VALUE);
            }
        }
        Files.move(making.toPath(), folder.toPath());
        return folder;
    }

    private void wipeRules() {
        File[] folders = profiles.listFiles();
        if (folders == null) return;
        for (File folder : folders) {
            File[] files = folder.listFiles();
            if (files != null) for (File file : files) file.delete();
            folder.delete();
        }
    }

    private boolean metered() {
        ConnectivityManager net = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        return net == null || net.isActiveNetworkMetered();
    }

    private boolean noNetwork() {
        ConnectivityManager net = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        return net != null && net.getActiveNetwork() == null;
    }

    private static String base(PluginCall call) {
        String base = call.getString("base");
        if (base != null && base.startsWith("https://github.com/") && base.endsWith("/")) return base;
        call.reject("base is needed");
        return null;
    }

    private String readIndex(String base, boolean download) throws IOException, JSONException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = open(base + "index.json", 0, download)) {
            copy(in, out, MOST_INDEX_BYTES);
        }
        String index = out.toString(StandardCharsets.UTF_8.name());
        items(index);
        return index;
    }

    private static List<RouteData.Item> items(String index) throws JSONException {
        JSONArray files = new JSONObject(index).getJSONArray("files");
        if (files.length() == 0) throw new JSONException("empty");
        List<RouteData.Item> items = new ArrayList<>();
        for (int i = 0; i < files.length(); i++) {
            JSONObject file = files.getJSONObject(i);
            items.add(new RouteData.Item(file.getString("name"), file.getString("from"), file.getLong("bytes"), file.getString("sha256")));
        }
        return items;
    }

    // `download`: Stoppen breaks it off. Looking what there is goes on after a stop.
    private InputStream open(String address, long from, boolean download) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        if (download) {
            busyWith = connection;
            if (stopped) throw new IOException("stopped");
        }
        connection.setConnectTimeout(WAIT_MS);
        connection.setReadTimeout(WAIT_MS);
        connection.setRequestProperty("Accept-Encoding", "identity");
        if (from > 0) connection.setRequestProperty("Range", "bytes=" + from + "-");
        int status = connection.getResponseCode();
        if (status != (from > 0 ? 206 : 200)) {
            connection.disconnect();
            throw new IOException("answer " + status);
        }
        return connection.getInputStream();
    }

    private static void copy(InputStream in, OutputStream out, int most) throws IOException {
        byte[] piece = new byte[16 * 1024];
        int sum = 0;
        for (int n = in.read(piece); n >= 0; n = in.read(piece)) {
            sum += n;
            if (sum > most) throw new IOException("too long");
            out.write(piece, 0, n);
        }
    }

    private static void put(JSObject out, String key, String index) {
        if (index != null) out.put(key, index);
    }

    private static void answer(PluginCall call, String outcome) {
        JSObject out = new JSObject();
        out.put("outcome", outcome);
        call.resolve(out);
    }
}
