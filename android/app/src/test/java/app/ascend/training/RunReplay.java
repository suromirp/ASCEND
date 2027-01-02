package app.ascend.training;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Runs a log of the test mode (RunLog) again through RouteFollower, second by second, and compares what sounded then with
// what sounds now. A real log shows where somebody lives: it never goes into this repository, not even as a test.
final class RunReplay {
    static final class Sound {
        final long ms;
        final String key;
        final double alongM;

        Sound(long ms, String key, double alongM) {
            this.ms = ms;
            this.key = key;
            this.alongM = alongM;
        }

        @Override public String toString() { return time(ms) + " " + key; }
    }

    final List<Sound> then = new ArrayList<>();
    final List<Sound> now = new ArrayList<>();
    private final List<String> other = new ArrayList<>();
    private final List<Float> accuracy = new ArrayList<>();
    private final List<RouteFollower.Cue> cues = new ArrayList<>();
    private double reachedM;
    private boolean hill;
    private long lastPlaceMs = -1;
    private long longestGapMs;
    private int gaps;
    private int old;
    private int spare;
    private int beats;
    private int empty;
    private int loose;
    private long firstBeatMs = -1;
    private long lastBeatMs;
    private long longestBeatGapMs;
    private int beatGaps;
    private String end = "cut off, the phone closed the app";

    static RunReplay of(File file) throws IOException { return new RunReplay(Files.readAllLines(file.toPath(), StandardCharsets.UTF_8)); }

    private RunReplay(List<String> rows) {
        RouteFollower follower = null;
        FreeRun free = null;
        for (String row : rows) {
            // The last line of a log that was cut off can be half a line.
            if (!row.endsWith("}")) continue;
            if (row.contains("\"line\":[")) {
                RouteFollower other = route(row);
                if (follower != null && value(row, "sameM") != null) other.goOnFrom(follower, Double.parseDouble(value(row, "sameM")));
                else if (free != null) other.goHomeFrom(free);
                follower = other;
                continue;
            }
            String event = value(row, "event");
            if (follower != null && (RunLog.HILL.equals(event) || RunLog.HILL_DONE.equals(event))) hill = RunLog.HILL.equals(event);
            if (follower != null) follower.hill(hill);
            String ms = value(row, "ms");
            if (RunLog.FREE.equals(event)) free = new FreeRun();
            else if (follower == null && free != null && value(row, "lat") != null) {
                float age = number(row, "age");
                free.fix(Double.parseDouble(value(row, "lat")), Double.parseDouble(value(row, "lon")), number(row, "acc"), number(row, "speed"), Long.parseLong(ms) - (Float.isNaN(age) ? 0 : (long) age));
                continue;
            }
            if (ms == null || follower == null) {
                other.add(row);
                continue;
            }
            long at = Long.parseLong(ms);
            String sound = null;
            if (value(row, "lat") != null) {
                float acc = number(row, "acc");
                if (!Float.isNaN(acc)) accuracy.add(acc);
                boolean gps = value(row, "src") == null;
                if (!gps) spare++;
                if (gps && lastPlaceMs >= 0 && at - lastPlaceMs > 3000) gaps++;
                if (gps && lastPlaceMs >= 0) longestGapMs = Math.max(longestGapMs, at - lastPlaceMs);
                if (gps) lastPlaceMs = at;
                // A log from before these two has neither.
                float age = number(row, "age");
                float late = number(row, "late");
                if (!Float.isNaN(late)) follower.late(late);
                if (age >= 3000) old++;
                sound = follower.fix(Double.parseDouble(value(row, "lat")), Double.parseDouble(value(row, "lon")), acc, number(row, "speed"), number(row, "way"), at - (Float.isNaN(age) ? 0 : (long) age));
            } else if (value(row, "tick") != null) {
                float late = number(row, "late");
                if (!Float.isNaN(late)) follower.late(late);
                sound = follower.tick(at);
            }
            else if (value(row, "heart") != null) heart(at, row);
            else if (value(row, "end") != null) {
                if (firstBeatMs >= 0) beatGap(at);
                end = value(row, "end") + ", battery " + value(row, "battery") + "%";
            }
            else other.add(time(at) + " " + row);
            if (sound != null) now.add(new Sound(at, sound, follower.alongM()));
            reachedM = follower.alongM();
            String cue = value(row, "cue");
            if (cue != null) then.add(new Sound(at, cue, Double.parseDouble(value(row, "along"))));
        }
    }

    private void heart(long at, String row) {
        if (value(row, "loose") != null) loose++;
        if (value(row, "heart").equals("0")) {
            empty++;
            return;
        }
        beats++;
        if (firstBeatMs < 0) firstBeatMs = at;
        else beatGap(at);
        lastBeatMs = at;
    }

    // Also up to the end: a strap that never came back is the longest gap of all.
    private void beatGap(long at) {
        longestBeatGapMs = Math.max(longestBeatGapMs, at - lastBeatMs);
        if (at - lastBeatMs > StrapTiming.FRESH_MS) beatGaps++;
    }

    boolean same() { return then.toString().equals(now.toString()); }

    /** The turns you ran past without their sound, in this replay. */
    List<RouteFollower.Cue> missed() {
        List<RouteFollower.Cue> missed = new ArrayList<>();
        for (RouteFollower.Cue cue : cues) {
            if (cue.lastM > reachedM) continue;
            boolean heard = false;
            for (Sound sound : now) heard |= Math.abs(sound.alongM - cue.atM) <= 60 && cue.key.endsWith(sound.key);
            if (!heard) missed.add(cue);
        }
        return missed;
    }

    String report() {
        StringBuilder out = new StringBuilder();
        out.append("End: ").append(end).append('\n');
        Collections.sort(accuracy);
        if (!accuracy.isEmpty()) out.append(String.format(Locale.ROOT, "Places: %d, accuracy half within %.0f m, nine in ten within %.0f m, longest gap %d s, %d gaps over 3 s, %d places over 3 s old, %d without gps%n",
            accuracy.size(), accuracy.get(accuracy.size() / 2), accuracy.get(accuracy.size() * 9 / 10), longestGapMs / 1000, gaps, old, spare));
        if (beats + empty > 0) out.append(String.format(Locale.ROOT, "Heart rate: %d messages with a number and %d without, %d without skin, first %s, last %s, longest gap %d s, %d gaps over 5 s%n",
            beats, empty, loose, firstBeatMs < 0 ? "never" : time(firstBeatMs), firstBeatMs < 0 ? "never" : time(lastBeatMs), longestBeatGapMs / 1000, beatGaps));
        out.append(same() ? "The replay gives the same sounds.\n" : "The replay gives OTHER sounds.\n");
        sounds(out, "Then", then);
        if (!same()) sounds(out, "Now", now);
        for (RouteFollower.Cue cue : missed()) out.append(String.format(Locale.ROOT, "NO SOUND for %s at %.0f m%n", cue.key, cue.atM));
        out.append("Also in the log:\n");
        for (String row : other) out.append("  ").append(row).append('\n');
        return out.toString();
    }

    private void sounds(StringBuilder out, String title, List<Sound> sounds) {
        out.append(title).append(":\n");
        for (Sound sound : sounds) {
            String before = "";
            for (RouteFollower.Cue cue : cues) {
                if (cue.key.endsWith(sound.key) && Math.abs(cue.atM - sound.alongM) <= 60) before = String.format(Locale.ROOT, ", %.0f m before the turn", cue.atM - sound.alongM);
            }
            out.append(String.format(Locale.ROOT, "  %s at %.0f m%s%n", sound, sound.alongM, before));
        }
    }

    private RouteFollower route(String row) {
        cues.clear();
        Matcher cue = Pattern.compile("\\[\"([A-Za-z-]+)\",([-0-9.E]+),([-0-9.E]+)]").matcher(row);
        while (cue.find()) cues.add(new RouteFollower.Cue(cue.group(1), Double.parseDouble(cue.group(2)), Double.parseDouble(cue.group(3))));
        Matcher point = Pattern.compile("\\[([-0-9.E]+),([-0-9.E]+)]").matcher(row.substring(row.indexOf("\"line\":[")));
        List<double[]> points = new ArrayList<>();
        while (point.find()) points.add(new double[] {Double.parseDouble(point.group(1)), Double.parseDouble(point.group(2))});
        double[] lat = new double[points.size()];
        double[] lon = new double[points.size()];
        for (int i = 0; i < lat.length; i++) {
            lat[i] = points.get(i)[0];
            lon[i] = points.get(i)[1];
        }
        Matcher jumps = Pattern.compile("\"jumps\":\\[([0-9,]+)]").matcher(row);
        int[] at = jumps.find() ? Arrays.stream(jumps.group(1).split(",")).mapToInt(Integer::parseInt).toArray() : new int[0];
        return new RouteFollower(lat, lon, cues, Double.parseDouble(value(row, "leadSec")), at);
    }

    private static float number(String row, String name) {
        String value = value(row, name);
        return value == null ? Float.NaN : Float.parseFloat(value);
    }

    private static String value(String row, String name) {
        Matcher found = Pattern.compile("\"" + name + "\":\"?([^\",}]*)").matcher(row);
        return found.find() ? found.group(1) : null;
    }

    private static String time(long ms) { return String.format(Locale.ROOT, "%d:%02d", ms / 60_000, ms / 1000 % 60); }
}
