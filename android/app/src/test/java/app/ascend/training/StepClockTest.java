package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class StepClockTest {
    private static final double[] TEST = {600, 240, 60, 1200};

    @Test public void saysEveryStepOnceAtItsTime() {
        StepClock clock = new StepClock(TEST, 1000);
        assertEquals("step0", clock.at(1000, 0, false));
        assertNull(clock.at(2000, 0, false));
        assertNull(clock.at(600_999, 0, false));
        assertEquals(1, clock.leftMs(600_999));
        assertEquals("step1", clock.at(601_000, 0, false));
        assertNull(clock.at(602_000, 0, false));
        assertEquals(239_000, clock.leftMs(602_000));
        assertEquals("step2", clock.at(841_400, 0, false));
        // No drift: the next one counts from when it should have begun.
        assertEquals("step3", clock.at(901_000, 0, false));
        assertEquals("step4", clock.at(2_101_000, 0, false));
        assertTrue(clock.isOver());
        assertEquals(-1, clock.leftMs(2_102_000));
        assertNull(clock.at(9_000_000, 0, false));
    }

    @Test public void aTurnGoesFirstButNotForEver() {
        StepClock clock = new StepClock(TEST, 0);
        assertNull(clock.at(1000, 500, false));
        assertEquals("step0", clock.at(6000, 500, false));
        assertEquals(0, clock.about(599_999));
        assertEquals(1, clock.about(600_000));
        assertNull(clock.at(600_000, 0, true));
        assertEquals(1, clock.index());
        assertEquals(1, clock.about(601_000));
        assertNull(clock.at(614_000, 0, true));
        assertEquals("step1", clock.at(615_000, 0, true));
    }

    @Test public void neverOverATurnThatJustSounded() {
        StepClock clock = new StepClock(TEST, 0);
        assertNull(clock.at(16_000, 15_000, true));
        assertEquals("step0", clock.at(20_000, 15_000, true));
    }

    @Test public void aShortStepIsSaidWhileItStillLasts() {
        StepClock clock = new StepClock(new double[] {20, 90}, 0);
        assertNull(clock.at(4_900, 0, true));
        assertEquals("step0", clock.at(5_000, 0, true));
    }

    // With tones only these are words, and then a turn keeps the lead of a tone.
    @Test public void wordsThatAreNoTurn() {
        for (String key : new String[] {"step0", "step12", "longer", "aroundLonger", "aroundBack"}) assertFalse(CuePlayer.isTurn(key));
        for (String key : new String[] {"left", "around", "off", "end", "stop"}) assertTrue(CuePlayer.isTurn(key));
    }

    @Test public void afterSleepingItSaysOnlyTheStepYouAreIn() {
        StepClock clock = new StepClock(TEST, 0);
        assertEquals("step0", clock.at(0, 0, false));
        assertEquals("step2", clock.at(850_000, 0, false));
        assertEquals(50_000, clock.leftMs(850_000));
        assertNull(clock.at(851_000, 0, false));
    }

    @Test public void aTapGoesOnAndADoubleTapDoesNotSkipOne() {
        StepClock clock = new StepClock(new double[] {600, 0, 300}, 0);
        clock.at(0, 0, false);
        assertTrue(clock.next(0, 90_000));
        assertFalse(clock.next(0, 90_300));
        assertEquals("step1", clock.at(91_000, 0, false));
        // A distance has no time, so it waits for you.
        assertEquals(-1, clock.leftMs(5_000_000));
        assertNull(clock.at(5_000_000, 0, false));
        assertEquals(4_910_000, clock.goneMs(5_000_000));
        assertTrue(clock.next(1, 5_000_000));
        assertEquals("step2", clock.at(5_000_000, 0, false));
        assertEquals("step3", clock.at(5_300_000, 0, false));
        assertFalse(clock.next(3, 5_400_000));
    }
}
