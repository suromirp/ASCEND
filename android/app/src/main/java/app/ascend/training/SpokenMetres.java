package app.ascend.training;

// The metres the voice says before a turn. A wrong number is worse than none, so it is left out when it is not sure.
final class SpokenMetres {
    // The numbers go by tens, so a place has to be about that good.
    private static final double MAX_ACCURACY_M = 12;
    // A voice this slow makes every number a guess.
    private static final double MAX_WAIT_SEC = 1.8;
    private static final int STEP_M = 10;

    private SpokenMetres() { }

    /** Zero: say only the turn. You run on for `waitSec` before you hear the number. */
    static int of(double toTurnM, double speedMs, double accuracyM, double waitSec) {
        if (Double.isNaN(toTurnM) || waitSec > MAX_WAIT_SEC || !(accuracyM <= MAX_ACCURACY_M)) return 0;
        double left = toTurnM - (speedMs > 0 ? speedMs * waitSec : 0);
        return left < STEP_M ? 0 : (int) Math.round(left / STEP_M) * STEP_M;
    }
}
