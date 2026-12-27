package app.ascend.training;

// How fast you go at this moment, calm enough to read: the speed the phone measures, averaged so that a new pace is
// there after some twenty seconds and one odd place changes little. Pure Java, so it is tested without a phone.
final class Pace {
    private static final double CALM_SEC = 8;
    private static final long GAP_MS = 10_000;
    // After this many seconds the average no longer hangs on the first place.
    private static final double READY_SEC = 5;
    private static final double MAX_MPS = 9;
    private static final double MAX_ACCURACY_M = 35;
    // Slower than a stroll: you stand still, and then a pace says nothing.
    private static final double STILL_MPS = 0.6;

    private long fromMs = -1;
    private long lastMs;
    private double mps;

    /** Every place; NaN for what the phone does not know. */
    void at(long ms, double speedMps, double accuracyM) {
        if (Double.isNaN(speedMps) || speedMps > MAX_MPS || accuracyM > MAX_ACCURACY_M) return;
        if (fromMs < 0 || ms - lastMs > GAP_MS) {
            fromMs = ms;
            mps = speedMps;
        } else mps += (speedMps - mps) * (1 - Math.exp(-(ms - lastMs) / 1000.0 / CALM_SEC));
        lastMs = ms;
    }

    /** Metres per second, or 0 when you stand still or it is not known. */
    double now(long ms) {
        boolean known = fromMs >= 0 && ms - lastMs <= GAP_MS && lastMs - fromMs >= READY_SEC * 1000;
        return known && mps >= STILL_MPS ? mps : 0;
    }
}
