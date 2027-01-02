package app.ascend.training;

import java.util.ArrayList;
import java.util.List;

// A run without a route: the way you went and how far that is, so that you can be brought back to where you began. In
// memory only, and gone when the run stops. Pure Java, so it is tested without a phone (FreeRunTest).
final class FreeRun {
    // The start is a place to come back to, so it waits a moment for a sure one.
    private static final double START_SURE_M = 20;
    private static final long START_WAIT_MS = 20_000;
    private static final double MAX_ACCURACY_M = 50;
    private static final double WAY_SURE_M = 25;
    private static final double STEP_M = 10;
    // Standing still the place jumps about.
    private static final double STANDING_MPS = 0.6;
    private static final double FASTEST_MPS = 7;
    private static final double CALM = 0.5;
    // After a tunnel the next place is far away, and a second one there says it is true.
    private static final double SAME_PLACE_M = 60;
    private static final long LOST_MS = 20_000;

    private final List<double[]> way = new ArrayList<>();
    private double ranM;
    private double speed;
    private long startMs = -1;
    private long lastFixMs = -1;
    private long movedMs = -1;
    private long goodMs;
    private double[] calm;
    private double[] far;

    /** Every place; NaN for what the phone does not know. */
    void fix(double lat, double lon, double accuracyM, double speedMps, long ms) {
        tick(ms);
        if (!(accuracyM <= MAX_ACCURACY_M)) return;
        lastFixMs = ms;
        if (!Double.isNaN(speedMps)) speed = speedMps;
        if (way.isEmpty()) {
            if (accuracyM <= START_SURE_M || ms - startMs >= START_WAIT_MS) begin(lat, lon, ms);
            return;
        }
        if (accuracyM > WAY_SURE_M) return;
        double[] place = {lat, lon};
        if (metres(calm, place) > STEP_M + FASTEST_MPS * (ms - goodMs) / 1000.0) {
            boolean again = far != null && metres(far, place) <= SAME_PLACE_M;
            far = place;
            if (!again) return;
            calm = place;
        }
        far = null;
        goodMs = ms;
        calm = new double[] {calm[0] + CALM * (lat - calm[0]), calm[1] + CALM * (lon - calm[1])};
        double step = metres(way.get(way.size() - 1), calm);
        // A phone that knows its speed says so when you stand; without one you have to come clear of the jumping.
        if (speedMps < STANDING_MPS || step < (Double.isNaN(speedMps) ? Math.max(STEP_M, accuracyM) : STEP_M)) return;
        way.add(calm);
        ranM += step;
        movedMs = ms;
    }

    private void begin(double lat, double lon, long ms) {
        calm = new double[] {lat, lon};
        way.add(calm);
        goodMs = ms;
        movedMs = ms;
    }

    void tick(long ms) { if (startMs < 0) startMs = ms; }

    boolean hasStart() { return !way.isEmpty(); }
    double ranM() { return ranM; }
    double speed() { return speed; }
    long startMs() { return startMs; }
    long lastFixMs() { return lastFixMs; }
    int count() { return way.size(); }
    boolean isLost(long ms) { return lastFixMs >= 0 && ms - lastFixMs >= LOST_MS; }

    /** How long you have not gone anywhere, for a run that was forgotten. */
    long stillMs(long ms) { return ms - (movedMs < 0 ? Math.max(0, startMs < 0 ? ms : startMs) : movedMs); }

    /** The places from the one with this number on, the start first. */
    List<double[]> from(int first) { return new ArrayList<>(way.subList(Math.max(0, Math.min(first, way.size())), way.size())); }

    boolean beginsAt(double lat, double lon) { return hasStart() && metres(way.get(0), new double[] {lat, lon}) < 1; }

    /** In a straight line, NaN without a start. */
    double homeM(double lat, double lon) { return hasStart() ? metres(way.get(0), new double[] {lat, lon}) : Double.NaN; }

    private static double metres(double[] a, double[] b) {
        return Math.hypot((b[0] - a[0]) * 111_195, (b[1] - a[1]) * 111_195 * Math.cos(Math.toRadians(a[0])));
    }
}
