package app.ascend.training;

/**
 * Which places of the phone's own mix of sources count while the gps is silent. Silence means straight on, so a place that
 * stands still or runs behind may not pass for a good one: then you would no longer hear that the gps is gone.
 */
final class SparePlaces {
    private static final double ACCURACY_M = 25;
    private static final long OLD_MS = 3000;
    // Further behind than this the place is an old one said again, or you stopped.
    static final double BEHIND_SEC = 3;
    // The way is measured in pieces this long: a jumping place that stands still goes nowhere in one.
    private static final long PIECE_MS = 10_000;
    private static final double LEAST_SPEED = 1;
    private static final double FASTEST = 7;

    private double lat;
    private double lon;
    private double speed;
    private long atMs = -1;
    private long gpsMs;
    private double wayM;
    private long lastMs;

    /** The last place of the gps, from where you go on. `measuredMs` on the clock of the phone. */
    void gps(double newLat, double newLon, double speedMs, long measuredMs) {
        if (!Double.isNaN(speedMs)) speed = speedMs;
        at(newLat, newLon, measuredMs);
        gpsMs = measuredMs;
        lastMs = measuredMs;
        wayM = 0;
    }

    /** Yours at the last place of the gps; what a spare place says itself is worth little. */
    double speed() { return speed; }

    void forget() {
        atMs = -1;
        speed = 0;
    }

    boolean counts(double newLat, double newLon, double accuracyM, long measuredMs, long nowMs) {
        if (atMs < 0 || !(accuracyM <= ACCURACY_M) || nowMs - measuredMs > OLD_MS || measuredMs <= lastMs) return false;
        double sec = (measuredMs - atMs) / 1000.0;
        double y = (newLat - lat) * 111_195;
        double x = (newLon - lon) * 111_195 * Math.cos(Math.toRadians(lat));
        double moved = Math.hypot(x, y);
        double expected = Math.max(LEAST_SPEED, speed) * ((measuredMs - gpsMs) / 1000.0 - BEHIND_SEC);
        // One that fell behind and jumps on would start the waiting again each time, so from here only the gps counts.
        if (wayM + moved < expected) atMs = -1;
        if (atMs < 0 || moved > FASTEST * sec + ACCURACY_M) return false;
        lastMs = measuredMs;
        if (measuredMs - atMs >= PIECE_MS) {
            wayM += moved;
            at(newLat, newLon, measuredMs);
        }
        return true;
    }

    private void at(double newLat, double newLon, long measuredMs) {
        lat = newLat;
        lon = newLon;
        atMs = measuredMs;
    }
}
