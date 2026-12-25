package app.ascend.training;

// The metres the voice says before a turn. A wrong number is worse than none, so it is left out when it is not sure.
final class SpokenMetres {
    // The numbers go by tens, so a place has to be about that good.
    private static final double MAX_ACCURACY_M = 12;
    // You run on while the voice wakes up and gets to the number.
    private static final double VOICE_SEC = 1;
    private static final int STEP_M = 10;

    private SpokenMetres() { }

    /** Zero: say only the turn. */
    static int of(double toTurnM, double speedMs, double accuracyM) {
        if (Double.isNaN(toTurnM) || !(accuracyM <= MAX_ACCURACY_M)) return 0;
        double left = toTurnM - (speedMs > 0 ? speedMs * VOICE_SEC : 0);
        return left < STEP_M ? 0 : (int) Math.round(left / STEP_M) * STEP_M;
    }
}
