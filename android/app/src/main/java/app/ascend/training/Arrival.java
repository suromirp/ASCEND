package app.ascend.training;

import java.util.ArrayDeque;

// How long you still need, from your own pace over the last ten minutes. Standing still, being off the route and a jump
// along the line say nothing about your pace, so they do not count. Pure Java, so it is tested without a phone.
final class Arrival {
    private static final long PIECE_MS = 15_000;
    private static final long WINDOW_MS = 10 * 60_000L;
    // Before this your pace is not known yet.
    private static final long NEED_MS = 2 * 60_000L;
    private static final double STILL_MPS = 0.4;
    private static final double JUMP_MPS = 7;

    private final ArrayDeque<double[]> pieces = new ArrayDeque<>();
    private double movedMs;
    private double movedM;
    private long fromMs = -1;
    private double fromM;

    /** Every place and every tick, with how far you are along the line. */
    void at(long ms, double alongM, boolean onRoute) {
        if (!onRoute) {
            fromMs = -1;
            return;
        }
        if (fromMs >= 0 && ms - fromMs < PIECE_MS) return;
        if (fromMs >= 0) add(ms - fromMs, alongM - fromM);
        fromMs = ms;
        fromM = alongM;
    }

    private void add(double ms, double m) {
        double mps = m / ms * 1000;
        if (mps < STILL_MPS || mps > JUMP_MPS) return;
        pieces.add(new double[] {ms, m});
        movedMs += ms;
        movedM += m;
        while (pieces.size() > 1 && movedMs - pieces.peek()[0] >= WINDOW_MS) {
            double[] old = pieces.remove();
            movedMs -= old[0];
            movedM -= old[1];
        }
    }

    /** -1 as long as your pace is not known. */
    long leftMs(double leftM) { return movedMs < NEED_MS ? -1 : Math.round(Math.max(0, leftM) * movedMs / movedM); }
}
