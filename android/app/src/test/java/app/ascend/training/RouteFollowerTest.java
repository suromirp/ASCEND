package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Random;

import org.junit.Test;

// Runs over a made-up square of one kilometre in the sea, one place per second at 10 km/h.
public class RouteFollowerTest {
    private static final double LAT = 54;
    private static final double LON = 4;
    private static final double M_LAT = 1 / 111_195.0;
    private static final double M_LON = M_LAT / Math.cos(Math.toRadians(LAT));
    private static final double SPEED = 2.8;

    private static final double[][] SQUARE = {{0, 0}, {0, 1000}, {1000, 1000}, {1000, 0}, {0, 0}};
    private static final List<RouteFollower.Cue> RIGHTS = Arrays.asList(cue("right", 1000), cue("right", 2000), cue("right", 3000));

    private static RouteFollower.Cue cue(String key, double at) { return new RouteFollower.Cue(key, at, at); }

    private static RouteFollower follower(double[][] line, List<RouteFollower.Cue> cues, int... jumps) {
        double[] lat = new double[line.length];
        double[] lon = new double[line.length];
        for (int i = 0; i < line.length; i++) {
            lat[i] = LAT + line[i][1] * M_LAT;
            lon[i] = LON + line[i][0] * M_LON;
        }
        return new RouteFollower(lat, lon, cues, 8, jumps);
    }

    // One run: what was heard, and where along the way.
    private static final class Run {
        final RouteFollower follower;
        final List<String> heard = new ArrayList<>();
        final List<Double> atM = new ArrayList<>();
        long now;
        double noise;
        double accuracy = 8;
        double step = SPEED;
        boolean knowsSpeed = true;
        final Random random = new Random(7);

        Run(RouteFollower follower) { this.follower = follower; }

        void take(String sound) {
            if (sound == null) return;
            heard.add(sound);
            atM.add(follower.alongM());
        }

        Run stand(double x, double y, int seconds) {
            for (int i = 0; i < seconds; i++) place(x, y, 0, Double.NaN);
            return this;
        }

        Run to(double fromX, double fromY, double x, double y) {
            double length = Math.hypot(x - fromX, y - fromY);
            double bearing = (Math.toDegrees(Math.atan2(x - fromX, y - fromY)) + 360) % 360;
            for (double d = 0; d < length; d += step) place(fromX + (x - fromX) * d / length, fromY + (y - fromY) * d / length, step, bearing);
            return this;
        }

        Run along(double[]... corners) {
            for (int i = 1; i < corners.length; i++) to(corners[i - 1][0], corners[i - 1][1], corners[i][0], corners[i][1]);
            return this;
        }

        Run silence(int seconds) {
            for (int i = 0; i < seconds; i++) take(follower.tick(now += 1000));
            return this;
        }

        void place(double x, double y, double speed, double bearing) {
            now += 1000;
            double nx = x + random.nextGaussian() * noise;
            double ny = y + random.nextGaussian() * noise;
            take(follower.fix(LAT + ny * M_LAT, LON + nx * M_LON, accuracy, knowsSpeed ? speed : Double.NaN, knowsSpeed ? bearing : Double.NaN, now));
        }
    }

    // Halfway the first side to the right, and back on the square at its last side.
    private static final double[][] SHORTER = {{0, 0}, {0, 500}, {1000, 500}, {1000, 0}, {0, 0}};
    private static final List<RouteFollower.Cue> SHORTER_CUES = Arrays.asList(cue("right", 500), cue("right", 1500), cue("right", 2000));

    private static Run goOn(Run run, double sameM) {
        RouteFollower other = follower(SHORTER, SHORTER_CUES);
        other.goOnFrom(run.follower, sameM);
        Run next = new Run(other);
        next.now = run.now;
        return next;
    }

    @Test
    public void goesOnOnAnotherWayYouChoseBeforeTheCrossing() {
        Run run = goOn(new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 300), 500).to(0, 300, 0, 500).along(new double[] {0, 500}, new double[] {1000, 500}, new double[] {1000, 0}, new double[] {0, 0});
        assertEquals(Arrays.asList("right", "right", "right", "end"), run.heard);
        assertTrue(run.atM.get(0) > 440 && run.atM.get(0) < 490);
    }

    @Test
    public void aWayChosenJustPastItsCrossingIsFoundByThePlaces() {
        Run before = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 510).to(0, 510, 40, 500);
        Run run = goOn(before, 500).to(40, 500, 1000, 500).along(new double[] {1000, 500}, new double[] {1000, 0}, new double[] {0, 0});
        assertEquals(Arrays.asList("right", "right", "end"), run.heard);
    }

    @Test
    public void aWayChosenTooLateSaysThatYouAreNotOnIt() {
        for (double at : new double[] {515, 530, 560}) {
            Run before = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, at);
            Run run = goOn(before, 500).to(0, at, 0, 1000);
            assertEquals("chosen at " + at, Collections.singletonList("off"), run.heard);
        }
    }

    // Off the route a new line comes: as before up to where you left it, straight to where you are, and on from there.
    private static Run newRoute(Run run, double[][] line, List<RouteFollower.Cue> cues, double sameM, int jump) {
        RouteFollower other = follower(line, cues, jump);
        other.goOnFrom(run.follower, sameM);
        Run next = new Run(other);
        next.now = run.now;
        return next;
    }

    @Test
    public void offTheRouteItGoesOnOnANewOneFromWhereYouAre() {
        Run left = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 1060);
        assertEquals(Arrays.asList("right", "off"), left.heard);
        double[][] line = {{0, 0}, {0, 1000}, {0, 1060}, {0, 1200}, {500, 1200}, {500, 1000}, {1000, 1000}, {1000, 0}, {0, 0}};
        List<RouteFollower.Cue> cues = Arrays.asList(cue("right", 1200), cue("right", 1700), cue("left", 1900), cue("right", 2400), cue("right", 3400));
        Run next = newRoute(left, line, cues, left.follower.alongM(), 2);
        assertTrue(next.follower.isOff());
        next.along(new double[] {0, 1060}, new double[] {0, 1200}, new double[] {500, 1200}, new double[] {500, 1000}, new double[] {1000, 1000}, new double[] {1000, 0}, new double[] {0, 0});
        assertEquals(Arrays.asList("on", "right", "right", "left", "right", "right", "end"), next.heard);
    }

    @Test
    public void theNewRouteCanAskYouToTurnRoundFirst() {
        Run left = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 1060);
        double[][] line = {{0, 0}, {0, 1000}, {0, 1060}, {0, 1020}, {500, 1020}, {500, 1000}, {1000, 1000}, {1000, 0}, {0, 0}};
        Run next = newRoute(left, line, Arrays.asList(cue("right", 1100), cue("right", 1600), cue("left", 1620), cue("right", 2120), cue("right", 3120)), left.follower.alongM(), 2);
        next.to(0, 1060, 0, 1160);
        assertEquals("running on is not on it", Collections.emptyList(), next.heard);
        next.to(0, 1160, 0, 1020).to(0, 1020, 200, 1020);
        assertEquals("on", next.heard.get(0));
        assertFalse(next.follower.isOff());
        assertTrue(next.follower.alongM() > 1200);
    }

    @Test
    public void aRunThatNeverFoundItsRouteBeginsOnTheNewOne() {
        Run far = new Run(follower(SQUARE, RIGHTS)).to(1400, 700, 1300, 500);
        assertEquals(Collections.singletonList("off"), far.heard);
        double[][] line = {{0, 0}, {1300, 500}, {1000, 500}, {1000, 0}, {0, 0}};
        double gap = Math.hypot(1300, 500);
        Run next = newRoute(far, line, Arrays.asList(cue("left", gap + 300), cue("right", gap + 800)), 0, 1);
        next.along(new double[] {1300, 500}, new double[] {1000, 500}, new double[] {1000, 0}, new double[] {0, 0});
        assertEquals(Arrays.asList("on", "left", "right", "end"), next.heard);
    }

    // Running on, away from where the new route goes, is not being on it: silence would mean straight on.
    @Test
    public void standingWhereTheNewRouteBeginsIsNotBeingOnIt() {
        for (double[] to : new double[][] {{400, 1060}, {-400, 1060}, {346, 860}, {0, 660}}) {
            for (boolean found : new boolean[] {true, false}) {
                Run left = found ? new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 1060) : new Run(follower(new double[][] {{0, 0}, {500, -500}, {900, -900}}, Collections.emptyList())).to(0, 700, 0, 1060);
                double[][] line = {{0, 0}, {0, found ? 1000 : 100}, {0, 1060}, to, {to[0] + 300, to[1] + 300}, {2000, 0}};
                Run next = newRoute(left, line, Collections.emptyList(), found ? left.follower.alongM() : 0, 2);
                next.noise = 3;
                next.to(0, 1060, 0, 1300);
                assertEquals(Arrays.toString(to) + found, Collections.emptyList(), next.heard);
                assertTrue(next.follower.isOff());
            }
        }
    }

    @Test
    public void theNewRouteIsYoursOnceYouRunIt() {
        Run left = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 1060);
        Run next = newRoute(left, new double[][] {{0, 0}, {0, 1000}, {0, 1060}, {400, 1060}, {400, 2000}, {2000, 0}}, Collections.singletonList(cue("left", 1460)), left.follower.alongM(), 2);
        next.to(0, 1060, 400, 1060).to(400, 1060, 400, 1200);
        assertEquals(Arrays.asList("on", "left"), next.heard);
        assertTrue(next.atM.get(0) < 1110);
    }

    @Test
    public void aTurnJustAfterTheNewRouteBeganIsAtMostSaidJustPastIt() {
        for (double corner : new double[] {8, 15, 22, 26, 30, 45}) {
            for (double step : new double[] {1.4, SPEED}) {
                Run left = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 1060);
                Run next = newRoute(left, new double[][] {{0, 0}, {0, 1000}, {0, 1060}, {corner, 1060}, {corner, 2000}, {2000, 0}}, Collections.singletonList(cue("left", 1060 + corner)), left.follower.alongM(), 2);
                next.step = step;
                next.to(0, 1060, corner, 1060).to(corner, 1060, corner, 1200);
                assertTrue(next.heard.toString(), next.heard.contains("on"));
                int at = next.heard.indexOf("left");
                assertTrue(corner + " " + step + " " + next.atM, at < 0 || next.atM.get(at) <= 1060 + corner + 26);
            }
        }
    }

    @Test
    public void anUnsurePlaceDoesNotHideTheFirstTurnOfANewRoute() {
        int silent = 0;
        for (int seed = 0; seed < 100; seed++) {
            Run left = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 1060);
            Run next = newRoute(left, new double[][] {{0, 0}, {0, 1000}, {0, 1060}, {40, 1060}, {40, 2000}, {2000, 0}}, Collections.singletonList(cue("left", 1100)), left.follower.alongM(), 2);
            next.noise = 6;
            next.random.setSeed(seed);
            // Straight past the corner.
            next.to(0, 1060, 90, 1060);
            if (next.heard.contains("on") && !next.heard.contains("left") && !next.follower.isOff()) silent++;
        }
        assertTrue("silent " + silent, silent <= 15);
    }

    @Test
    public void walkingToTheStartInsteadOfTheNewRouteDoesNotEndTheRun() {
        for (double[] at : new double[][] {{-160, 0}, {0, -160}, {-110, -110}, {110, -110}}) {
            Run far = new Run(follower(SQUARE, RIGHTS)).stand(at[0], at[1], 70);
            double gap = Math.hypot(at[0], at[1]);
            double way = Math.hypot(at[0], at[1] - 250);
            Run next = newRoute(far, new double[][] {{0, 0}, at, {0, 250}, {0, 1000}, {1000, 1000}, {1000, 0}, {0, 0}}, Arrays.asList(cue("right", gap + way + 750), cue("right", gap + way + 1750), cue("right", gap + way + 2750)), 0, 1);
            next.to(at[0], at[1], 0, 0).along(SQUARE);
            assertEquals(Arrays.toString(at), Arrays.asList("right", "right", "right", "end"), next.heard.subList(Math.max(0, next.heard.size() - 4), next.heard.size()));
        }
    }

    @Test
    public void theWayToTheStartBeforeYouBeganIsFoundToo() {
        Run far = new Run(follower(SQUARE, RIGHTS)).to(-300, -200, -300, 40);
        assertEquals(Collections.singletonList("off"), far.heard);
        Run next = newRoute(far, new double[][] {{0, 0}, {-300, 40}, {-150, 40}, {0, 0}}, Collections.emptyList(), 0, 1);
        next.along(new double[] {-300, 40}, new double[] {-150, 40}, new double[] {0, 0});
        assertEquals(Arrays.asList("on", "end"), next.heard);
    }

    @Test
    public void theStraightPieceToWhereYouWereIsNoRoad() {
        Run left = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 1000).to(0, 1000, -300, 1200);
        double jump = Math.hypot(300, 200);
        Run next = newRoute(left, new double[][] {{0, 0}, {0, 1000}, {-300, 1200}, {-300, 1600}, {1000, 1600}, {1000, 0}, {0, 0}}, Collections.emptyList(), left.follower.alongM(), 2);
        assertTrue(jump > 300);
        // Round the block, and over it from the south to the north, and along it.
        next.to(-300, 1200, -500, 1000).to(-500, 1000, -150, 1000).to(-150, 1000, -150, 1200).to(-240, 1160, -30, 1020);
        assertEquals(Collections.emptyList(), next.heard);
        assertTrue(next.follower.isOff());
    }

    // Out over a road, a round at its end, and home over the same road.
    private static final double[][] STEM = {{0, 0}, {0, 1000}, {500, 1000}, {500, 1500}, {0, 1500}, {0, 1000}, {0, 0}};
    private static final List<RouteFollower.Cue> STEM_CUES = Arrays.asList(cue("right", 1000), cue("left", 1500), cue("left", 2000), cue("left", 2500));

    @Test
    public void turningRoundOnTheWayHomeIsNotTheWayOutOnceMore() {
        for (double noise : new double[] {0, 4}) {
            Run run = new Run(follower(STEM, STEM_CUES));
            run.noise = noise;
            run.along(new double[] {0, 0}, new double[] {0, 1000}, new double[] {500, 1000}, new double[] {500, 1500}, new double[] {0, 1500}, new double[] {0, 1000}, new double[] {0, 600});
            assertEquals(3400, run.follower.alongM(), 20);
            run.to(0, 600, 0, 900);
            assertTrue("the way home stays the way home", run.follower.alongM() > 3300);
            assertTrue(run.follower.isOff());
            run.to(0, 900, 0, 0);
            assertEquals(Arrays.asList("right", "left", "left", "left", "off", "on", "end"), run.heard);
        }
    }

    @Test
    public void onTheWayOutTurningRoundTwiceGoesOnWhereYouWere() {
        Run run = new Run(follower(STEM, STEM_CUES)).to(0, 0, 0, 600).to(0, 600, 0, 300).to(0, 300, 0, 900);
        assertEquals(900, run.follower.alongM(), 30);
        assertFalse(run.follower.isOff());
    }

    @Test
    public void aWordYouJustHeardIsNotSaidAgainOnTheOtherWay() {
        double[][] long2 = {{0, 0}, {0, 1000}, {700, 1000}, {700, 0}, {0, 0}};
        Run run = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 980);
        assertEquals(Collections.singletonList("right"), run.heard);
        RouteFollower other = follower(long2, Arrays.asList(cue("right", 1000), cue("right", 1700), cue("right", 2700)));
        other.goOnFrom(run.follower, 1000);
        Run next = new Run(other);
        next.now = run.now;
        next.to(0, 980, 0, 1000).along(new double[] {0, 1000}, new double[] {700, 1000}, new double[] {700, 0}, new double[] {0, 0});
        assertEquals(Arrays.asList("right", "right", "end"), next.heard);
    }

    @Test
    public void anotherWordForTheSamePlaceIsSaid() {
        double[][] left = {{0, 0}, {0, 1000}, {-700, 1000}, {-700, 0}, {0, 0}};
        Run run = new Run(follower(SQUARE, RIGHTS)).to(0, 0, 0, 980);
        RouteFollower other = follower(left, Arrays.asList(cue("left", 1000), cue("left", 1700), cue("left", 2700)));
        other.goOnFrom(run.follower, 1000);
        Run next = new Run(other);
        next.now = run.now;
        next.to(0, 980, 0, 1000);
        assertEquals(Collections.singletonList("left"), next.heard);
    }

    @Test
    public void saysEachTurnOnceJustBeforeItAndThenTheEnd() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(SQUARE);
        assertEquals(Arrays.asList("right", "right", "right", "end"), run.heard);
        for (int i = 0; i < 3; i++) assertEquals((i + 1) * 1000 - 34, run.atM.get(i), 3);
        assertTrue(run.follower.isDone());
        assertNull(run.follower.nextCue());
    }

    @Test
    public void staysTheSameWithANoisyPlaceAndWithoutASpeed() {
        for (int seed = 0; seed < 200; seed++) {
            Run run = new Run(follower(SQUARE, RIGHTS));
            run.random.setSeed(seed);
            run.noise = 6;
            run.knowsSpeed = seed % 2 == 0;
            run.along(SQUARE);
            assertEquals("seed " + seed, Arrays.asList("right", "right", "right", "end"), run.heard);
        }
    }

    @Test
    public void saysOffOnceAfterAWhileAndOnWhenYouAreBack() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 500}, new double[] {-150, 500}, new double[] {-150, 700}, new double[] {0, 700});
        assertEquals(Arrays.asList("off", "on"), run.heard);
        run.along(new double[] {0, 700}, new double[] {0, 1000}, new double[] {1000, 1000});
        assertEquals(Arrays.asList("off", "on", "right", "right"), run.heard);
    }

    @Test
    public void aShortStepAsideIsNoMistake() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 500}, new double[] {-45, 500}, new double[] {0, 500}, new double[] {0, 900});
        assertEquals(Collections.emptyList(), run.heard);
    }

    @Test
    public void missingATurnSaysOff() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 1200});
        assertEquals(Arrays.asList("right", "off"), run.heard);
        assertTrue(run.follower.isOff());
    }

    @Test
    public void runningOnPastATurnSaysOffSoon() {
        // A path 18 m beside the line, as around a roundabout: the place stays near the corner for a while.
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {-18, 0}, new double[] {-18, 960}, new double[] {-60, 1040}, new double[] {-120, 1080});
        assertEquals(Arrays.asList("right", "off"), run.heard);
        run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 1000}, new double[] {0, 1042});
        assertEquals("some 40 m past the turn", Arrays.asList("right", "off"), run.heard);
    }

    @Test
    public void atWalkingPaceAMissedTurnAndALostPlaceAreSaidToo() {
        Run run = new Run(follower(SQUARE, RIGHTS));
        run.step = 1.4;
        run.accuracy = 5;
        run.along(new double[] {0, 900}, new double[] {0, 1046});
        assertEquals("some 45 m past the turn", Arrays.asList("right", "off"), run.heard);
        for (int before = 20; before <= 200; before += 5) {
            run = new Run(follower(SQUARE, RIGHTS));
            run.step = 1.4;
            run.along(new double[] {0, 700}, new double[] {0, 1000 - before}).silence((int) (before / 1.4));
            assertFalse("gps gone " + before + " m before the turn", run.heard.isEmpty());
        }
    }

    @Test
    public void aWiderPathAroundTheCornerIsNotOff() {
        for (double wide = 2; wide <= 18; wide += 2) {
            Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {-wide, 0}, new double[] {-wide, 1000 + wide}, new double[] {900, 1000 + wide});
            assertEquals("wide " + wide, Collections.singletonList("right"), run.heard);
            run = new Run(follower(SQUARE, RIGHTS));
            run.step = 1.4;
            run.accuracy = 5;
            run.along(new double[] {-wide, 0}, new double[] {-wide, 1000 + wide}, new double[] {900, 1000 + wide});
            assertEquals("walking, wide " + wide, Collections.singletonList("right"), run.heard);
        }
    }

    @Test
    public void aRoundaboutBehindYouIsNotSaidAgain() {
        for (double back = 4; back <= 40; back += 4) {
            Run run = new Run(follower(SQUARE, Arrays.asList(new RouteFollower.Cue("roundRight", 500, 560), cue("right", 1000))));
            run.along(new double[] {-150, 300}, new double[] {-150, 500 + back + 20}, new double[] {0, 500 + back + 20}, new double[] {0, 900});
            assertFalse("back " + back + " " + run.heard, run.heard.contains("roundRight"));
        }
    }

    @Test
    public void comingHomeWithoutPlacesOnTheLastStretchIsTheEnd() {
        List<RouteFollower.Cue> cues = Arrays.asList(cue("right", 20), cue("right", 1000), cue("right", 2000), cue("right", 3000));
        Run run = new Run(follower(SQUARE, cues)).along(new double[] {0, 0}, new double[] {0, 1000}, new double[] {1000, 1000}, new double[] {1000, 0}, new double[] {600, 0});
        int before = run.heard.size();
        // Off the route, gps gone, and back on the last metres.
        run.along(new double[] {600, 0}, new double[] {600, -70}, new double[] {500, -70}).silence(200).along(new double[] {25, -30}, new double[] {22, 0}, new double[] {0, 0});
        assertFalse(run.heard.subList(before, run.heard.size()).toString(), run.heard.subList(before, run.heard.size()).contains("right"));
        assertEquals("end", run.heard.get(run.heard.size() - 1));
    }

    @Test
    public void theLoopTheOtherWayRoundIsSaidSoon() {
        for (boolean knows : new boolean[] {true, false}) {
            Run run = new Run(follower(SQUARE, RIGHTS));
            run.knowsSpeed = knows;
            run.along(new double[] {0, 0}, new double[] {90, 0});
            assertEquals(Collections.singletonList("wrongWay"), run.heard);
            assertTrue(run.follower.isBackwards());
            // The start is what lies behind you, and nothing of the loop is done.
            assertEquals(90, run.follower.homeM(), 15);
            assertEquals(0, run.follower.alongM(), 5);
            run.along(new double[] {90, 0}, new double[] {1000, 0}, new double[] {1000, 1000});
            assertEquals(Collections.singletonList("wrongWay"), run.heard);
            assertEquals(0, run.follower.alongM(), 5);
        }
    }

    @Test
    public void aWrongDirectionOfThePhoneDoesNotPutYouAtTheEnd() {
        Run run = new Run(follower(SQUARE, RIGHTS));
        for (double x = 0; x < 800; x += SPEED) {
            run.place(x, 0, SPEED, 270);
            assertTrue("at " + x, run.follower.alongM() < 40);
        }
        assertEquals(Collections.singletonList("wrongWay"), run.heard);
    }

    @Test
    public void turnedRoundYouBeginAtTheStartAndTheLoopEndsOnce() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {300, 0}, new double[] {40, 0});
        // On your way back to the start this is not the end of the loop.
        assertEquals(Collections.singletonList("wrongWay"), run.heard);
        assertEquals(40, run.follower.homeM(), 10);
        run.along(new double[] {40, 0}, new double[] {0, 0}, new double[] {0, 1000}, new double[] {1000, 1000}, new double[] {1000, 0}, new double[] {0, 0});
        assertEquals(Arrays.asList("wrongWay", "on", "right", "right", "right", "end"), run.heard);
    }

    @Test
    public void turnedRoundAfterALongWayYouRunTheRestToTheEnd() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {1000, 0}, new double[] {1000, 800}, new double[] {1000, 0}, new double[] {0, 0});
        assertEquals(Arrays.asList("wrongWay", "on", "right", "end"), run.heard);
    }

    @Test
    public void aRoadYouTakeThereAndBackIsNeverTheWrongWay() {
        double[][] thereAndBack = {{0, 0}, {0, 300}, {500, 300}, {500, 900}, {0, 900}, {0, 300}, {0, 0}};
        for (double noise = 0; noise <= 8; noise += 4) {
            Run run = new Run(follower(thereAndBack, Collections.emptyList()));
            run.noise = noise;
            run.along(thereAndBack);
            assertEquals("noise " + noise, Collections.singletonList("end"), run.heard);
        }
        // After the shared piece the loop itself the wrong way round.
        Run run = new Run(follower(thereAndBack, Collections.emptyList())).along(new double[] {0, 0}, new double[] {0, 420});
        assertEquals(Collections.singletonList("wrongWay"), run.heard);
        assertTrue(Double.isNaN(run.follower.homeM()));
    }

    @Test
    public void homeOverTheSharedPieceAfterTheWholeLoopTheWrongWayIsTheEnd() {
        double[][] stem = {{0, 0}, {0, 300}, {500, 300}, {500, 900}, {0, 900}, {0, 300}, {0, 0}};
        Run run = new Run(follower(stem, Collections.emptyList()));
        run.noise = 3;
        run.along(new double[] {0, 0}, new double[] {0, 900}, new double[] {500, 900}, new double[] {500, 300}, new double[] {0, 300}, new double[] {0, 0});
        assertEquals("wrongWay", run.heard.get(0));
        assertEquals("on", run.heard.get(1));
        assertEquals("end", run.heard.get(run.heard.size() - 1));
    }

    @Test
    public void unsurePlacesBesideTheLineBringYouBackAfterTheWrongWay() {
        for (int seed = 0; seed < 50; seed++) {
            Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {300, 0}, new double[] {0, 0});
            run.random.setSeed(seed);
            run.accuracy = 35;
            run.noise = 3;
            run.along(new double[] {-28, 0}, new double[] {-28, 1028}, new double[] {1000, 1028});
            assertEquals("seed " + seed, Arrays.asList("wrongWay", "on", "right"), run.heard.subList(0, 3));
            assertTrue("seed " + seed, run.atM.get(2) < 1000);
        }
    }

    @Test
    public void anotherWayChosenWhileRunningBackwardsKeepsTheEndAway() {
        for (int wrong : new int[] {90, 300, 600}) {
            Run run = goOn(new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {wrong, 0}), 500);
            assertTrue("after " + wrong, run.follower.isBackwards());
            run.along(new double[] {wrong, 0}, new double[] {0, 0}, new double[] {0, 500}, new double[] {1000, 500}, new double[] {1000, 0}, new double[] {0, 0});
            assertEquals("after " + wrong, Arrays.asList("on", "right", "right", "right", "end"), run.heard);
        }
    }

    @Test
    public void walkingToTheStartAlongTheFirstPieceIsNotTheWrongWay() {
        double[] lat = {LAT, LAT + 1000 * M_LAT, LAT + 1000 * M_LAT};
        double[] lon = {LON, LON, LON + 1000 * M_LON};
        Run run = new Run(new RouteFollower(lat, lon, Collections.emptyList(), 8));
        run.step = 1.4;
        run.along(new double[] {0, 200}, new double[] {0, 0}, new double[] {0, 300});
        assertFalse(run.heard.toString(), run.heard.contains("wrongWay"));
    }

    @Test
    public void aCutCornerGoesOnWithoutASound() {
        // Over the grass from 940 m to 60 m past the corner.
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 940}, new double[] {60, 1000}, new double[] {1000, 1000});
        assertEquals("right", run.heard.get(run.heard.size() - 1));
        assertFalse(run.heard.contains("off"));
        assertEquals(1965, run.atM.get(run.atM.size() - 1), 4);
    }

    @Test
    public void knowsTheWayBackFromTheWayOutOnTheSameRoad() {
        double[][] line = {{0, 0}, {0, 800}, {0, 0.01}};
        List<RouteFollower.Cue> cues = Arrays.asList(cue("around", 800), cue("left", 1200));
        Run run = new Run(follower(line, cues));
        run.noise = 4;
        run.along(line);
        assertEquals(Arrays.asList("around", "left", "end"), run.heard);
        assertEquals(1173, run.atM.get(1), 8);
    }

    @Test
    public void joinedTurnsAreFinishedBeforeTheNextCue() {
        double[][] line = {{0, 0}, {0, 300}, {25, 300}, {25, 335}, {400, 335}};
        List<RouteFollower.Cue> cues = Arrays.asList(new RouteFollower.Cue("right-left", 300, 325), cue("right", 360));
        Run run = new Run(follower(line, cues)).along(line);
        assertEquals(Arrays.asList("right-left", "right", "end"), run.heard);
        assertTrue(run.atM.get(1) >= 325);
    }

    @Test
    public void startingAtTheFinishOfALoopIsTheBeginning() {
        Run run = new Run(follower(SQUARE, RIGHTS)).stand(20, 0, 30);
        assertEquals(Collections.emptyList(), run.heard);
        assertEquals(0, run.follower.alongM(), 1);
    }

    @Test
    public void saysOffOnceWhenYouNeverReachTheStart() {
        Run run = new Run(follower(SQUARE, RIGHTS)).stand(-300, -300, 200);
        assertEquals(Collections.singletonList("off"), run.heard);
        run.along(new double[] {-300, -300}, new double[] {0, 0}, new double[] {0, 300});
        assertEquals(Arrays.asList("off", "on"), run.heard);
    }

    @Test
    public void saysOnceThatThePlaceIsGoneAndGoesOnAfterwards() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 900}).silence(60);
        assertEquals(Collections.singletonList("lost"), run.heard);
        assertTrue(run.follower.isLost());
        run.along(new double[] {0, 940}, new double[] {0, 1000});
        assertEquals(Arrays.asList("lost", "right"), run.heard);
    }

    @Test
    public void aLossOnALongStraightPieceIsSaidOnlyWhenATurnComesNear() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 700}).silence(80);
        assertEquals(Collections.emptyList(), run.heard);
        assertTrue(run.follower.isLost());
        run.silence(10);
        assertEquals(Collections.singletonList("lost"), run.heard);
        // Never longer than two minutes, however far the next turn is.
        run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 100}).silence(119);
        assertEquals(Collections.emptyList(), run.heard);
        assertEquals(Collections.singletonList("lost"), run.silence(3).heard);
    }

    @Test
    public void aTurnSoundsInTimeWhenThePlacesComeInFits() {
        for (int gap = 2; gap <= 9; gap++) {
            Run run = new Run(follower(SQUARE, RIGHTS));
            double soundedM = Double.NaN;
            for (int sec = 0; sec * SPEED < 1000; sec++) {
                int before = run.heard.size();
                if (sec % gap == 0) run.place(0, sec * SPEED, SPEED, 0);
                else run.silence(1);
                if (run.heard.size() > before) soundedM = 1000 - sec * SPEED;
            }
            assertEquals("gap " + gap, Collections.singletonList("right"), run.heard);
            assertEquals("gap " + gap, 34, soundedM, 6);
        }
    }

    @Test
    public void aRoundaboutSoundsAheadOfItAndAtTheExit() {
        // The exit 50 m further; a straight one of 80 m does not hold up the turn behind it.
        Run run = new Run(follower(SQUARE, Arrays.asList(cue("roundLeft", 400), cue("exitLeft", 450), new RouteFollower.Cue("roundStraight", 700, 780), cue("right", 1000))));
        run.accuracy = 10;
        run.along(new double[] {0, 0}, new double[] {0, 990});
        assertEquals(Arrays.asList("roundLeft", "exitLeft", "roundStraight", "right"), run.heard);
        assertEquals(370, run.atM.get(0), 12);
        assertTrue("after the first bend, before the exit: " + run.atM.get(1), run.atM.get(1) > 405 && run.atM.get(1) < 440);
    }

    @Test
    public void standingStillWithoutPlacesDoesNotBringTheTurnCloser() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 950}).stand(0, 950, 3).silence(15);
        assertEquals(Collections.emptyList(), run.heard);
    }

    @Test
    public void anUnsureOrLatePlaceSoundsEarlier() {
        Run run = new Run(follower(SQUARE, RIGHTS));
        run.accuracy = 25;
        run.follower.late(2);
        run.along(new double[] {0, 0}, new double[] {0, 1000});
        assertEquals(1000 - 48, run.atM.get(0), 3);
    }

    @Test
    public void aVaguePlaceCountsAsNone() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 900});
        run.accuracy = 80;
        run.stand(300, 900, 25);
        assertEquals(Collections.singletonList("lost"), run.heard);
        assertFalse(run.follower.isOff());
    }

    @Test
    public void goingBackToTheStartIsNoEnd() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 150}, new double[] {0, 0});
        assertFalse(run.follower.isDone());
        assertEquals(Collections.singletonList("wrongWay"), run.heard);
        run.along(SQUARE);
        assertEquals(Arrays.asList("wrongWay", "on", "right", "right", "right", "end"), run.heard);
    }

    @Test
    public void walkingTheOtherWayRoundStaysOff() {
        Run run = new Run(follower(SQUARE, RIGHTS));
        run.step = 1.4;
        run.along(new double[] {0, 0}, new double[] {1000, 0}, new double[] {1000, 1000}, new double[] {0, 1000}, new double[] {0, 0});
        assertEquals(Collections.singletonList("wrongWay"), run.heard);
    }

    @Test
    public void walkingGivesTheSameCues() {
        Run run = new Run(follower(SQUARE, RIGHTS));
        run.step = 1.4;
        run.along(SQUARE);
        assertEquals(Arrays.asList("right", "right", "right", "end"), run.heard);
    }

    @Test
    public void standingStillJustBeforeTheEndIsTheEnd() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 1000}, new double[] {1000, 1000}, new double[] {1000, 0}, new double[] {25, 0});
        assertFalse(run.follower.isDone());
        run.stand(25, 0, 25);
        assertEquals("end", run.heard.get(run.heard.size() - 1));
    }

    @Test
    public void knowsHowLongYouStandStill() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 100}).stand(0, 100, 600);
        // The smoothed place arrives a little later than you do.
        assertTrue(run.follower.stillMs(run.now) >= 540_000);
        assertEquals(Collections.emptyList(), run.heard);
    }

    // Two squares of 600 m around that share the start.
    private static final double[][] EIGHT = {{0, 0}, {0, 150}, {150, 150}, {150, 0}, {0, 0}, {-150, 0}, {-150, -150}, {0, -150}, {0, 0}};

    @Test
    public void aFigureEightIsRunFromTheStartToTheEnd() {
        for (int seed = 0; seed < 200; seed++) {
            Run run = new Run(follower(EIGHT, Collections.singletonList(cue("left", 750))));
            run.random.setSeed(seed);
            run.noise = 6;
            run.along(EIGHT);
            assertEquals("seed " + seed, Arrays.asList("left", "end"), run.heard);
        }
    }

    @Test
    public void aRestBesideTheStartHalfwayAFigureEightIsNoEnd() {
        for (int seed = 0; seed < 100; seed++) {
            Run run = new Run(follower(EIGHT, Collections.emptyList()));
            run.random.setSeed(seed);
            run.noise = 6;
            run.along(new double[] {0, 0}, new double[] {0, 150}, new double[] {150, 150}, new double[] {150, 0}, new double[] {0, 0}, new double[] {32, -32});
            run.stand(32, -32, 100).to(32, -32, 0, 0).to(0, 0, -100, 0);
            assertFalse("seed " + seed, run.follower.isDone());
        }
    }

    @Test
    public void standingForHoursIsSeenAndStaysQuiet() {
        for (double beside : new double[] {0, 20, 35}) {
            Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 500});
            run.noise = 12;
            run.stand(-beside, 500, 3 * 3600);
            assertTrue("beside " + beside, run.follower.stillMs(run.now) > 2 * 3_600_000L);
            assertTrue("beside " + beside + run.heard, run.heard.size() <= 4);
        }
    }

    @Test
    public void aCueDoesNotSoundAgainAfterAShortStepAside() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 982}, new double[] {-45, 982}, new double[] {0, 982}, new double[] {0, 1000}, new double[] {500, 1000});
        assertEquals(Collections.singletonList("right"), run.heard);
    }

    @Test
    public void knowsHowLongYouAreAway() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 100});
        assertEquals(0, run.follower.awayMs(run.now));
        run.stand(-300, 100, 90);
        assertEquals(90_000, run.follower.awayMs(run.now));
    }

    @Test
    public void theTurnYouHeardStaysTheNextOneUntilYouArePastIt() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 990});
        assertEquals(Collections.singletonList("right"), run.heard);
        assertEquals(1000, run.follower.nextCue().atM, 0);
        run.along(new double[] {0, 990}, new double[] {0, 1000}, new double[] {20, 1000});
        assertEquals(2000, run.follower.nextCue().atM, 0);
    }

    @Test
    public void aSecondLossOfThePlaceIsSaidLater() {
        Run run = new Run(follower(SQUARE, RIGHTS)).along(new double[] {0, 0}, new double[] {0, 900}).silence(30).stand(0, 900, 2).silence(60);
        assertEquals(Collections.singletonList("lost"), run.heard);
        run.silence(120);
        assertEquals(Arrays.asList("lost", "lost"), run.heard);
        assertEquals(2, run.silence(1800).heard.size());
    }

    @Test
    public void upAndDownOneHillIsNotStandingStill() {
        double[][] hill = new double[31][];
        for (int i = 0; i < hill.length; i++) hill[i] = new double[] {0, i % 2 == 0 ? 0 : 100};
        Run run = new Run(follower(hill, Collections.emptyList()));
        run.noise = 4;
        run.step = 1.4;
        for (int i = 1; i < hill.length; i++) {
            run.along(hill[i - 1], hill[i]);
            assertTrue("piece " + i, run.follower.stillMs(run.now) < 5 * 60_000);
        }
    }

    @Test
    public void backBetweenTwoTurnsYouStillHearTheSecond() {
        RouteFollower.Cue both = new RouteFollower.Cue("right-left", 500, 528);
        double[][] line = {{0, 0}, {0, 500}, {28, 500}, {28, 1000}};
        Run run = new Run(follower(line, Collections.singletonList(both))).along(new double[] {0, 0}, new double[] {0, 400});
        run.stand(-80, 440, 15).stand(12, 500, 5).to(12, 500, 28, 500).to(28, 500, 28, 700);
        assertEquals(Arrays.asList("off", "on", "left"), run.heard);
    }

    @Test
    public void theNextTurnWaitsUntilYouAreClearlyPastTheOneBefore() {
        double[][] line = {{0, 0}, {0, 500}, {48, 500}, {48, 1000}};
        for (int seed = 0; seed < 300; seed++) {
            Run run = new Run(follower(line, Arrays.asList(cue("right", 500), cue("left", 548))));
            run.random.setSeed(seed);
            run.noise = 4;
            run.step = seed % 2 == 0 ? 3.5 : 2.8;
            run.along(line[0], line[1]);
            // A traffic light at the corner.
            if (seed % 3 == 0) run.stand(0, 500, 15);
            assertEquals("seed " + seed, Collections.singletonList("right"), run.heard);
            run.along(line[1], line[2], line[3]);
            assertEquals("seed " + seed, Arrays.asList("right", "left", "end"), run.heard);
        }
    }

    @Test
    public void backBeforeTwoTurnsYouHearBothAgain() {
        RouteFollower.Cue both = new RouteFollower.Cue("right-left", 500, 528);
        double[][] line = {{0, 0}, {0, 500}, {28, 500}, {28, 1000}};
        Run run = new Run(follower(line, Collections.singletonList(both))).along(new double[] {0, 0}, new double[] {0, 400});
        run.stand(-80, 440, 15).stand(12, 500, 5).stand(12, 420, 15).along(new double[] {0, 300}, new double[] {0, 500}, new double[] {28, 500}, new double[] {28, 700});
        assertEquals(Arrays.asList("right-left"), run.heard.subList(run.heard.size() - 1, run.heard.size()));
    }

    @Test
    public void betweenTwoJoinedTurnsTheScreenShowsTheSecond() {
        double[][] line = {{0, 0}, {0, 500}, {40, 500}, {40, 1000}};
        Run run = new Run(follower(line, Collections.singletonList(new RouteFollower.Cue("right-left", 500, 540)))).along(line[0], line[1]);
        assertEquals("right-left", run.follower.nextCue().key);
        run.along(line[1], new double[] {20, 500});
        assertEquals("left", run.follower.nextCue().key);
        assertEquals(540, run.follower.nextCue().atM, 0);
    }

    @Test
    public void aLossAfterACueIsSaidAtOnce() {
        Run run = new Run(follower(SQUARE, Arrays.asList(cue("right", 1000), cue("left", 1080)))).along(new double[] {0, 0}, new double[] {0, 900}).silence(25).along(new double[] {0, 940}, new double[] {0, 990}).silence(25);
        assertEquals(Arrays.asList("lost", "right", "lost"), run.heard);
    }

    @Test
    public void aTurnInTheFirstMetresIsSaidWhileYouStandThere() {
        double[][] line = {{0, 0}, {0, 5}, {600, 5}};
        for (int seed = 0; seed < 200; seed++) {
            Run run = new Run(follower(line, Collections.singletonList(cue("right", 5))));
            run.random.setSeed(seed);
            run.noise = 5;
            run.stand(0, 0, 20);
            assertEquals("seed " + seed, Collections.singletonList("right"), run.heard);
        }
    }

    @Test
    public void crossingALaterPieceWhileOffIsNotBack() {
        // Straight on at 400 m, over a piece that comes back 1500 m later.
        double[][] line = {{0, 0}, {0, 400}, {600, 400}, {600, 600}, {-600, 600}};
        Run run = new Run(follower(line, Arrays.asList(cue("right", 400), cue("left", 1000), cue("left", 1200)))).along(new double[] {0, 0}, new double[] {0, 900});
        assertEquals(Arrays.asList("right", "off"), run.heard);
    }

    @Test
    public void aThirdTurnCloseByIsStillSaidBeforeIt() {
        for (int gap : new int[] {8, 12, 15, 20}) {
            double[][] line = {{0, 0}, {0, 300}, {20, 300}, {20, 300 + gap}, {400, 300 + gap}};
            Run run = new Run(follower(line, Arrays.asList(new RouteFollower.Cue("right-left", 300, 320), cue("right", 320 + gap))));
            run.step = 3.5;
            run.along(line);
            assertEquals("gap " + gap, Arrays.asList("right-left", "right", "end"), run.heard);
            assertTrue("gap " + gap + " at " + run.atM.get(1), run.atM.get(1) < 320 + gap);
        }
    }

    @Test
    public void aTurnYouTookOnTheWayBackDoesNotSoundAgain() {
        for (double noise : new double[] {3, 6, 8}) {
            int again = 0;
            for (int seed = 0; seed < 300; seed++) {
                Run run = new Run(follower(SQUARE, RIGHTS));
                run.random.setSeed(seed);
                run.noise = noise;
                run.along(new double[] {0, 0}, new double[] {0, 1150}, new double[] {0, 1000}, new double[] {300, 1000});
                assertEquals("seed " + seed + run.heard + noise, "on", run.heard.get(2));
                if (run.heard.size() > 3) again++;
            }
            // It was a quarter of the runs at 6 m. The rest is the price of never being silent before a turn.
            assertTrue("noise " + noise + ": " + again, again <= 24);
        }
    }

    @Test
    public void comingBackAcrossTheRouteJustBeforeATurnIsNotSilent() {
        double[][] line = {{0, 0}, {0, 400}, {600, 400}, {600, 0}};
        for (double noise : new double[] {0, 3, 4, 8}) {
            int silent = 0;
            for (int seed = 0; seed < 1000; seed++) {
                double before = new double[] {15, 20, 25, 30, 40}[seed % 5];
                Run run = new Run(follower(line, Arrays.asList(cue("right", 400), cue("right", 1000))));
                run.random.setSeed(seed);
                run.noise = noise;
                // Beside the route to the west, then across it the way the route goes after the turn.
                run.along(new double[] {0, 0}, new double[] {0, 200}, new double[] {-120, 200}, new double[] {-120, 400 - before}, new double[] {0, 400 - before});
                run.along(new double[] {0, 400 - before}, new double[] {0, 400}, new double[] {200, 400});
                if (!run.heard.subList(run.heard.lastIndexOf("on") + 1, run.heard.size()).contains("right")) silent++;
            }
            // At 8 m the place itself lies past the corner now and then.
            assertTrue("noise " + noise + ": " + silent, silent <= (noise < 8 ? 0 : 40));
        }
    }
}
