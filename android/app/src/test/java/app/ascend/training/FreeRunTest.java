package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Random;

import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

// Made-up runs in the sea, in metres east and north of a point.
public class FreeRunTest {
    private static final double LAT = 54;
    private static final double LON = 4;
    private static final double M_LAT = 1 / 111_195.0;
    private static final double M_LON = M_LAT / Math.cos(Math.toRadians(LAT));

    @Rule public TemporaryFolder folder = new TemporaryFolder();

    private final List<String> heard = new ArrayList<>();
    private FreeRun run = new FreeRun();
    private RouteFollower home;
    private RunLog log;
    private long ms = 5000;
    private double atX;
    private double atY;

    private static double lat(double y) { return LAT + y * M_LAT; }
    private static double lon(double x) { return LON + x * M_LON; }

    private void go(double speed, double noise, Random random, double[]... way) {
        for (double[] to : way) {
            double length = Math.hypot(to[0] - atX, to[1] - atY);
            double bearing = (Math.toDegrees(Math.atan2(to[0] - atX, to[1] - atY)) + 360) % 360;
            double fromX = atX;
            double fromY = atY;
            for (double d = speed; d <= length; d += speed) {
                atX = fromX + (to[0] - fromX) * d / length;
                atY = fromY + (to[1] - fromY) * d / length;
                place(speed, noise, random, bearing);
            }
            atX = to[0];
            atY = to[1];
        }
    }

    private double driftX;
    private double driftY;

    private void place(double speed, double noise, Random random, double bearing) {
        ms += 1000;
        // Places of a phone wander, they do not jump about.
        driftX = 0.9 * driftX + 0.44 * noise * random.nextGaussian();
        driftY = 0.9 * driftY + 0.44 * noise * random.nextGaussian();
        double lat = lat(atY + driftY);
        double lon = lon(atX + driftX);
        String sound = null;
        if (home == null) run.fix(lat, lon, 6, speed, ms);
        else {
            home.late(0.6);
            sound = home.fix(lat, lon, 6, speed, bearing, ms);
        }
        if (sound != null) heard.add(sound);
        if (log != null) log.place(ms, null, 0, 0.6, lat, lon, 6, (float) speed, (float) bearing, "free", 0, sound);
    }

    /** From here on the line is the way you went, a jump, and this way home. */
    private void goHome(List<RouteFollower.Cue> cues, double[]... way) {
        List<double[]> went = run.from(0);
        double[] lat = new double[went.size() + way.length];
        double[] lon = new double[lat.length];
        for (int i = 0; i < lat.length; i++) {
            lat[i] = i < went.size() ? went.get(i)[0] : lat(way[i - went.size()][1]);
            lon[i] = i < went.size() ? went.get(i)[1] : lon(way[i - went.size()][0]);
        }
        List<RouteFollower.Cue> placed = new ArrayList<>();
        for (RouteFollower.Cue cue : cues) placed.add(new RouteFollower.Cue(cue.key, run.ranM() + cue.atM, run.ranM() + cue.lastM));
        home = new RouteFollower(lat, lon, placed, 8, new int[] {went.size()});
        home.goHomeFrom(run);
        if (log != null) log.route(ms, run.ranM(), lat, lon, placed, 8, new int[] {went.size()});
    }

    @Test
    public void keepsTheWayYouWentAndHowFar() {
        go(2.8, 3, new Random(1), new double[] {0, 1000}, new double[] {1000, 1000});
        assertEquals(2000, run.ranM(), 60);
        assertEquals(1414, run.homeM(lat(atY), lon(atX)), 15);
        assertTrue(run.beginsAt(run.from(0).get(0)[0], run.from(0).get(0)[1]));
        assertEquals(2, run.from(run.count() - 2).size());
        assertEquals(0, run.from(run.count() + 5).size());
    }

    @Test
    public void standingStillAddsNothing() {
        go(2.8, 3, new Random(2), new double[] {0, 300});
        double ran = run.ranM();
        Random random = new Random(3);
        for (int i = 0; i < 600; i++) place(0, 8, random, 0);
        assertEquals(ran, run.ranM(), 1);
        assertTrue(run.stillMs(ms) >= 590_000);
    }

    @Test
    public void waitsForASurePlaceToBeginAndForgetsABadOne() {
        run.fix(lat(900), lon(0), 45, 0, 0);
        assertFalse(run.hasStart());
        run.fix(lat(0), lon(0), 8, 2.8, 5000);
        assertTrue(run.hasStart());
        run.fix(lat(600), lon(0), 8, 2.8, 6000);
        run.fix(lat(6), lon(0), 8, 2.8, 7000);
        assertEquals(0, run.ranM(), 15);
        FreeRun unsure = new FreeRun();
        unsure.fix(lat(0), lon(0), 45, 0, 0);
        unsure.fix(lat(0), lon(0), 45, 0, 21_000);
        assertTrue(unsure.hasStart());
    }

    @Test
    public void goesOnAfterATunnel() {
        go(2.8, 0, new Random(4), new double[] {0, 200});
        // Half a minute without a place.
        atY = 290;
        ms += 30_000;
        go(2.8, 0, new Random(4), new double[] {0, 500});
        assertEquals(500, run.ranM(), 25);
        assertTrue(run.isLost(ms + 21_000));
    }

    @Test
    public void bringsYouHomeTheShortestWay() {
        for (double noise : new double[] {0, 3, 5}) for (double speed : new double[] {1.4, 2.8}) for (int seed = 0; seed < 8; seed++) {
            fresh();
            Random random = new Random(seed);
            go(speed, noise, random, new double[] {0, 800}, new double[] {700, 800});
            goHome(Collections.singletonList(new RouteFollower.Cue("right", 700, 700)), new double[] {700, 800}, new double[] {700, 100}, new double[] {0, 0});
            go(speed, noise, random, new double[] {700, 100}, new double[] {0, 0});
            go(0.1, noise, random, new double[] {-3, 0});
            assertEquals(noise + " " + speed + " " + seed, Arrays.asList("on", "right", "end"), heard);
        }
    }

    @Test
    public void bringsYouHomeTheWayYouCame() {
        for (double noise : new double[] {0, 3, 5}) for (double speed : new double[] {1.4, 2.8}) for (int seed = 0; seed < 8; seed++) {
            fresh();
            Random random = new Random(seed);
            go(speed, noise, random, new double[] {0, 800}, new double[] {700, 800});
            goHome(Collections.singletonList(new RouteFollower.Cue("left", 700, 700)), new double[] {700, 800}, new double[] {0, 800}, new double[] {0, 0});
            go(speed, noise, random, new double[] {0, 800}, new double[] {0, 0});
            go(0.1, noise, random, new double[] {0, -3});
            assertEquals(noise + " " + speed + " " + seed, Arrays.asList("on", "left", "end"), heard);
        }
    }

    @Test
    public void alsoAfterAShortBit() {
        for (int seed = 0; seed < 8; seed++) {
            fresh();
            Random random = new Random(seed);
            go(2.8, 3, random, new double[] {0, 250});
            goHome(Collections.emptyList(), new double[] {0, 250}, new double[] {0, 0});
            go(2.8, 3, random, new double[] {0, 0});
            go(0.1, 3, random, new double[] {0, -3});
            assertEquals("" + seed, Arrays.asList("on", "end"), heard);
        }
    }

    @Test
    public void saysNothingWhileYouStillRunOn() {
        Random random = new Random(5);
        go(2.8, 3, random, new double[] {0, 800});
        goHome(Collections.emptyList(), new double[] {0, 800}, new double[] {0, 0});
        go(2.8, 3, random, new double[] {0, 1100});
        assertTrue(heard.toString(), heard.isEmpty());
        assertTrue(home.isOff());
        go(2.8, 3, random, new double[] {0, 0});
        go(0.1, 3, random, new double[] {0, -3});
        assertEquals(Arrays.asList("on", "end"), heard);
    }

    @Test
    public void aReplayGivesTheSame() throws IOException {
        log = RunLog.open(folder.getRoot(), 1_790_000_000_000L);
        log.event(0, RunLog.FREE);
        Random random = new Random(6);
        go(2.8, 3, random, new double[] {0, 800}, new double[] {700, 800});
        goHome(Collections.singletonList(new RouteFollower.Cue("right", 700, 700)), new double[] {700, 800}, new double[] {700, 100}, new double[] {0, 0});
        go(2.8, 3, random, new double[] {700, 100}, new double[] {0, 0});
        log.close(ms, "done", 80);
        RunReplay replay = RunReplay.of(new File(folder.getRoot(), log.name));
        assertTrue(replay.report(), replay.same());
        assertEquals(replay.report(), heard.size(), replay.now.size());
        assertTrue(replay.report(), replay.now.size() >= 2);
    }

    private void fresh() {
        heard.clear();
        run = new FreeRun();
        home = null;
        atX = atY = driftX = driftY = 0;
    }
}
