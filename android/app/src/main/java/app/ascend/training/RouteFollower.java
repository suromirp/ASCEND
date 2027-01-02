package app.ascend.training;

import java.util.ArrayList;
import java.util.List;

// Where you are on the route and which sound belongs to it (src/engine/route/turns makes the line and the cues). Pure
// calculation without Android, so it is tested without a phone (RouteFollowerTest). Silence means straight on.
final class RouteFollower {
    static final String OFF = "off";
    static final String ON = "on";
    /** You run the line from its end to its begin. */
    static final String WRONG_WAY = "wrongWay";
    static final String LOST = "lost";
    private static final String AROUND = "around";
    static final String END = "end";
    /** The service stops by itself; you do not reach the end. */
    static final String STOP = "stop";

    // A place that is less certain than this says nothing about left or right.
    private static final double MAX_ACCURACY_M = 50;
    // Off the route: this far away for this long. Back on it: this close, a few places in a row.
    private static final double OFF_M = 35;
    private static final long OFF_MS = 10_000;
    // Past a turn you did not take: a sure place, already this far away, and running another way than the route.
    private static final double WRONG_WAY_M = 25;
    private static final double WRONG_WAY_SURE_M = 10;
    private static final double WRONG_WAY_DEG = 50;
    private static final long WRONG_WAY_MS = 5000;
    // Around the outside of a corner the distance grows for a moment only.
    private static final double WRONG_WAY_GROWS_M = 7;
    private static final double BACK_M = 20;
    private static final int BACK_FIXES = 3;
    private static final double SAME_SPOT_M = 40;
    // Before you were on the route at all: time to walk to the start.
    private static final long WAIT_MS = 60_000;
    private static final long LOST_MS = 20_000;
    private static final long LOST_AGAIN_MS = 120_000;
    // The begin and the end of a loop are the same place; at the first match the end does not count.
    private static final double NOT_THE_END_M = 200;
    private static final double END_M = 15;
    private static final double MOST_DONE = 0.8;
    // The route further on that a cut corner may skip without a sound.
    private static final double SKIP_M = 500;
    private static final double MIN_LEAD_M = 12;
    private static final double MAX_LEAD_M = 45;
    // A place tells where you were: the gps smooths, and gives one each second at best. In a pocket it is less sure too.
    private static final double PLACE_LATE_SEC = 1.5;
    private static final double UNSURE_SHARE = 0.4;
    // The turn on the line is where the paths cross; you leave the straight on before that, by the width of a street.
    private static final double STREET_M = 6;
    private static final double MAX_EARLIER_M = 30;
    // Earlier only when the turn before is this far behind you: waiting at it, a place can jump past it.
    private static final double WELL_PAST_M = 25;
    // Places that stay away for a moment: you run on, so the next turn comes closer. Longer is a guess.
    private static final long GUESS_FROM_MS = 1500;
    private static final long GUESS_TO_MS = 8_000;
    // Without a place, straight on stays right until a turn can be this close; then you hear that the place is gone.
    private static final double LOST_BEFORE_M = 60;
    private static final double LOST_SPEED = 2.5;
    private static final long LOST_QUIET_MS = 120_000;
    // Below this speed the direction of the place means nothing.
    private static final double MOVING = 1.5;
    // From here you are on your way and not standing still.
    private static final double WALKING = 1;
    private static final double OTHER_WAY_DEG = 100;
    private static final double TOWARDS_DEG = 135;
    private static final double CORNER_M = 30;
    // At walking pace the phone gives no direction: then from two places this far apart.
    private static final double HEADING_M = 20;
    // Standing still this close to the end is the end, also when the place never reaches it.
    private static final double NEAR_END_M = 30;
    private static final long NEAR_END_MS = 20_000;
    private static final double PROGRESS_M = 5;
    // Standing still: the smoothed place stays within this distance. After a while a jumping place says nothing any more.
    private static final double STILL_M = 60;
    // A jumping place creeps along the line too, but not this far.
    private static final double ROUTE_ON_M = 90;
    private static final long STILL_MS = 120_000;
    // The first match looks here before anywhere else: a figure eight passes its start halfway too. Within the same
    // distance the end of a loop is the start again.
    private static final double START_M = 100;
    // Near a corner an unsure place can jump just past the turn; up to here the word still helps.
    private static final double LATE_M = 25;
    // An unsure place runs ahead of you: only this far past a turn the next one may sound and show.
    private static final double CLEAR_M = 12;
    // This close to a turn an unsure place does not know which side of it you are on; a moment later it does.
    private static final double AT_TURN_M = 25;
    private static final long HOLD_MS = 3000;
    private static final double PAST_M = 9;
    // Back on a piece far from where you went off: only crossing it is not running along it.
    private static final double ALONG_DEG = 60;
    // Nearer than this before your place the end of a road there and back is one spot.
    private static final double RUN_BACK_M = 60;
    // A new route begins where you were, so standing on its first point says nothing: you have to run it.
    private static final double BEGUN_M = 25;

    // The way you came, from places this far apart, says which way round you run the line; the direction of the phone does not.
    private static final double STEP_M = 10;
    private static final double JUMP_M = 60;
    private static final int KEPT_PLACES = 31;
    // Standing still the place jumps about, and faster than anybody runs.
    private static final double CALM = 0.4;
    private static final double FASTEST = 7;
    private static final double BESIDE_M = 20;
    // Said after this far backwards, and sooner when you would hear "off the route" otherwise.
    private static final double BACKWARDS_M = 60;
    private static final double BACKWARDS_SOON_M = 40;
    private static final double TURNED_M = 40;
    private static final double BOTH_M = 100;
    private static final double END_SURE_M = 100;
    // Turned round after a short piece from the start you go back to it, and that is not the end of the loop.
    private static final double HOME_M = 1000;
    // The same for a crossing on the way, where you took the last part in place of the next.
    private static final double CROSSING_M = 300;
    private static final double BEGUN_AGAIN_M = 100;

    // Up and down a hill: so far before it you may run on, and so far past its top, before it counts as leaving the route.
    private static final double HILL_BEFORE_M = 200;
    private static final double HILL_PAST_M = 100;
    // Further past the foot than this you may be on your way home already.
    private static final double HILL_FOOT_M = 30;
    // A route that draws the hill a number of times stays this close to it, and comes back over its own line.
    private static final double HILL_REACH_M = 600;
    private static final double HILL_SAME_M = 35;
    private static final double HILL_STEP_M = 20;
    // Up and down is at least this long, so that a place a little further on the same road is no second pass.
    private static final double HILL_LAP_M = 80;
    // Gone back this far, and this far before a turn, it may sound again when you really take it.
    private static final double HILL_BACK_M = 30;
    private static final double HILL_AGAIN_M = 40;
    // On the hill your place goes back with you, so this far along the line is no jumping place.
    private static final double HILL_ON_M = 18;

    static final class Cue {
        final String key;
        final double atM;
        final double lastM;

        Cue(String key, double atM, double lastM) {
            this.key = key;
            this.atM = atM;
            this.lastM = lastM;
        }

        /** Two turns in one word. A roundabout has a length too, but is one choice. */
        boolean two() { return key.indexOf('-') >= 0; }

        boolean around() { return key.equals(AROUND); }

        /** Between two turns that were one cue only the second is left. */
        Cue second() {
            int dash = key.indexOf('-');
            return dash < 0 ? this : new Cue(key.substring(dash + 1), lastM, lastM);
        }
    }

    private static final class Match {
        double alongM;
        double distance = Double.MAX_VALUE;
        double cost = Double.MAX_VALUE;
    }

    private final double[] x;
    private final double[] y;
    private final double[] along;
    /** The straight pieces of a new route to where you were: nobody runs them. By the point they end at. */
    private final boolean[] jump;
    private final double lat0;
    private final double lon0;
    private final double kx;
    /** From here to the end you are at the start again; past the end when the line does not close. */
    private final double startAgainM;
    private final List<Cue> cues;
    private final double leadSec;

    private boolean matched;
    private boolean off;
    /** On another way you may have missed already: heard only when you turn out to be on neither. */
    private boolean offUnsaid;
    private boolean done;
    private boolean lost;
    private boolean lostUnsaid;
    private double alongM;
    private double speed;
    private double unsureM;
    private double lateSec;
    private int next;
    private Cue heard;
    private long holdUntilMs;
    private double toTurnM = Double.NaN;
    /** Of this cue the first turn is behind you without a word: only its second half may still sound. */
    private int half = -1;
    private long wrongWaySinceMs = -1;
    private double wrongWayFromM;
    private long startMs = -1;
    private long lastFixMs = -1;
    private long lastOnMs = -1;
    private long awaySinceMs = -1;
    private long lostSaidMs = -LOST_AGAIN_MS;
    private int backFixes;
    private double backAtM;
    private double progressM;
    private long progressMs = -1;
    private double anchorX;
    private double anchorY;
    private boolean anchored;
    private double ownHeading = Double.NaN;
    private double smoothX;
    private double smoothY;
    private double stillX;
    private double stillY;
    private long stillSinceMs = -1;
    private double stillAlongM;
    /** The last places, the newest last. */
    private final List<double[]> came = new ArrayList<>();
    private double calmX = Double.NaN;
    private double calmY;
    private double firstM;
    private boolean backwards;
    /** After running backwards you turned round. */
    private boolean turned;
    /** The piece you ran backwards; NaN when it counts as any other piece. */
    private double backLowM = Double.NaN;
    private double backHighM = Double.NaN;
    private double homeM = Double.NaN;
    private double againFromM;
    /** Coming back onto the route skipped a long piece, so what lies before it may not be behind you. */
    private boolean skipped;
    /** Where the new route begins that you are not on yet; NaN otherwise. */
    private double seamM = Double.NaN;
    /** Your training has you run one hill up and down, as often as it says and not as often as the route does. */
    private boolean hill;
    /** Where that began; NaN as long as it did not. */
    private double hillFromM = Double.NaN;
    /** The furthest you came on the hill since you last went back. */
    private double hillTopM;
    /** A place on the hill, the last time the route comes down past it; NaN when it does not, or not yet. */
    private double hillHomeM = Double.NaN;
    /** Up to here the route then still goes back over the way it came. */
    private double hillLeftM;
    private double hillLookM;
    /** You went away from the turn at the foot since it sounded. */
    private boolean footAgain;
    /** The turns before this one sounded on the hill already. */
    private int saidOnHill;

    RouteFollower(double[] lat, double[] lon, List<Cue> cues, double leadSec) { this(lat, lon, cues, leadSec, new int[0]); }

    RouteFollower(double[] lat, double[] lon, List<Cue> cues, double leadSec, int[] jumps) {
        if (lat.length < 2 || lat.length != lon.length) throw new IllegalArgumentException("line");
        lat0 = lat[0];
        lon0 = lon[0];
        kx = 111_195 * Math.cos(Math.toRadians(lat0));
        x = new double[lat.length];
        y = new double[lat.length];
        along = new double[lat.length];
        jump = new boolean[lat.length];
        for (int i : jumps) if (i > 0 && i < jump.length) jump[i] = true;
        for (int i = 0; i < lat.length; i++) {
            x[i] = (lon[i] - lon0) * kx;
            y[i] = (lat[i] - lat0) * 111_195;
            if (i > 0) along[i] = along[i - 1] + Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
        }
        int again = lat.length;
        while (again > 1 && Math.hypot(x[again - 1], y[again - 1]) <= START_M) again--;
        double closes = again == lat.length ? totalM() : along[again - 1] + Math.max(0, along[again] - along[again - 1] - START_M);
        // Up and down a hill beside the start is not the end yet, however long you stay near it.
        startAgainM = Math.max(closes, totalM() - NOT_THE_END_M);
        this.cues = new ArrayList<>(cues);
        this.leadSec = leadSec;
    }

    /**
     * Goes on where the run before was, on another way you chose. Both lines are the same up to `sameM`. Past that point
     * already, you may be on either of the two, so the places decide, as after going off the route.
     */
    void goOnFrom(RouteFollower before, double sameM) {
        matched = before.matched;
        speed = before.speed;
        unsureM = before.unsureM;
        lateSec = before.lateSec;
        startMs = before.startMs;
        lastFixMs = before.lastFixMs;
        lastOnMs = before.lastOnMs;
        lost = before.lost;
        lostUnsaid = before.lostUnsaid;
        lostSaidMs = before.lostSaidMs;
        anchorX = before.anchorX;
        anchorY = before.anchorY;
        anchored = before.anchored;
        ownHeading = before.ownHeading;
        smoothX = before.smoothX;
        smoothY = before.smoothY;
        stillX = before.stillX;
        stillY = before.stillY;
        stillSinceMs = before.stillSinceMs;
        double sharedM = Math.min(sameM, totalM());
        alongM = Math.min(before.alongM, sharedM);
        stillAlongM = alongM;
        offUnsaid = before.offUnsaid || (!before.off && before.alongM > sharedM);
        off = before.off || offUnsaid;
        awaySinceMs = off ? lastFixMs : before.awaySinceMs;
        holdUntilMs = off ? 0 : before.holdUntilMs;
        if (off) seamFrom(sharedM);
        came.addAll(before.came);
        calmX = before.calmX;
        calmY = before.calmY;
        firstM = before.firstM;
        againFromM = before.againFromM;
        skipped = before.skipped;
        backwards = before.backwards;
        turned = before.turned;
        homeM = before.homeM;
        hill = before.hill;
        if (before.hillFromM <= sharedM) hillFromM = before.hillFromM;
        // What you ran backwards lies as far from the end as it did.
        backLowM = before.backLowM + totalM() - before.totalM();
        backHighM = before.backHighM + totalM() - before.totalM();
        // The word you just heard may still hold, and another one for the same place has to sound.
        Cue said = before.next > 0 ? before.cues.get(before.next - 1) : null;
        for (int i = 0; said != null && i < cues.size(); i++) {
            Cue cue = cues.get(i);
            if (!cue.key.equals(said.key) || Math.abs(cue.atM - said.atM) > 1) continue;
            next = i + 1;
            heard = cue;
        }
        skipPassed(0, holdUntilMs > 0 ? PAST_M : 0);
    }

    /** The way home after a run without a route: the line is the way you went, then a jump, and you still have to turn onto the rest. */
    void goHomeFrom(FreeRun run) {
        matched = true;
        off = true;
        speed = run.speed();
        startMs = run.startMs();
        lastFixMs = run.lastFixMs();
        lastOnMs = lastFixMs;
        awaySinceMs = lastFixMs;
        // The metres of the page differ a little from these, so the jump itself says where you are.
        seamFrom(0);
        alongM = Double.isNaN(seamM) ? 0 : along[firstPiece(seamM) - 1];
        stillAlongM = alongM;
        skipPassed(0, 0);
    }

    private void seamFrom(double sharedM) {
        for (int i = 1; i < jump.length; i++) if (jump[i] && along[i - 1] >= sharedM - 5) seamM = along[i];
    }

    double totalM() { return along[along.length - 1]; }
    double alongM() { return alongM; }
    boolean isMatched() { return matched; }
    boolean isOff() { return off && !offUnsaid; }
    boolean isLost() { return lost; }
    /** You run the line the wrong way round, or are on your way back after that. */
    boolean isBackwards() { return isOff() && backwards; }
    /** You turned round after that, and are not on the route yet. */
    boolean isTurned() { return isBackwards() && turned; }
    /** How far back your start is, after you left it the wrong way; NaN otherwise. */
    double homeM() { return isBackwards() ? homeM : Double.NaN; }
    boolean isDone() { return done; }
    /** How far the turn of the last sound still is; NaN when that sound was not about a turn. */
    double toTurnM() { return toTurnM; }

    /** The turn you still have to take, or null. What you just heard stays until you are past it. */
    Cue nextCue() {
        for (int i = 0; i < cues.size(); i++) {
            Cue cue = cues.get(i);
            // Passed before you came onto the route: not yours any more.
            boolean behind = i < next && cue != heard;
            if (cue.lastM + (behind ? 0 : CLEAR_M) <= alongM || (onHill() && cue.around())) continue;
            return i == half || cue.atM + CLEAR_M <= alongM ? cue.second() : cue;
        }
        return null;
    }

    /** How long you have not been on the route; the service stops by itself when that is very long. */
    long awayMs(long nowMs) {
        long since = lastOnMs >= 0 ? lastOnMs : startMs;
        return since < 0 ? 0 : nowMs - since;
    }

    /** How long you have stayed in one place, on the route or beside it. */
    long stillMs(long nowMs) { return stillSinceMs < 0 ? 0 : nowMs - stillSinceMs; }

    /** Whether the step of your training now is one on the hill. Going back over the same piece is no mistake then. */
    void hill(boolean on) {
        if (on == hill) return;
        hill = on;
        if (!on && !Double.isNaN(hillFromM)) leaveHill();
        hillFromM = Double.NaN;
        hillHomeM = Double.NaN;
        hillLookM = 0;
        footAgain = false;
    }

    /** How long it takes before you hear a cue: the age of the place and the start of the sound together. */
    void late(double sec) { lateSec = Math.max(0, sec); }

    /** Time went by without a usable place. Gives the sound to play, or null. */
    String tick(long nowMs) {
        if (startMs < 0) startMs = nowMs;
        if (done || (lost && !lostUnsaid)) return null;
        toTurnM = Double.NaN;
        String guessed = guess(nowMs);
        if (guessed != null) return guessed;
        // Close to a turn the guess has ended by now, and saying nothing would mean straight on.
        long since = nowMs - lastFixMs;
        boolean silent = lastFixMs < 0 ? nowMs - startMs >= WAIT_MS : since >= LOST_MS || (since > GUESS_TO_MS && matched && !off && speed >= WALKING && !onlyStraightOn(nowMs));
        if (!silent) return null;
        lost = true;
        // Too soon after the last time: said later, because silence would mean straight on.
        lostUnsaid = nowMs - lostSaidMs < LOST_AGAIN_MS || onlyStraightOn(nowMs);
        if (lostUnsaid) return null;
        lostSaidMs = nowMs;
        return LOST;
    }

    /** The cue of a turn you reach while the places stay away. Too early does less harm than after the turn. */
    private String guess(long nowMs) {
        long since = nowMs - lastFixMs;
        if (!matched || off || awaySinceMs >= 0 || holdUntilMs > 0 || speed < WALKING || since < GUESS_FROM_MS || since > GUESS_TO_MS) return null;
        skipTops();
        return next < cues.size() ? sound(alongM + speed * since / 1000.0) : null;
    }

    /** Your training says when you turn round on the hill, and not how the route draws it. */
    private void skipTops() {
        while (onHill() && next < cues.size() && cues.get(next).around()) next++;
    }

    private boolean onHill() { return hill && !Double.isNaN(hillFromM); }

    private boolean justAfterACue(double atM) {
        if (next == 0) return false;
        Cue last = cues.get(next - 1);
        return atM >= last.atM - PAST_M && atM <= last.lastM + AT_TURN_M;
    }

    private boolean onlyStraightOn(long nowMs) {
        if (!matched || off || awaySinceMs >= 0 || nowMs - lastFixMs > LOST_QUIET_MS) return false;
        double turn = next < cues.size() ? ahead().atM : totalM();
        return turn - alongM - Math.max(speed, LOST_SPEED) * (nowMs - lastFixMs) / 1000.0 > LOST_BEFORE_M;
    }

    /** A new place. `speedMs` and `bearing` are NaN when the phone does not know them. Gives the sound, or null. */
    String fix(double lat, double lon, double accuracyM, double speedMs, double bearing, long nowMs) {
        toTurnM = Double.NaN;
        String sound = follow(lat, lon, accuracyM, speedMs, bearing, nowMs);
        // After any other sound you believe the place is there again, so a next loss is news.
        if (sound != null && !sound.equals(LOST)) lostSaidMs = nowMs - LOST_AGAIN_MS;
        return sound;
    }

    private String follow(double lat, double lon, double accuracyM, double speedMs, double bearing, long nowMs) {
        if (startMs < 0) startMs = nowMs;
        if (done) return null;
        if (!(accuracyM <= MAX_ACCURACY_M)) return tick(nowMs);
        double dt = lastFixMs < 0 ? 0 : Math.max(0, (nowMs - lastFixMs) / 1000.0);
        lastFixMs = nowMs;
        unsureM = accuracyM;
        lost = false;
        lostUnsaid = false;
        double px = (lon - lon0) * kx;
        double py = (lat - lat0) * 111_195;
        still(px, py, nowMs);
        double heading = heading(px, py, speedMs, bearing);
        double limit = Math.max(OFF_M, accuracyM * 1.2);
        boolean moved = came(px, py, accuracyM, nowMs);
        if (hill && matched && !backwards) {
            if (!Double.isNaN(speedMs)) speed = speedMs;
            if (Double.isNaN(hillFromM) && !off) hillFromM = alongM;
            if (!Double.isNaN(hillFromM) && upAndDown(px, py, heading, limit, dt)) {
                boolean said = isOff();
                off = false;
                offUnsaid = false;
                onRoute(nowMs);
                if (said) return ON;
                if (nearEnd() && nowMs - progressMs >= NEAR_END_MS && !endsAtHill()) return finish();
                String sound = cue();
                return sound != null || done ? sound : atFoot(px, py);
            }
        }
        if (backwards) goesBack(px, py, moved);
        else if (moved && runsBackwards(Math.max(BACKWARDS_M, accuracyM * 6))) return wrongWay(px, py, nowMs);
        if (!matched) return first(px, py, heading, limit, nowMs);
        if (!Double.isNaN(speedMs)) speed = speedMs;

        if (!off) {
            double expected = alongM + speed * dt;
            Match here = best(px, py, alongM - 20, Math.min(reachM(), expected + speed * dt + 50), expected, 0.1, Double.MAX_VALUE, Double.NaN, OTHER_WAY_DEG);
            boolean wrongWay = here.distance > WRONG_WAY_M && accuracyM <= WRONG_WAY_SURE_M && speedMs >= WALKING && !Double.isNaN(heading)
                && turnDeg(pieceAt(here.alongM + 1), heading) > WRONG_WAY_DEG && justAfterACue(here.alongM);
            if (!wrongWay) wrongWaySinceMs = -1;
            else if (wrongWaySinceMs < 0) {
                wrongWaySinceMs = nowMs;
                wrongWayFromM = here.distance;
            } else if (nowMs - wrongWaySinceMs >= WRONG_WAY_MS && here.distance >= wrongWayFromM + WRONG_WAY_GROWS_M && !nearEnd()) {
                if (runsBackwards(BACKWARDS_SOON_M)) return wrongWay(px, py, nowMs);
                wrongWaySinceMs = -1;
                if (awaySinceMs < 0) awaySinceMs = nowMs;
                off = true;
                return OFF;
            }
            if (here.distance <= limit) {
                double from = alongM;
                alongM = Math.max(alongM, here.alongM);
                if (alongM - againFromM >= BEGUN_AGAIN_M) backLowM = Double.NaN;
                if (Double.isNaN(speedMs) && dt > 0) speed = 0.7 * speed + 0.3 * (alongM - from) / dt;
                onRoute(nowMs);
                return nearEnd() && nowMs - progressMs >= NEAR_END_MS ? finish() : cue();
            }
            if (awaySinceMs < 0) awaySinceMs = nowMs;
        }
        if (back(px, py, heading, accuracyM)) {
            boolean said = isOff();
            seamM = Double.NaN;
            off = false;
            offUnsaid = false;
            backwards = false;
            againFromM = alongM;
            onRoute(nowMs);
            // A cue you heard just before a short step aside does not sound again.
            if (said) {
                next = 0;
                half = -1;
            }
            // One word too many does less harm than silence at a turn, so when in doubt it is not behind you yet.
            skipPassed(0, said ? PAST_M : 0);
            // The way you go is no proof: a path beside the route runs the same way. A few places later you are past it or not.
            holdUntilMs = said && maybeTaken(heading) ? nowMs + HOLD_MS : 0;
            return said ? ON : cue();
        }
        if (!isOff() && nowMs - awaySinceMs >= OFF_MS && stillMs(nowMs) < STILL_MS) {
            if (nearEnd()) return finish();
            if (runsBackwards(BACKWARDS_SOON_M)) return wrongWay(px, py, nowMs);
            off = true;
            offUnsaid = false;
            return OFF;
        }
        return null;
    }

    /**
     * Follows you up and down: your place on the route goes back with you. False when you are somewhere else, so that
     * leaving the route and running the wrong way round are heard as ever.
     */
    private boolean upAndDown(double px, double py, double heading, double limit, double dt) {
        double expected = alongM + speed * dt;
        Match here = best(px, py, hillFromM - HILL_BEFORE_M, Math.min(reachM(), expected + speed * dt + 50), expected, 0.1, Double.MAX_VALUE, Double.NaN, OTHER_WAY_DEG);
        if (here.distance > limit || here.alongM < hillFromM - HILL_FOOT_M) {
            // Past the foot the same road may be your way home.
            double footM = Double.isNaN(hillHomeM) ? lastPass(hillFromM) : hillHomeM;
            Match home = best(px, py, footM, Math.min(reachM(), footM + SKIP_M), footM, 0, 0, heading, ALONG_DEG);
            if (footM > hillFromM && home.distance <= Math.min(here.distance + STEP_M, limit)) {
                alongM = home.alongM;
                sayAgain();
                return true;
            }
        }
        if (here.distance > (off ? Math.max(BACK_M, unsureM) : Math.max(limit, here.alongM >= hillFromM ? HILL_PAST_M : 0))) return false;
        alongM = here.alongM;
        wentBack();
        return true;
    }

    /** A turn just past the top or at the foot sounded the first time already, and you may take it only now. */
    private void wentBack() {
        hillTopM = Math.max(hillTopM, alongM);
        if (alongM > hillTopM - HILL_BACK_M) return;
        hillTopM = alongM;
        saidOnHill = Math.max(saidOnHill, next);
        half = -1;
        while (next > 0 && cues.get(next - 1).atM > alongM + HILL_AGAIN_M) next--;
    }

    /** On an earlier time up than the last one the route draws, you may go home too: then you take its turn at the foot. */
    private String atFoot(double px, double py) {
        findHome();
        if (Double.isNaN(hillHomeM)) return null;
        for (Cue cue : cues) {
            if (cue.around() || cue.atM < hillHomeM - HILL_SAME_M) continue;
            double[] turn = pointAt(cue.atM);
            double far = Math.hypot(px - turn[0], py - turn[1]);
            // On the last time up your place on the route says it itself.
            if (cue.atM > hillLeftM || cue.atM - alongM < far + HILL_AGAIN_M) return null;
            if (far > HILL_AGAIN_M) footAgain = true;
            if (!footAgain || far > earlierM()) return null;
            footAgain = false;
            toTurnM = far;
            return cue.key;
        }
        return null;
    }

    /** The step may begin well before the hill, so the foot follows from a place on your way up that the route passes again. */
    private void findHome() {
        if (alongM < Math.max(hillFromM, hillLookM) + HILL_STEP_M) return;
        hillLookM = alongM;
        double last = lastPass(alongM);
        // On a street you come back along, the first place found lies before the foot: higher up is passed again sooner.
        if (last <= alongM || last >= hillHomeM) return;
        hillHomeM = last;
        double m = 0;
        while (alongM - m > 0 && last + m < totalM()) {
            double[] up = pointAt(alongM - m);
            double[] down = pointAt(last + m);
            if (Math.hypot(up[0] - down[0], up[1] - down[1]) > HILL_SAME_M) break;
            m += HILL_STEP_M;
        }
        hillLeftM = last + m + HILL_SAME_M;
    }

    /** The hill is done: what the route still had of it is behind you, and the next turn is one on the way home. */
    private void leaveHill() {
        came.clear();
        if (off) return;
        double at = lastPass(alongM);
        if (at > alongM + SKIP_M) skipped = true;
        alongM = at;
        sayAgain();
    }

    private void sayAgain() {
        int before = next;
        next = 0;
        half = -1;
        saidOnHill = 0;
        hillTopM = alongM;
        skipPassed(0, PAST_M);
        if (next != before) holdUntilMs = 0;
    }

    /** The last time the route comes past this place while it only goes up and down the same hill; `atM` itself when it does not. */
    private double lastPass(double atM) {
        double[] place = pointAt(atM);
        double last = atM;
        for (boolean further = true; further; ) {
            further = false;
            for (int i = x.length - 1; i > 0 && along[i] > last + HILL_LAP_M && !further; i--) {
                Match pass = best(place[0], place[1], Math.max(last + HILL_LAP_M, along[i - 1]), along[i], along[i], 0, 0, Double.NaN, OTHER_WAY_DEG);
                if (pass.distance > HILL_SAME_M || !thereAndBack(last, pass.alongM)) continue;
                last = best(place[0], place[1], Math.max(last + HILL_LAP_M, pass.alongM - 2 * HILL_SAME_M), pass.alongM + 2 * HILL_SAME_M, pass.alongM, 0, 0, Double.NaN, OTHER_WAY_DEG).alongM;
                further = true;
            }
        }
        return last;
    }

    /** Whether the route comes back over its own line between these two, without going far. */
    private boolean thereAndBack(double fromM, double toM) {
        double[] begin = pointAt(fromM);
        for (double m = 0; fromM + m < toM - m; m += HILL_STEP_M) {
            double[] out = pointAt(fromM + m);
            double[] back = pointAt(toM - m);
            if (Math.hypot(out[0] - back[0], out[1] - back[1]) > HILL_SAME_M || Math.hypot(out[0] - begin[0], out[1] - begin[1]) > HILL_REACH_M) return false;
        }
        return true;
    }

    private double[] pointAt(double atM) {
        int i = firstPiece(atM);
        if (i >= x.length) i = x.length - 1;
        double length = along[i] - along[i - 1];
        double t = length <= 0 ? 0 : Math.max(0, Math.min(1, (atM - along[i - 1]) / length));
        return new double[] {x[i - 1] + t * (x[i] - x[i - 1]), y[i - 1] + t * (y[i] - y[i - 1])};
    }

    /** The route ends at the foot, and you still go up again. */
    private boolean endsAtHill() {
        if (!onHill()) return false;
        double[] foot = pointAt(hillFromM);
        return Math.hypot(x[x.length - 1] - foot[0], y[y.length - 1] - foot[1]) <= HILL_BEFORE_M;
    }

    private String first(double px, double py, double heading, double limit, long nowMs) {
        // Only a new route that is no more than the way to the start may be joined near its end: elsewhere that end is the start of your run.
        double last = totalM() - seamM <= 2 * NOT_THE_END_M ? totalM() : totalM() > 2 * NOT_THE_END_M ? totalM() - NOT_THE_END_M : totalM() / 2;
        double from = Double.isNaN(seamM) ? 0 : seamM;
        last = Math.max(last, from);
        Match start = best(px, py, from, Math.min(last, from + START_M), from, 0.01, 30, heading, OTHER_WAY_DEG);
        if (start.distance > limit) start = best(px, py, from, last, from, 0.01, 30, heading, OTHER_WAY_DEG);
        if (start.distance <= limit && !atSeam(start, heading)) {
            boolean said = off;
            matched = true;
            off = false;
            seamM = Double.NaN;
            alongM = start.alongM;
            firstM = alongM;
            onRoute(nowMs);
            // Standing at the start your place is soon a little ahead of a turn in the first metres.
            skipPassed(LATE_M, 0);
            return said ? ON : cue();
        }
        if (!off && nowMs - startMs >= WAIT_MS) {
            off = true;
            return OFF;
        }
        return null;
    }

    private String wrongWay(double px, double py, long nowMs) {
        double at = fits(-1, BACKWARDS_SOON_M, BESIDE_M);
        boolean fromStart = alongM <= START_M && at > totalM() / 2 && Math.hypot(x[x.length - 1], y[y.length - 1]) <= START_M;
        matched = true;
        off = true;
        offUnsaid = false;
        backwards = true;
        turned = false;
        wrongWaySinceMs = -1;
        backFixes = 0;
        holdUntilMs = 0;
        if (awaySinceMs < 0) awaySinceMs = nowMs;
        boolean ahead = at > alongM + SKIP_M;
        backLowM = ahead ? at : Double.NaN;
        backHighM = ahead ? Math.min(totalM(), at + BACKWARDS_M) : Double.NaN;
        homeM = fromStart ? totalM() - at : Double.NaN;
        return WRONG_WAY;
    }

    /** Whether the way you came is the line from its end to its begin, and not also a piece you run there and back. */
    private boolean runsBackwards(double spanM) {
        // You came another way than the new route goes, which says nothing about the way you run it.
        if (!Double.isNaN(seamM)) return false;
        // Almost home you do not have to turn round any more.
        if (alongM >= totalM() - END_SURE_M) return false;
        // Your place on the route went on with you: then it is the right way round.
        if (matched && !off && alongM - came.get(cameFrom(spanM))[2] > spanM / 3) return false;
        double at = fits(-1, spanM, BESIDE_M);
        // On your way to the start along the first piece you run it backwards too, and you have not begun yet.
        if (at < totalM() / 2 && (!matched || (at < firstM && alongM < firstM + STEP_M * 2))) return false;
        return !Double.isNaN(at) && Double.isNaN(fits(1, spanM, BESIDE_M));
    }

    private void goesBack(double px, double py, boolean moved) {
        if (moved) {
            // As wide as the way back onto the route is, or an unsure place never brings you back.
            double beside = Math.max(BESIDE_M, unsureM);
            boolean forward = !Double.isNaN(fits(1, TURNED_M, beside));
            double at = fits(-1, TURNED_M, beside);
            // A sharp corner can be both for a moment. A piece you run there and back stays both, and there you are home again.
            if (forward && (Double.isNaN(at) || !Double.isNaN(fits(1, BOTH_M, beside)))) turned = true;
            else if (!forward && !Double.isNaN(at)) {
                turned = false;
                backLowM = Math.min(backLowM, at);
                // This far round you do not go back to the start any more: turned round you simply run the last part.
                if (backHighM - backLowM > (Double.isNaN(homeM) ? CROSSING_M : HOME_M)) backLowM = homeM = Double.NaN;
            }
        }
        if (Double.isNaN(homeM)) return;
        Match here = best(px, py, backLowM - 2 * BESIDE_M, totalM(), totalM() - homeM, 0.1, Double.MAX_VALUE, Double.NaN, OTHER_WAY_DEG);
        if (here.distance <= OFF_M) homeM = totalM() - here.alongM;
    }

    /** Keeps the way you came. True when you went a step further. */
    private boolean came(double placeX, double placeY, double accuracyM, long nowMs) {
        boolean fresh = Double.isNaN(calmX) || Math.hypot(placeX - calmX, placeY - calmY) > JUMP_M;
        calmX = fresh ? placeX : calmX + CALM * (placeX - calmX);
        calmY = fresh ? placeY : calmY + CALM * (placeY - calmY);
        double px = calmX;
        double py = calmY;
        double[] last = came.isEmpty() ? null : came.get(came.size() - 1);
        double step = last == null ? 0 : Math.hypot(px - last[0], py - last[1]);
        if (last != null && step < Math.max(STEP_M, accuracyM)) return false;
        if (step > JUMP_M) came.clear();
        came.add(new double[] {px, py, alongM, nowMs});
        if (came.size() > KEPT_PLACES) came.remove(0);
        return true;
    }

    /** The place at least `spanM` back on the way you came, or the oldest one. */
    private int cameFrom(double spanM) {
        int from = came.size() - 1;
        for (double ranM = 0; from > 0 && ranM < spanM; from--) ranM += cameStep(from);
        return from;
    }

    private double cameStep(int k) { return Math.hypot(came.get(k)[0] - came.get(k - 1)[0], came.get(k)[1] - came.get(k - 1)[1]); }

    /** Where you are when the last `spanM` you came fit the line forwards (1) or backwards (-1); NaN when they do not. */
    private double fits(int way, double spanM, double beside) {
        int from = cameFrom(spanM);
        double ranM = 0;
        for (int k = from + 1; k < came.size(); k++) ranM += cameStep(k);
        if (ranM < spanM) return Double.NaN;
        double[] first = came.get(from);
        double[] last = came.get(came.size() - 1);
        // Places that jump around you are no way at all.
        if (ranM > FASTEST * (last[3] - first[3]) / 1000) return Double.NaN;
        if (Math.hypot(last[0] - first[0], last[1] - first[1]) < ranM / 2) return Double.NaN;
        for (int i = 1; i < x.length; i++) {
            Match begin = best(first[0], first[1], along[i - 1], along[i], along[i - 1], 0, 0, Double.NaN, OTHER_WAY_DEG);
            if (begin.distance > beside) continue;
            double at = begin.alongM;
            for (int k = from + 1; k < came.size() && !Double.isNaN(at); k++) {
                double[] place = came.get(k);
                double step = cameStep(k);
                double far = at + way * (step * 1.7 + STEP_M);
                double near = at - way * STEP_M;
                Match next = best(place[0], place[1], Math.min(near, far), Math.max(near, far), at + way * step, 0.1, Double.MAX_VALUE, Double.NaN, OTHER_WAY_DEG);
                at = next.distance <= beside ? next.alongM : Double.NaN;
            }
            if (way * (at - begin.alongM) >= ranM * 0.6) return at;
        }
        return Double.NaN;
    }

    /** What lies behind you is not said any more, except in the first metres of the route. */
    private void skipPassed(double firstM, double pastM) {
        while (next < cues.size() && cues.get(next).atM < alongM - pastM && cues.get(next).atM > firstM) {
            if (cues.get(next).two() && cues.get(next).lastM > alongM) {
                half = next;
                return;
            }
            next++;
        }
    }

    /** Back near a corner that you may have taken already: the way you go fits the piece after it. */
    private boolean maybeTaken(double heading) {
        for (int i = next; i < cues.size() && cues.get(i).atM - alongM <= AT_TURN_M; i++) {
            if (taken(cues.get(i).atM, heading) || taken(cues.get(i).lastM, heading)) return true;
        }
        return false;
    }

    /** Whether you run the way of the piece after the turn and not of the piece before it. */
    private boolean taken(double turnM, double heading) {
        if (Double.isNaN(heading)) return false;
        return turnDeg(pieceAt(turnM + 1), heading) + 30 < turnDeg(pieceAt(turnM - 1), heading);
    }

    private int pieceAt(double atM) {
        int i = 1;
        while (i < along.length - 1 && along[i] <= atM) i++;
        return i;
    }

    private Cue ahead() { return next == half ? cues.get(next).second() : cues.get(next); }

    private void onRoute(long nowMs) {
        // Up and down one hill you stay in one place, but the route goes on.
        if (Math.abs(alongM - stillAlongM) > (onHill() ? HILL_ON_M : ROUTE_ON_M)) {
            stillAlongM = alongM;
            stillSinceMs = nowMs;
        }
        lastOnMs = nowMs;
        awaySinceMs = -1;
        backFixes = 0;
        if (progressMs < 0 || Math.abs(alongM - progressM) >= PROGRESS_M) {
            progressM = alongM;
            progressMs = nowMs;
        }
    }

    // At the start of a loop you are at its end as well. That counts only when most of it is behind you: whoever lost the
    // place or the route on the last stretch comes home, and does not begin again.
    private double reachM() {
        return alongM >= Math.max(totalM() / 2, Math.min(startAgainM - NOT_THE_END_M, totalM() * MOST_DONE)) ? totalM() : Math.max(alongM, startAgainM);
    }

    private void still(double px, double py, long nowMs) {
        if (stillSinceMs < 0) {
            smoothX = px;
            smoothY = py;
        }
        smoothX += 0.03 * (px - smoothX);
        smoothY += 0.03 * (py - smoothY);
        if (stillSinceMs >= 0 && Math.hypot(smoothX - stillX, smoothY - stillY) <= STILL_M) return;
        stillAlongM = alongM;
        stillX = smoothX;
        stillY = smoothY;
        stillSinceMs = nowMs;
    }

    private boolean nearEnd() { return alongM >= totalM() - NEAR_END_M; }

    private String finish() {
        done = true;
        return END;
    }

    private double heading(double px, double py, double speedMs, double bearing) {
        if (!anchored) {
            anchorX = px;
            anchorY = py;
            anchored = true;
        } else if (Math.hypot(px - anchorX, py - anchorY) >= HEADING_M) {
            ownHeading = Math.toDegrees(Math.atan2(px - anchorX, py - anchorY));
            anchorX = px;
            anchorY = py;
        }
        if (speedMs >= MOVING && !Double.isNaN(bearing)) return bearing;
        return ownHeading;
    }

    // Before "off" is said only the piece just ahead counts, so a bad place cannot throw you to another part of the loop.
    private boolean back(double px, double py, double heading, double accuracyM) {
        if (backwards && !turned) return false;
        double close = Math.max(BACK_M, accuracyM);
        // The piece you ran backwards from the start is not the last part of your run.
        double reach = Double.isNaN(backLowM) ? reachM() : Math.min(reachM(), backLowM - STEP_M);
        // What lies before a new route is behind you.
        double from = Double.isNaN(seamM) ? 0 : seamM;
        reach = Math.max(reach, from);
        Match found = best(px, py, Math.max(from, alongM - (off ? SKIP_M : 20)), Math.min(reach, Math.max(from, alongM) + SKIP_M), alongM, 0.02, 30, heading, OTHER_WAY_DEG);
        if (off && found.distance > close) found = best(px, py, from, reach, alongM, 0.02, 30, heading, ALONG_DEG);
        if (off && found.distance > close && reach < reachM() && backHighM + BACKWARDS_M < reachM()) found = best(px, py, backHighM + BACKWARDS_M, reachM(), alongM, 0.02, 30, heading, ALONG_DEG);
        if (found.distance > close || atSeam(found, heading) || comesTowards(found.alongM, heading) || runsBack(px, py, found.alongM, heading, close)) {
            backFixes = 0;
            return false;
        }
        backFixes = backFixes > 0 && Math.abs(found.alongM - backAtM) <= SAME_SPOT_M ? backFixes + 1 : 1;
        backAtM = found.alongM;
        if (backFixes < BACK_FIXES) return false;
        // Turned round on the way out you stand on the way home, but what lies between is still yours to run.
        if (matched && found.alongM > alongM + SKIP_M) skipped = true;
        alongM = found.alongM;
        return true;
    }

    /** On the first metres of a new route, or running against it: not on it yet. */
    private boolean atSeam(Match found, double heading) {
        if (Double.isNaN(seamM)) return false;
        return found.alongM < seamM + Math.min(BEGUN_M, (totalM() - seamM) / 2) || comesTowards(found.alongM, heading);
    }

    /**
     * On a road you take there and back, the way home already begun: turning round there is running back, and not the way
     * out once more.
     */
    private boolean runsBack(double px, double py, double atM, double heading, double close) {
        if (!off || skipped || Double.isNaN(heading) || atM >= alongM - RUN_BACK_M) return false;
        for (int i = firstPiece(atM + RUN_BACK_M); i < x.length && along[i - 1] <= alongM; i++) {
            if (!jump[i] && turnDeg(i, heading) > TOWARDS_DEG && best(px, py, along[i - 1], along[i], along[i], 0, 0, Double.NaN, OTHER_WAY_DEG).distance <= close) return true;
        }
        return false;
    }

    // At a corner one of the two pieces lies across your heading even when you run the loop the wrong way round.
    private boolean comesTowards(double atM, double heading) {
        if (Double.isNaN(heading)) return false;
        for (int i = 1; i < x.length; i++) {
            if (!jump[i] && along[i] > along[i - 1] && along[i] >= atM - CORNER_M && along[i - 1] <= atM + CORNER_M && turnDeg(i, heading) > TOWARDS_DEG) return true;
        }
        return false;
    }

    private double turnDeg(int i, double heading) {
        double piece = Math.toDegrees(Math.atan2(x[i] - x[i - 1], y[i] - y[i - 1]));
        return Math.abs(((piece - heading) % 360 + 540) % 360 - 180);
    }

    private String cue() {
        if (alongM >= totalM() - END_M) return endsAtHill() ? null : finish();
        if (holdUntilMs > 0) {
            if (lastFixMs < holdUntilMs) return null;
            holdUntilMs = 0;
            skipPassed(0, PAST_M);
        }
        while (next < cues.size() && ahead().atM < alongM - LATE_M) {
            if (next != half && cues.get(next).two() && cues.get(next).lastM > alongM) half = next;
            else next++;
        }
        skipTops();
        return next < cues.size() ? sound(alongM) : null;
    }

    /** The next cue when its turn is close enough from here. */
    private String sound(double hereM) {
        Cue ahead = ahead();
        // First finish the turn before, or the word is about the wrong corner.
        if (next > 0) {
            double before = cues.get(next - 1).lastM;
            // Never longer than half the piece between the two, or the word comes after its own turn.
            if (hereM < before + Math.min(CLEAR_M, (ahead.atM - before) / 2)) return null;
        }
        if (ahead.atM - hereM > leadM(next > 0 ? ahead.atM - cues.get(next - 1).lastM - WELL_PAST_M : Double.MAX_VALUE)) return null;
        toTurnM = ahead.atM - hereM;
        heard = cues.get(next++);
        return ahead.key;
    }

    /** What you chose, and earlier by what the phone runs behind, so that you hear it that far before the turn. */
    private double leadM(double roomM) {
        double chosen = Math.max(MIN_LEAD_M, Math.min(MAX_LEAD_M, speed * leadSec));
        double earlier = earlierM();
        // Most times you turn round before it, so on the hill it sounds again only when you are there.
        if (onHill() && next < saidOnHill) return earlier;
        return Math.max(chosen, Math.min(chosen + earlier, roomM));
    }

    private double earlierM() { return Math.min(MAX_EARLIER_M, STREET_M + speed * (PLACE_LATE_SEC + lateSec) + unsureM * UNSURE_SHARE); }

    /** The first piece of the line that ends at this distance or further on. */
    private int firstPiece(double fromM) {
        int low = 1;
        int high = x.length;
        while (low < high) {
            int middle = (low + high) / 2;
            if (along[middle] < fromM) low = middle + 1;
            else high = middle;
        }
        return low;
    }

    // The place on the line between two distances that fits best: close by, and near where you should be by now. With a
    // heading, pieces that run the other way do not count (a road you take there and back).
    private Match best(double px, double py, double from, double to, double expected, double weight, double maxPenalty, double heading, double limitDeg) {
        Match match = new Match();
        for (int i = firstPiece(from); i < x.length && along[i - 1] <= to; i++) {
            double length = along[i] - along[i - 1];
            if (length <= 0 || jump[i]) continue;
            double dx = x[i] - x[i - 1];
            double dy = y[i] - y[i - 1];
            if (!Double.isNaN(heading)) {
                if (turnDeg(i, heading) > limitDeg) continue;
            }
            double t = ((px - x[i - 1]) * dx + (py - y[i - 1]) * dy) / (length * length);
            t = Math.max(Math.max(0, (from - along[i - 1]) / length), Math.min(Math.min(1, (to - along[i - 1]) / length), t));
            double distance = Math.hypot(px - x[i - 1] - t * dx, py - y[i - 1] - t * dy);
            double at = along[i - 1] + t * length;
            double cost = distance + Math.min(maxPenalty, weight * Math.abs(at - expected));
            if (cost < match.cost) {
                match.cost = cost;
                match.distance = distance;
                match.alongM = at;
            }
        }
        return match;
    }
}
