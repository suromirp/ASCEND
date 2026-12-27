package app.ascend.training;

/**
 * When the phone must be awake for the gps. Some phones, and most of them while saving power, stop the gps as long as the
 * phone sleeps, and no app may ask for more. So a sleeping phone with a silent gps is woken, and stays awake when that
 * helped. A phone that keeps its gps going simply sleeps.
 */
final class StayAwake {
    enum Step { NONE, WAKE, HELPED, LET_GO }

    static final long SILENT_MS = 5000;
    // A gps that slept needs some seconds to find its satellites again.
    private static final long TRY_MS = 30_000;
    // Awake and still silent: a tunnel or a building, and then a dark screen is better.
    private static final long LOST_MS = 60_000;
    private static final long PAUSE_MS = 3 * 60_000L;

    private enum Phase { ASLEEP_IS_FINE, TRYING, HOLDING }

    private Phase phase = Phase.ASLEEP_IS_FINE;
    private long sinceMs;
    private long notBeforeMs;

    /** Once a second. `awake`: the phone is not asleep, also when the screen is dark in a pocket. */
    Step at(long ms, boolean awake, long gpsSilentMs) {
        switch (phase) {
            case TRYING:
                if (gpsSilentMs < ms - sinceMs) {
                    phase = Phase.HOLDING;
                    return Step.HELPED;
                }
                return ms - sinceMs > TRY_MS ? letGo(ms + PAUSE_MS) : Step.NONE;
            case HOLDING:
                // You put it to sleep yourself. It is woken again only when the gps falls silent again.
                if (!awake) return letGo(ms);
                return gpsSilentMs > LOST_MS ? letGo(ms + PAUSE_MS) : Step.NONE;
            default:
                if (awake || gpsSilentMs < SILENT_MS || ms < notBeforeMs) return Step.NONE;
                phase = Phase.TRYING;
                sinceMs = ms;
                return Step.WAKE;
        }
    }

    private Step letGo(long nextMs) {
        phase = Phase.ASLEEP_IS_FINE;
        notBeforeMs = nextMs;
        return Step.LET_GO;
    }
}
