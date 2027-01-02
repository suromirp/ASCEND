package app.ascend.training;

// The clock of the steps of a training during a guided run: which step you are in, how long it still takes, and when the
// next one is said. Pure Java, so it is tested without a phone (StepClockTest).
final class StepClock {
    /** The key of the sound of step `i`, and of the end of the training. */
    static String key(int i) { return "step" + i; }

    static boolean isKey(String key) { return key.startsWith("step"); }

    // A turn is worth more than a step: that word never comes over one that just sounded, and waits for one that comes close.
    static final long AFTER_TURN_MS = 5_000;
    // Not longer than this, nor than a quarter of the step: the word says how long it takes.
    static final long MOST_WAIT_MS = 15_000;

    /** Seconds per step; 0 is a step that ends with a tap. */
    private final double[] seconds;
    private int index;
    private long sinceMs;
    /** From when there is something to say; -1 when it was said. */
    private long unsaidMs;

    StepClock(double[] seconds, long nowMs) {
        this.seconds = seconds.clone();
        sinceMs = nowMs;
        unsaidMs = nowMs;
    }

    /** Equal to the number of steps when the training is over; the run itself goes on. */
    int index() { return index; }

    boolean isOver() { return index >= seconds.length; }

    /** The step the next word is about: the one after this when its time is up. */
    int about(long nowMs) { return leftMs(nowMs) == 0 ? index + 1 : index; }

    private long lastsMs() { return isOver() ? 0 : Math.round(seconds[index] * 1000); }

    /** -1 for a step without a time, and after the last one. */
    long leftMs(long nowMs) { return lastsMs() <= 0 ? -1 : Math.max(0, sinceMs + lastsMs() - nowMs); }

    long goneMs(long nowMs) { return Math.max(0, nowMs - sinceMs); }

    /**
     * Gives the sound of a new step, or null. `heardMs` is when a turn last sounded, `soon` that one is about to,
     * or that the voice is not there yet. A clock
     * that stood still for a while goes on in the step where it should be, and says only that one.
     */
    String at(long nowMs, long heardMs, boolean soon) {
        while (lastsMs() > 0 && nowMs - sinceMs >= lastsMs()) {
            sinceMs += lastsMs();
            index++;
            unsaidMs = sinceMs;
        }
        if (unsaidMs < 0) return null;
        if (heardMs > 0 && nowMs - heardMs < AFTER_TURN_MS) return null;
        long most = lastsMs() > 0 ? Math.min(MOST_WAIT_MS, lastsMs() / 4) : MOST_WAIT_MS;
        if (soon && nowMs - unsaidMs < most) return null;
        unsaidMs = -1;
        return key(index);
    }

    /** Your tap: on to the step after `from`. A second tap on the same button does nothing. */
    boolean next(int from, long nowMs) {
        if (from != index || isOver()) return false;
        index++;
        sinceMs = nowMs;
        unsaidMs = nowMs;
        return true;
    }
}
