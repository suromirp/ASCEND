package app.ascend.training;

import java.util.ArrayList;
import java.util.List;

// Where you are on the route and which sound belongs to it (src/engine/route/turns makes the line and the cues). Pure
// calculation without Android, so it is tested without a phone (RouteFollowerTest). Silence means straight on.
final class RouteFollower {
    static final String OFF = "off";
    static final String ON = "on";
    static final String LOST = "lost";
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

    RouteFollower(double[] lat, double[] lon, List<Cue> cues, double leadSec) {
        if (lat.length < 2 || lat.length != lon.length) throw new IllegalArgumentException("line");
        lat0 = lat[0];
        lon0 = lon[0];
        kx = 111_195 * Math.cos(Math.toRadians(lat0));
        x = new double[lat.length];
        y = new double[lat.length];
        along = new double[lat.length];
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

    double totalM() { return along[along.length - 1]; }
    double alongM() { return alongM; }
    boolean isMatched() { return matched; }
    boolean isOff() { return off && !offUnsaid; }
    boolean isLost() { return lost; }
    boolean isDone() { return done; }
    /** How far the turn of the last sound still is; NaN when that sound was not about a turn. */
    double toTurnM() { return toTurnM; }

    /** The turn you still have to take, or null. What you just heard stays until you are past it. */
    Cue nextCue() {
        for (int i = 0; i < cues.size(); i++) {
            Cue cue = cues.get(i);
            // Passed before you came onto the route: not yours any more.
            boolean behind = i < next && cue != heard;
            if (cue.lastM + (behind ? 0 : CLEAR_M) <= alongM) continue;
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
        return next < cues.size() ? sound(alongM + speed * since / 1000.0) : null;
    }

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
                wrongWaySinceMs = -1;
                if (awaySinceMs < 0) awaySinceMs = nowMs;
                off = true;
                return OFF;
            }
            if (here.distance <= limit) {
                double from = alongM;
                alongM = Math.max(alongM, here.alongM);
                if (Double.isNaN(speedMs) && dt > 0) speed = 0.7 * speed + 0.3 * (alongM - from) / dt;
                onRoute(nowMs);
                return nearEnd() && nowMs - progressMs >= NEAR_END_MS ? finish() : cue();
            }
            if (awaySinceMs < 0) awaySinceMs = nowMs;
        }
        if (back(px, py, heading, accuracyM)) {
            boolean said = isOff();
            off = false;
            offUnsaid = false;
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
            off = true;
            offUnsaid = false;
            return OFF;
        }
        return null;
    }

    private String first(double px, double py, double heading, double limit, long nowMs) {
        double last = totalM() > 2 * NOT_THE_END_M ? totalM() - NOT_THE_END_M : totalM() / 2;
        Match start = best(px, py, 0, Math.min(last, START_M), 0, 0.01, 30, heading, OTHER_WAY_DEG);
        if (start.distance > limit) start = best(px, py, 0, last, 0, 0.01, 30, heading, OTHER_WAY_DEG);
        if (start.distance <= limit) {
            boolean said = off;
            matched = true;
            off = false;
            alongM = start.alongM;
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
        if (Math.abs(alongM - stillAlongM) > ROUTE_ON_M) {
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
        double close = Math.max(BACK_M, accuracyM);
        Match found = best(px, py, alongM - (off ? SKIP_M : 20), Math.min(reachM(), alongM + SKIP_M), alongM, 0.02, 30, heading, OTHER_WAY_DEG);
        if (off && found.distance > close) found = best(px, py, 0, reachM(), alongM, 0.02, 30, heading, ALONG_DEG);
        if (found.distance > close || comesTowards(found.alongM, heading)) {
            backFixes = 0;
            return false;
        }
        backFixes = backFixes > 0 && Math.abs(found.alongM - backAtM) <= SAME_SPOT_M ? backFixes + 1 : 1;
        backAtM = found.alongM;
        if (backFixes < BACK_FIXES) return false;
        alongM = found.alongM;
        return true;
    }

    // At a corner one of the two pieces lies across your heading even when you run the loop the wrong way round.
    private boolean comesTowards(double atM, double heading) {
        if (Double.isNaN(heading)) return false;
        for (int i = 1; i < x.length; i++) {
            if (along[i] > along[i - 1] && along[i] >= atM - CORNER_M && along[i - 1] <= atM + CORNER_M && turnDeg(i, heading) > TOWARDS_DEG) return true;
        }
        return false;
    }

    private double turnDeg(int i, double heading) {
        double piece = Math.toDegrees(Math.atan2(x[i] - x[i - 1], y[i] - y[i - 1]));
        return Math.abs(((piece - heading) % 360 + 540) % 360 - 180);
    }

    private String cue() {
        if (alongM >= totalM() - END_M) return finish();
        if (holdUntilMs > 0) {
            if (lastFixMs < holdUntilMs) return null;
            holdUntilMs = 0;
            skipPassed(0, PAST_M);
        }
        while (next < cues.size() && ahead().atM < alongM - LATE_M) {
            if (next != half && cues.get(next).two() && cues.get(next).lastM > alongM) half = next;
            else next++;
        }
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
        double earlier = Math.min(MAX_EARLIER_M, STREET_M + speed * (PLACE_LATE_SEC + lateSec) + unsureM * UNSURE_SHARE);
        return Math.max(chosen, Math.min(chosen + earlier, roomM));
    }

    // The place on the line between two distances that fits best: close by, and near where you should be by now. With a
    // heading, pieces that run the other way do not count (a road you take there and back).
    private Match best(double px, double py, double from, double to, double expected, double weight, double maxPenalty, double heading, double limitDeg) {
        Match match = new Match();
        for (int i = 1; i < x.length; i++) {
            if (along[i] < from || along[i - 1] > to) continue;
            double length = along[i] - along[i - 1];
            if (length <= 0) continue;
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
