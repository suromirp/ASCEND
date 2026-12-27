package app.ascend.training;

/**
 * When the phone must be awake for the gps. Some phones, and most of them while saving power, stop the gps as long as the
 * phone sleeps, and no app may ask for more. So a sleeping phone with a silent gps is woken. It stays awake only when
 * sleeping is the cause: the phone says so, or the gps falls silent again as soon as it sleeps. One recovery
 * proves nothing, because after an underpass the gps comes back by itself.
 */
final class StayAwake {
    enum Step { NONE, WAKE, HOLD, HELPED, LET_GO }

    static final long SILENT_MS = 5000;
    // A gps that slept needs some seconds to find its satellites again.
    private static final long TRY_MS = 30_000;
    // Awake and still silent: a tunnel or a building, and then a dark screen is better.
    private static final long LOST_MS = 60_000;
    private static final long PAUSE_MS = 3 * 60_000L;
    // With power saving a short tunnel would otherwise cost you the gps long after it.
    private static final long SAVER_PAUSE_MS = 60_000;
    // Bad reception that comes and goes does not light the screen each time.
    private static final long HELPED_PAUSE_MS = 2 * 60_000L;
    // Silent from the moment it went back to sleep is no second underpass. The last place can be just before it.
    private static final long BEFORE_MS = 3000;
    private static final long AGAIN_MS = 30_000;

    private enum Phase { WATCHING, TRYING, HOLDING }

    private Phase phase = Phase.WATCHING;
    private long sinceMs;
    /** The last time that waking did not help. */
    private long failedMs = -PAUSE_MS;
    private long helpedMs;
    private long asleepSinceMs = -1;
    /** Waking helped once, so the next silence soon after sleeping decides. */
    private boolean helpedBefore;
    /** The gps fell silent again because the phone slept. */
    private boolean proven;

    /**
     * Once a second. `awake`: the phone is not asleep, also when the screen is dark in a pocket. `had`: the gps gave a place
     * before. `stops`: the phone says that it stops the gps while it sleeps.
     */
    Step at(long ms, boolean awake, boolean had, long gpsSilentMs, boolean stops) {
        if (awake) asleepSinceMs = -1;
        else if (asleepSinceMs < 0) asleepSinceMs = ms;
        switch (phase) {
            case TRYING:
                if (gpsSilentMs < ms - sinceMs) {
                    helpedBefore = true;
                    if (stops || proven) {
                        phase = Phase.HOLDING;
                        return Step.HOLD;
                    }
                    helpedMs = ms;
                    phase = Phase.WATCHING;
                    return Step.HELPED;
                }
                return ms - sinceMs > TRY_MS ? failed(ms) : Step.NONE;
            case HOLDING:
                // You put it to sleep yourself, or power saving went off again. It is woken again only for a silent gps.
                if (!awake || (!stops && !proven)) return letGo();
                return gpsSilentMs > LOST_MS ? failed(ms) : Step.NONE;
            default:
                // The very first place takes long on any phone.
                if (awake || gpsSilentMs < (had || stops ? SILENT_MS : LOST_MS)) return Step.NONE;
                // Only while it stayed silent since then: with a place in between this is a new silence.
                // Without power saving a place now and then, as indoors, is no reason to try again and again.
                if ((!stops || ms - gpsSilentMs <= failedMs) && ms - failedMs < (stops ? SAVER_PAUSE_MS : PAUSE_MS)) return Step.NONE;
                long afterSleepMs = ms - gpsSilentMs - asleepSinceMs;
                boolean slept = afterSleepMs > -BEFORE_MS && afterSleepMs < AGAIN_MS;
                if (helpedBefore && !stops) {
                    if (!slept && ms - helpedMs < HELPED_PAUSE_MS) return Step.NONE;
                    proven |= slept;
                }
                phase = Phase.TRYING;
                sinceMs = ms;
                return Step.WAKE;
        }
    }

    private Step failed(long ms) {
        failedMs = ms;
        return letGo();
    }

    private Step letGo() {
        phase = Phase.WATCHING;
        return Step.LET_GO;
    }
}
