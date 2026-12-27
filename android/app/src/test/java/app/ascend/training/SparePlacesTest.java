package app.ascend.training;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Collections;
import java.util.Random;

import org.junit.Test;

public class SparePlacesTest {
    private static final double LAT = 54;
    private static final double LON = 4;
    private static final double M = 1 / 111_195.0;

    private static SparePlaces from(double speed) {
        SparePlaces spare = new SparePlaces();
        spare.gps(LAT, LON, speed, 1000);
        return spare;
    }

    @Test
    public void aFreshPlaceThatKeepsUpCounts() {
        SparePlaces spare = from(2.5);
        assertTrue(spare.counts(LAT + 15 * M, LON, 12, 7000, 7500));
        assertTrue(spare.counts(LAT + 25 * M, LON, 12, 11_000, 11_200));
    }

    @Test
    public void anOldVagueRepeatedOrFarPlaceDoesNot() {
        assertFalse("vague", from(2.5).counts(LAT + 15 * M, LON, 40, 7000, 7500));
        assertFalse("no accuracy", from(2.5).counts(LAT + 15 * M, LON, Double.NaN, 7000, 7500));
        assertFalse("measured long ago", from(2.5).counts(LAT + 15 * M, LON, 12, 7000, 12_000));
        assertFalse("before the gps", from(2.5).counts(LAT + 15 * M, LON, 12, 900, 1100));
        assertFalse("the same place again", from(2.5).counts(LAT, LON, 12, 7000, 7100));
        assertFalse("runs behind", from(2.5).counts(LAT + 5 * M, LON, 12, 9000, 9100));
        assertFalse("another street", from(2.5).counts(LAT + 200 * M, LON, 12, 7000, 7100));
        assertFalse("no gps yet", new SparePlaces().counts(LAT, LON, 5, 1000, 1100));
    }

    /** The gps goes 120 m before a turn: you hear the turn in time, or that the gps is gone. Never nothing. */
    @Test
    public void aTurnIsNeverPassedInSilence() {
        for (int seed = 0; seed < 3000; seed++) {
            Random random = new Random(seed);
            double speed = 1.8 + random.nextDouble() * 1.7;
            int every = 1 + random.nextInt(15);
            double lag = random.nextInt(11);
            boolean repeats = seed % 5 == 0;
            RouteFollower follower = new RouteFollower(new double[] {LAT, LAT + 400 * M, LAT + 400 * M}, new double[] {LON, LON, LON + 0.02}, Collections.singletonList(new RouteFollower.Cue("right", 400, 400)), 8);
            SparePlaces spare = new SparePlaces();
            String heard = null;
            for (int sec = 0; sec * speed < 400; sec++) {
                long ms = sec * 1000L + 1000;
                double at = sec * speed;
                String sound;
                if (at < 280) {
                    spare.gps(LAT + at * M, LON, speed, ms);
                    sound = follower.fix(LAT + at * M, LON, 6, speed, 0, ms);
                } else {
                    double seen = (repeats ? 280 : Math.max(280, at - lag * speed)) + random.nextGaussian() * 4;
                    boolean counts = sec % every == 0 && spare.counts(LAT + seen * M, LON, 20, ms, ms);
                    follower.late(counts ? SparePlaces.BEHIND_SEC : 0);
                    sound = counts ? follower.fix(LAT + seen * M, LON, 20, spare.speed(), Double.NaN, ms) : follower.tick(ms);
                }
                if (sound != null) heard = sound;
            }
            assertTrue("seed " + seed + " every " + every + " lag " + lag, "right".equals(heard) || "lost".equals(heard));
        }
    }

    @Test
    public void aNewRunStartsWithoutTheOldPlace() {
        SparePlaces spare = from(2.5);
        spare.forget();
        assertFalse(spare.counts(LAT + 15 * M, LON, 12, 7000, 7100));
    }
}
