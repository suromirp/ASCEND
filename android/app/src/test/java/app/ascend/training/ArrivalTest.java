package app.ascend.training;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class ArrivalTest {
    private final Arrival arrival = new Arrival();
    private long ms = 1000;
    private double m;

    private void run(int seconds, double mps, boolean onRoute) {
        for (int i = 0; i < seconds; i++) {
            arrival.at(ms, m, onRoute);
            ms += 1000;
            m += mps;
        }
    }

    @Test public void saysNothingBeforeYourPaceIsKnown() {
        run(110, 2.5, true);
        assertEquals(-1, arrival.leftMs(1000));
        run(30, 2.5, true);
        assertEquals(400_000, arrival.leftMs(1000), 1000);
    }

    @Test public void waitingForATrafficLightChangesNothing() {
        run(300, 2.5, true);
        run(240, 0, true);
        assertEquals(400_000, arrival.leftMs(1000), 6000);
    }

    @Test public void goesByTheLastTenMinutes() {
        run(900, 3, true);
        run(660, 2, true);
        assertEquals(500_000, arrival.leftMs(1000), 1000);
    }

    @Test public void aDetourAndAJumpAlongTheLineDoNotCount() {
        run(300, 2.5, true);
        run(200, 0, false);
        m += 700;
        run(120, 2.5, true);
        m += 700;
        run(120, 2.5, true);
        assertEquals(400_000, arrival.leftMs(1000), 1000);
    }

    @Test public void walkingCounts() {
        run(300, 1.2, true);
        assertEquals(1000 / 1.2 * 1000, arrival.leftMs(1000), 2000);
        assertEquals(0, arrival.leftMs(-3));
    }
}
