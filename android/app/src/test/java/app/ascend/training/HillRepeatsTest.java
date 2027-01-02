package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Random;

import org.junit.Test;

// Hill repeats on a made-up hill in the sea: the training says how often you go up, and the route rarely draws it just so.
public class HillRepeatsTest {
    private static final double LAT = 54;
    private static final double LON = 4;
    private static final double M_LAT = 1 / 111_195.0;
    private static final double M_LON = M_LAT / Math.cos(Math.toRadians(LAT));
    private static final double UP_M = 168;
    private static final List<String> HOME = Arrays.asList("left", "right", "end");

    private static RouteFollower.Cue cue(String key, double at) { return new RouteFollower.Cue(key, at, at); }

    private static RouteFollower follower(List<double[]> line, List<RouteFollower.Cue> cues) {
        double[] lat = new double[line.size()];
        double[] lon = new double[line.size()];
        for (int i = 0; i < lat.length; i++) {
            lat[i] = LAT + line.get(i)[1] * M_LAT;
            lon[i] = LON + line.get(i)[0] * M_LON;
        }
        return new RouteFollower(lat, lon, cues, 8);
    }

    /** 400 m east, a turn, 600 m north to the foot, the hill so often, and the same way home. */
    private static RouteFollower drawn(double hillM, int times) {
        List<double[]> line = new ArrayList<>(Arrays.asList(new double[] {0, 0}, new double[] {400, 0}, new double[] {400, 600}));
        List<RouteFollower.Cue> cues = new ArrayList<>(Collections.singletonList(cue("left", 400)));
        for (int i = 0; i < times; i++) {
            line.add(new double[] {400, 600 + hillM});
            line.add(new double[] {400, 600});
            cues.add(cue("around", 1000 + (2 * i + 1) * hillM));
            if (i < times - 1) cues.add(cue("around", 1000 + (2 * i + 2) * hillM));
        }
        line.add(new double[] {400, 0});
        line.add(new double[] {0, 0});
        cues.add(cue("right", 1600 + 2 * times * hillM));
        return follower(line, cues);
    }

    /** A round loop that goes up the hill once and on over the top, with the first turn `afterM` past where you turn round. */
    private static RouteFollower round(double afterM) {
        double top = 600 + UP_M + afterM;
        return follower(Arrays.asList(new double[] {0, 0}, new double[] {400, 0}, new double[] {400, top}, new double[] {0, top}, new double[] {0, 0}),
            Arrays.asList(cue("left", 400), cue("left", 400 + top), cue("left", 800 + top)));
    }

    private static final class Run {
        final RouteFollower follower;
        final List<String> heard = new ArrayList<>();
        final Random random = new Random(7);
        final double noise;
        boolean knowsWay = true;
        long now;
        double x;
        double y;

        Run(RouteFollower follower, double noise) {
            this.follower = follower;
            this.noise = noise;
        }

        Run to(double toX, double toY, double speed) {
            double fromX = x;
            double fromY = y;
            double length = Math.hypot(toX - fromX, toY - fromY);
            double way = (Math.toDegrees(Math.atan2(toX - fromX, toY - fromY)) + 360) % 360;
            for (double d = speed; d < length + speed; d += speed) {
                x = fromX + (toX - fromX) * Math.min(1, d / length);
                y = fromY + (toY - fromY) * Math.min(1, d / length);
                now += 1000;
                String sound = follower.fix(LAT + (y + random.nextGaussian() * noise) * M_LAT, LON + (x + random.nextGaussian() * noise) * M_LON,
                    Math.max(5, noise * 1.5), knowsWay ? speed : Double.NaN, knowsWay ? way : Double.NaN, now);
                if (sound != null) heard.add(sound);
            }
            return this;
        }

        Run toFoot() { return to(400, 0, 2.6).to(400, 600, 2.6); }

        /** Up for a minute and back, `pastM` further than the foot. */
        Run repeats(int times, double pastM) {
            follower.hill(true);
            for (int i = 0; i < times; i++) to(400, 600 + UP_M, 2.8).to(400, 600 - pastM, 1.4);
            return this;
        }

        Run done() {
            follower.hill(false);
            return this;
        }

        Run home() { return to(400, 0, 2.6).to(0, 0, 2.6); }
    }

    @Test
    public void howeverOftenTheRouteDrawsTheHillYouHearOnlyTheTurnsThereAndHome() {
        for (double noise : new double[] {0, 4}) for (boolean knows : new boolean[] {true, false}) for (double past : new double[] {0, 60})
            for (double[] hill : new double[][] {{168, 9}, {168, 6}, {168, 12}, {300, 5}, {300, 1}, {500, 2}, {120, 12}, {90, 3}, {168, 1}}) {
                Run run = new Run(drawn(hill[0], (int) hill[1]), noise);
                run.knowsWay = knows;
                run.toFoot().repeats(9, past).done().home();
                assertEquals("hill " + hill[0] + " drawn " + hill[1] + " noise " + noise + " past " + past + " way " + knows, HOME, run.heard);
            }
    }

    @Test
    public void aRoundLoopThatHoldsTheHillOnceIsNotTheWrongWay() {
        for (double noise : new double[] {0, 4}) for (double past : new double[] {0, 60, 120}) {
            Run run = new Run(round(432), noise).toFoot().repeats(9, past);
            assertEquals("noise " + noise + " past " + past, Collections.singletonList("left"), run.heard);
            assertFalse(run.follower.isOff());
            assertEquals(1000 - past, run.follower.alongM(), 15);
            run.done().to(400, 1200, 2.6).to(0, 1200, 2.6).to(0, 0, 2.6);
            assertEquals("noise " + noise + " past " + past, Arrays.asList("left", "left", "left", "end"), run.heard);
        }
    }

    @Test
    public void aTurnJustPastTheTopSoundsAgainWhenYouReallyTakeIt() {
        Run run = new Run(round(15), 0).toFoot().repeats(3, 0);
        int before = run.heard.size();
        run.done().to(400, 783, 2.6).to(0, 783, 2.6).to(0, 0, 2.6);
        assertEquals(Arrays.asList("left", "left", "end"), run.heard.subList(before, run.heard.size()));
    }

    @Test
    public void withoutAHillStepTheSameRunIsTheWrongWay() {
        Run run = new Run(round(432), 0).toFoot().to(400, 768, 2.8).to(400, 600, 1.4);
        assertEquals(Arrays.asList("left", "wrongWay"), run.heard);
    }

    @Test
    public void theWrongWayIsStillSaidAfterTheHillAndFarBelowIt() {
        Run after = new Run(round(432), 0).toFoot().repeats(3, 0).done().to(400, 400, 2.6);
        assertEquals(Arrays.asList("left", "wrongWay"), after.heard);
        Run during = new Run(round(432), 0).toFoot().repeats(3, 0).to(400, 250, 2.6);
        assertEquals(Arrays.asList("left", "wrongWay"), during.heard);
    }

    @Test
    public void leavingTheRouteDuringTheHillIsStillSaid() {
        Run run = new Run(round(432), 0).toFoot().repeats(2, 0).to(650, 600, 2.6);
        assertEquals(Arrays.asList("left", "off"), run.heard);
        run.to(400, 600, 2.6).to(400, 768, 2.8).to(400, 600, 1.4);
        assertEquals(Arrays.asList("left", "off", "on"), run.heard);
    }

    @Test
    public void goingHomeBeforeTheTrainingIsOverYouHearTheWay() {
        for (double noise : new double[] {0, 4}) {
            Run run = new Run(drawn(168, 9), noise).toFoot().repeats(4, 0).home();
            assertEquals("noise " + noise, HOME, run.heard);
        }
    }

    @Test
    public void aHillAtTheEndOfTheRouteDoesNotEndItWhileYouStillGoUp() {
        List<double[]> line = Arrays.asList(new double[] {400, 600}, new double[] {400, 768}, new double[] {400, 600}, new double[] {400, 768}, new double[] {400, 600});
        Run run = new Run(follower(line, Collections.emptyList()), 0);
        run.x = 400;
        run.y = 600;
        run.repeats(5, 0);
        assertEquals(Collections.emptyList(), run.heard);
        run.done().to(400, 599, 1);
        assertEquals(Collections.singletonList("end"), run.heard);
    }

    @Test
    public void afterTheHillTheWayHomeIsWhatIsLeft() {
        Run run = new Run(drawn(168, 12), 0).toFoot().repeats(5, 0);
        assertTrue(run.follower.totalM() - run.follower.alongM() > 2000);
        run.done();
        assertEquals(1000, run.follower.totalM() - run.follower.alongM(), 15);
        assertEquals("right", run.follower.nextCue().key);
    }

    /** 400 m along a street, left up the hill, and after it left again along the same street. */
    private static RouteFollower turnAtFoot(int times) { return turnAtFoot(times, false); }

    private static RouteFollower turnAtFoot(int times, boolean sameStreet) {
        List<double[]> line = new ArrayList<>(Arrays.asList(new double[] {0, 0}, new double[] {400, 0}));
        List<RouteFollower.Cue> cues = new ArrayList<>(Collections.singletonList(cue("left", 400)));
        for (int i = 0; i < times; i++) {
            line.add(new double[] {400, UP_M});
            line.add(new double[] {400, 0});
            cues.add(cue("around", 400 + (2 * i + 1) * UP_M));
            cues.add(cue(i < times - 1 ? "around" : sameStreet ? "right" : "left", 400 + (2 * i + 2) * UP_M));
        }
        line.add(new double[] {sameStreet ? 0 : 800, 0});
        return follower(line, cues);
    }

    private static Run onHill(RouteFollower follower, double noise, int seed, int times) { return onHill(follower, noise, seed, times, 0); }

    /** The step begins `earlyM` before the foot. */
    private static Run onHill(RouteFollower follower, double noise, int seed, int times, double earlyM) {
        Run run = new Run(follower, noise);
        run.random.setSeed(seed);
        run.to(400 - earlyM, 0, 2.6);
        follower.hill(true);
        if (earlyM > 0) run.to(400, 0, 2.8);
        for (int i = 0; i < times; i++) run.to(400, UP_M, 2.8).to(400, 0, 1.4);
        return run;
    }

    @Test
    public void aTurnAtTheFootSoundsWhenTheHillIsDone() {
        int silent = 0;
        for (int seed = 0; seed < 100; seed++) {
            Run run = onHill(turnAtFoot(1 + seed % 4), 4, seed, 3);
            int before = run.heard.size();
            run.done().to(800, 0, 2.6);
            List<String> after = run.heard.subList(before, run.heard.size());
            // Said in the last metres of the step is said too.
            if (!after.contains("left") && !run.heard.subList(before - 1, before).contains("left")) silent++;
            assertEquals("seed " + seed, "end", run.heard.get(run.heard.size() - 1));
        }
        assertTrue(silent + " silent", silent <= 1);
    }

    @Test
    public void goingHomeDuringTheHillStepATurnSoundsEachTimeYouReachIt() {
        for (double noise : new double[] {0, 4}) for (int seed = 0; seed < 50; seed++) {
            int before;
            for (int drawn : new int[] {1, 3, 6}) for (int ran : new int[] {1, 2, 4, 6}) for (double early : new double[] {0, 35, 50, 150}) {
                Run foot = onHill(turnAtFoot(drawn), noise, seed, ran - 1, early);
                foot.to(400, UP_M, 2.8).to(400, 60, 1.4);
                before = foot.heard.size();
                foot.to(400, 0, 1.4).to(800, 0, 2.6);
                String when = "drawn " + drawn + " early " + early + " ran " + ran + " noise " + noise + " seed " + seed;
                assertEquals(when, Arrays.asList("left", "end"), foot.heard.subList(before, foot.heard.size()));
            }
            for (double past : new double[] {20, 40, 60}) {
                Run top = new Run(round(past), noise);
                top.random.setSeed(seed);
                top.toFoot().repeats(3, 0);
                before = top.heard.size();
                top.to(400, 600 + UP_M + past, 2.8).to(0, 600 + UP_M + past, 2.6);
                assertTrue("past the top " + past + " noise " + noise + " seed " + seed, top.heard.subList(before, top.heard.size()).contains("left"));
            }
        }
    }

    @Test
    public void goingHomeAlongTheSameStreetTheTurnAtTheFootSoundsToo() {
        for (int seed = 0; seed < 50; seed++) for (int drawn : new int[] {1, 3}) for (int ran : new int[] {1, 2, 4, 6}) for (double early : new double[] {0, 100, 150}) {
            Run run = onHill(turnAtFoot(drawn, true), 4, seed, ran - 1, early);
            run.to(400, UP_M, 2.8).to(400, 60, 1.4);
            int before = run.heard.size();
            run.to(400, 0, 1.4).to(0, 0, 2.6);
            assertEquals("drawn " + drawn + " early " + early + " ran " + ran + " seed " + seed, Arrays.asList("right", "end"), run.heard.subList(before, run.heard.size()));
        }
    }

    @Test
    public void standingAlmostHomeDuringTheHillStepIsTheEnd() {
        Run run = new Run(round(432), 0).toFoot().repeats(2, 0).to(400, 1200, 2.6).to(0, 1200, 2.6).to(0, 22, 2.6);
        for (int i = 0; i < 40; i++) run.to(0, 22 + i % 2, 1);
        assertEquals("end", run.heard.get(run.heard.size() - 1));
    }

    @Test
    public void aShortHillIsNotStandingStillEither() {
        for (double hillM : new double[] {40, 70, 110}) {
            Run run = new Run(drawn(hillM, 1), 4).toFoot();
            run.follower.hill(true);
            for (int i = 0; i < 20; i++) {
                run.to(400, 600 + hillM, 1.4).to(400, 600, 1.4);
                assertTrue(hillM + " m, time " + i, run.follower.stillMs(run.now) < 5 * 60_000);
            }
        }
    }

    @Test
    public void halfAnHourUpAndDownIsNotStandingStill() {
        Run run = new Run(round(432), 4).toFoot();
        for (int i = 0; i < 15; i++) {
            run.repeats(1, 0);
            assertTrue("repeat " + i, run.follower.stillMs(run.now) < 5 * 60_000);
        }
    }
}
