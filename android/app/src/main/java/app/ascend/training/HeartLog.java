package app.ascend.training;

// The heart rate of the chest strap in the log of the test mode (RunLog), beside the places and the cues. RouteCueService
// says which log is open and HeartStrap says what it hears; neither knows the other. It never waits for the run and never
// asks it anything, and no fault gets out: what goes wrong here may cost the heart rate, never a cue.
final class HeartLog {
    private static volatile HeartLog open;

    private final RunLog log;
    private final long startedMs;
    private String phase;

    private HeartLog(RunLog log, long startedMs) {
        this.log = log;
        this.startedMs = startedMs;
    }

    /** `startedMs` is the start of the run on the steady clock, the same as for the places. */
    static void open(RunLog log, long startedMs) { open = new HeartLog(log, startedMs); }

    static void close() { open = null; }

    /** One message of the strap. Nothing is filled in for one that did not come: a gap stays a gap. */
    static void heard(long nowMs, HeartReading reading) {
        HeartLog to = open;
        if (to == null) return;
        try {
            to.log.heart(nowMs - to.startedMs, reading.bpm, reading.worn);
        } catch (RuntimeException e) {
            // The run goes on.
        }
    }

    /** Whether the strap is there, once per change: that is how a gap in the numbers explains itself. */
    static void phase(long nowMs, String phase) {
        HeartLog to = open;
        if (to == null || phase.equals(to.phase)) return;
        to.phase = phase;
        try {
            to.log.event(nowMs - to.startedMs, "strap " + phase);
        } catch (RuntimeException e) {
            // The run goes on.
        }
    }
}
