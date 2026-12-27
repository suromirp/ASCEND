package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import java.util.Random;

import org.junit.Test;

public class PaceTest {
    private final Pace pace = new Pace();
    private long ms = 1000;

    private void run(int seconds, double mps) {
        for (int i = 0; i < seconds; i++) pace.at(ms += 1000, mps, 5);
    }

    @Test public void followsAChangeOfPaceWithinTwentySeconds() {
        run(4, 2.8);
        assertEquals(0, pace.now(ms), 0);
        run(30, 2.8);
        assertEquals(2.8, pace.now(ms), 0.01);
        run(20, 3.6);
        assertEquals(3.6, pace.now(ms), 0.08);
    }

    @Test public void oneOddPlaceHardlyChangesIt() {
        run(60, 2.8);
        pace.at(ms += 1000, 6, 8);
        assertEquals(2.8, pace.now(ms), 0.4);
        pace.at(ms += 1000, 30, 5);
        pace.at(ms += 1000, 0, 80);
        pace.at(ms += 1000, Double.NaN, 5);
        assertEquals(2.8, pace.now(ms), 0.4);
    }

    // In steps of five seconds per kilometre the figure may not jump with the noise of the gps.
    @Test public void noiseStaysWithinTenSecondsPerKilometre() {
        Random random = new Random(7);
        run(30, 2.8);
        int far = 0;
        for (int i = 0; i < 600; i++) {
            pace.at(ms += 1000, 2.8 + random.nextGaussian() * 0.15, 6);
            if (Math.abs(1000 / pace.now(ms) - 1000 / 2.8) > 10) far++;
        }
        assertTrue("seconds far off: " + far, far < 30);
    }

    @Test public void standingStillAndNoPlacesGiveNoPace() {
        run(60, 2.8);
        assertEquals(0, pace.now(ms + 11_000), 0);
        run(30, 0);
        assertEquals(0, pace.now(ms), 0);
    }
}
