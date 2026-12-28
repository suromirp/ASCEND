package app.ascend.training;

import java.util.ArrayDeque;
import java.util.Deque;

// When to look for the strap again, and when a heart rate is too old to show. Times in ms of one steady clock.
final class StrapTiming {
    /** A strap sends about once a second; after this long the last number is no longer now. */
    static final long FRESH_MS = 5000;
    /** Still connected but silent this long: connect again. */
    static final long SILENT_MS = 20_000;

    // Android gives an app that starts more than five searches in thirty seconds nothing, without saying so.
    private static final int MOST_STARTS = 4;
    private static final long WINDOW_MS = 31_000;
    private static final long[] WAIT_MS = {1000, 2000, 5000, 10_000, 20_000};

    private final Deque<Long> starts = new ArrayDeque<>();

    /** How long to wait after this many failed attempts in a row; never longer than twenty seconds. */
    static long waitMs(int failures) { return WAIT_MS[Math.max(0, Math.min(failures, WAIT_MS.length) - 1)]; }

    static boolean isFresh(long readMs, long nowMs) { return readMs > 0 && nowMs - readMs <= FRESH_MS; }

    /** How long a search must still wait; 0 when it may start now. */
    long searchWaitMs(long nowMs) {
        while (!starts.isEmpty() && nowMs - starts.peekFirst() >= WINDOW_MS) starts.removeFirst();
        return starts.size() < MOST_STARTS ? 0 : WINDOW_MS - (nowMs - starts.peekFirst());
    }

    void searched(long nowMs) { starts.addLast(nowMs); }
}
