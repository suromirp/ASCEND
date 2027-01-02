package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

import org.junit.Test;

// A long run over one hill by several sides, on a made-up hill in the sea: the route comes back over its own line many
// times and nobody says it is a hill training. Whoever runs it as drawn hears its turns, in order, and nothing else.
public class HillRouteTest {
    private static final double LAT = 54;
    private static final double LON = 4;
    private static final double M_LAT = 1 / 111_195.0;
    private static final double M_LON = M_LAT / Math.cos(Math.toRadians(LAT));
    private static final double[] FOOT = {0, 0};
    private static final double[] TOP = {0, 600};
    private static final double[] BEND = {350, 600};
    private static final double[] OTHER_FOOT = {350, 0};

    private final List<double[]> line = new ArrayList<>();
    private final List<RouteFollower.Cue> cues = new ArrayList<>();
    private final List<String> expected = new ArrayList<>();
    private double at;

    private void go(String cue, double[]... points) {
        if (cue != null) {
            cues.add(new RouteFollower.Cue(cue, at, at));
            expected.add(cue);
        }
        for (double[] p : points) {
            if (!line.isEmpty()) {
                double[] last = line.get(line.size() - 1);
                at += Math.hypot(p[0] - last[0], p[1] - last[1]);
            }
            line.add(p);
        }
    }

    // Up the first side, then down and up by the sides as asked: 'o' over the other side and back along the bottom, 'r' the
    // same way round, 's' down and up the first side, 't' the other one.
    private void draw(String laps) {
        go(null, FOOT, TOP);
        for (char lap : laps.toCharArray()) {
            if (lap == 'o') {
                go("right", BEND);
                go("right", OTHER_FOOT);
                go("right", FOOT);
                go("right", TOP);
            } else if (lap == 'r') {
                go("around", FOOT);
                go("left", OTHER_FOOT);
                go("left", BEND);
                go("left", TOP);
            } else if (lap == 's') {
                go("around", FOOT);
                go("around", TOP);
            } else {
                go("right", BEND);
                go("right", OTHER_FOOT);
                go("around", BEND);
                go("left", TOP);
            }
        }
        go(laps.endsWith("o") || laps.endsWith("s") ? "around" : "left", FOOT);
        expected.add("end");
    }

    private RouteFollower follower() {
        double[] lat = new double[line.size()];
        double[] lon = new double[line.size()];
        for (int i = 0; i < lat.length; i++) {
            lat[i] = LAT + line.get(i)[1] * M_LAT;
            lon[i] = LON + line.get(i)[0] * M_LON;
        }
        return new RouteFollower(lat, lon, cues, 8);
    }

    private static List<String> run(RouteFollower follower, List<double[]> line, double noise, boolean knowsWay) {
        List<String> heard = new ArrayList<>();
        Random random = new Random(7);
        long now = 0;
        double speed = 2.6;
        for (int i = 1; i < line.size(); i++) {
            double[] a = line.get(i - 1);
            double[] b = line.get(i);
            double length = Math.hypot(b[0] - a[0], b[1] - a[1]);
            double way = (Math.toDegrees(Math.atan2(b[0] - a[0], b[1] - a[1])) + 360) % 360;
            for (double d = speed; d < length + speed; d += speed) {
                double share = Math.min(1, d / length);
                now += 1000;
                String sound = follower.fix(LAT + (a[1] + (b[1] - a[1]) * share + random.nextGaussian() * noise) * M_LAT,
                    LON + (a[0] + (b[0] - a[0]) * share + random.nextGaussian() * noise) * M_LON,
                    Math.max(5, noise * 1.5), knowsWay ? speed : Double.NaN, knowsWay ? way : Double.NaN, now);
                if (sound != null) heard.add(sound);
            }
        }
        return heard;
    }

    @Test
    public void runAsDrawnYouHearItsTurnsAndNeverThatYouAreWrong() {
        for (String laps : new String[] {"o", "s", "sssss", "ooo", "oror", "orsto", "tttt", "sotrs"})
            for (double noise : new double[] {0, 4}) for (boolean knows : new boolean[] {true, false}) {
                HillRouteTest t = new HillRouteTest();
                t.draw(laps);
                RouteFollower follower = t.follower();
                List<String> heard = run(follower, t.line, noise, knows);
                assertEquals("laps " + laps + " noise " + noise + " way " + knows, t.expected, heard);
                assertFalse(follower.isOff());
            }
    }

    @Test
    public void turningRoundHalfwayUpIsSaidAndTheRouteGoesOnFromThere() {
        HillRouteTest t = new HillRouteTest();
        t.draw("ss");
        RouteFollower follower = t.follower();
        List<double[]> early = new ArrayList<>();
        early.add(FOOT);
        early.add(new double[] {0, 300});
        early.add(new double[] {0, 100});
        assertEquals(Arrays.asList("off", "on"), run(follower, early, 0, true));
    }
}
