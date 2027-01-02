package app.ascend.training;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;

// The log of one run in the test mode: every place, every cue and every heart rate, one line of JSON each. Pure Java, so it is tested
// without a phone (RunLogTest), and RunReplay runs such a file again. It holds real places, so it is made only when
// you turned the test mode on, stays in the app's own folder (outside the backup, res/xml/backup_rules.xml) and leaves the
// phone only when you share it.
final class RunLog {
    static final String FOLDER = "run-log";
    private static final String BEFORE = "ascend-loop-";
    private static final String AFTER = ".txt";
    static final long KEPT_MS = 14 * 24 * 60 * 60_000L;

    private final FileOutputStream out;
    final String name;
    private boolean closed;
    private boolean failed;

    private RunLog(FileOutputStream out, String name) {
        this.out = out;
        this.name = name;
    }

    private static SimpleDateFormat stamp() { return new SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT); }

    static RunLog open(File folder, long wallMs) throws IOException {
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("folder");
        String name = BEFORE + stamp().format(new Date(wallMs)) + AFTER;
        File file = new File(folder, name);
        if (!file.createNewFile()) throw new IOException("exists");
        return new RunLog(new FileOutputStream(file), name);
    }

    /** What stands on top: all that is needed to run it again. `about` is JSON of the web app, or null. */
    void head(long wallMs, String phone, int battery, String about) {
        write("{\"log\":1,\"started\":" + wallMs + ",\"phone\":" + text(phone) + ",\"battery\":" + battery + (about == null ? "" : ",\"about\":" + about.replace('\n', ' ')) + "}");
    }

    void route(double[] lat, double[] lon, List<RouteFollower.Cue> cues, double leadSec) { route(-1, 0, lat, lon, cues, leadSec, new int[0]); }

    /** `ms` from 0 on: another way chosen during the run, the same as the one before up to `sameM`. */
    void route(long ms, double sameM, double[] lat, double[] lon, List<RouteFollower.Cue> cues, double leadSec, int[] jumps) {
        StringBuilder row = new StringBuilder(ms < 0 ? "{" : "{\"ms\":" + ms + ",\"sameM\":" + sameM + ",").append("\"leadSec\":").append(leadSec).append(",\"cues\":[");
        for (int i = 0; i < cues.size(); i++) {
            RouteFollower.Cue cue = cues.get(i);
            row.append(i == 0 ? "" : ",").append('[').append(text(cue.key)).append(',').append(cue.atM).append(',').append(cue.lastM).append(']');
        }
        row.append("],");
        if (jumps.length > 0) row.append("\"jumps\":").append(java.util.Arrays.toString(jumps).replace(" ", "")).append(',');
        row.append("\"line\":[");
        for (int i = 0; i < lat.length; i++) row.append(i == 0 ? "" : ",").append('[').append(lat[i]).append(',').append(lon[i]).append(']');
        write(row.append("]}").toString());
    }

    /** One place, as the phone gave it. `ms` counts from the start, `ageMs` is how old it was by then, `lateSec` what the follower was told. NaN and a null sound are left out. */
    void place(long ms, String source, long ageMs, double lateSec, double lat, double lon, float accuracyM, float speedMs, float bearing, String phase, double alongM, String sound) {
        StringBuilder row = new StringBuilder("{\"ms\":").append(ms).append(",\"lat\":").append(lat).append(",\"lon\":").append(lon);
        if (source != null) row.append(",\"src\":").append(text(source));
        row.append(",\"age\":").append(ageMs).append(",\"late\":").append(Math.round(lateSec * 100) / 100.0);
        if (!Float.isNaN(accuracyM)) row.append(",\"acc\":").append(accuracyM);
        if (!Float.isNaN(speedMs)) row.append(",\"speed\":").append(speedMs);
        if (!Float.isNaN(bearing)) row.append(",\"way\":").append(bearing);
        write(state(row, phase, alongM, sound));
    }

    /** Time went by: the follower hears this too, so a replay needs it. */
    void tick(long ms, double lateSec, String phase, double alongM, String sound) {
        write(state(new StringBuilder("{\"ms\":").append(ms).append(",\"tick\":1,\"late\":").append(Math.round(lateSec * 100) / 100.0), phase, alongM, sound));
    }

    /** What came out of the phone for a cue: `how` is voice, tone, buzz, refused or failed. */
    void heard(long ms, String key, String how, String said) {
        write("{\"ms\":" + ms + ",\"heard\":" + text(key) + ",\"how\":" + text(how) + (said == null ? "" : ",\"said\":" + text(said)) + "}");
    }

    /** One message of the chest strap, as it came. 0 is a message without a heart rate; `worn` false is a strap that feels no skin. */
    void heart(long ms, int bpm, boolean worn) { write("{\"ms\":" + ms + ",\"heart\":" + bpm + (worn ? "" : ",\"loose\":1") + "}"); }

    /** A replay needs these two: from here on going back over the same piece is no mistake, and until here. */
    static final String HILL = "hill";
    static final String HILL_DONE = "hill done";

    /** No route from here on, until a line comes: the way home. */
    static final String FREE = "without a route";

    void event(long ms, String what) { write("{\"ms\":" + ms + ",\"event\":" + text(what) + "}"); }

    /** A log without this last line was cut off: the phone closed the app. */
    synchronized void close(long ms, String why, int battery) {
        write("{\"ms\":" + ms + ",\"end\":" + text(why) + ",\"battery\":" + battery + "}");
        if (closed) return;
        closed = true;
        try {
            out.close();
        } catch (IOException e) {
            failed = true;
        }
    }

    /** False once a line could not be written, for example on a full phone. */
    synchronized boolean isGood() { return !failed; }

    private static String state(StringBuilder row, String phase, double alongM, String sound) {
        row.append(",\"phase\":").append(text(phase)).append(",\"along\":").append(Math.round(alongM * 10) / 10.0);
        if (sound != null) row.append(",\"cue\":").append(text(sound));
        return row.append('}').toString();
    }

    // Straight to the file, without a buffer: what was written stays when the app is closed halfway. A log that fails
    // never stops the cues.
    private synchronized void write(String row) {
        if (closed || failed) return;
        try {
            out.write((row + "\n").getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            failed = true;
        }
    }

    private static String text(String value) {
        StringBuilder out = new StringBuilder("\"");
        for (char c : (value == null ? "" : value).toCharArray()) {
            if (c == '"' || c == '\\') out.append('\\').append(c);
            else out.append(c < ' ' ? ' ' : c);
        }
        return out.append('"').toString();
    }

    /** Newest first. What is older than two weeks goes away here. */
    static List<File> kept(File folder, long nowMs) {
        List<File> logs = new ArrayList<>();
        File[] files = folder.listFiles((dir, name) -> startedMs(name) > 0);
        if (files == null) return logs;
        Arrays.sort(files, Comparator.comparing(File::getName).reversed());
        for (File file : files) if (nowMs - startedMs(file.getName()) <= KEPT_MS || !file.delete()) logs.add(file);
        return logs;
    }

    /** Null when it is not the name of a log that is there: a name never leads out of the folder. */
    static File named(File folder, String name) {
        File file = name == null || startedMs(name) <= 0 ? null : new File(folder, name);
        return file != null && file.isFile() ? file : null;
    }

    /** When the run began, from the name; 0 when it is no log. */
    static long startedMs(String name) {
        if (!name.matches(BEFORE + "\\d{8}-\\d{6}\\" + AFTER)) return 0;
        try {
            Date date = stamp().parse(name.substring(BEFORE.length(), name.length() - AFTER.length()));
            return date == null ? 0 : date.getTime();
        } catch (ParseException e) {
            return 0;
        }
    }
}
