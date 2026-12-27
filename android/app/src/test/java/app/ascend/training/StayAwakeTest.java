package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import app.ascend.training.StayAwake.Step;
import org.junit.Test;

public class StayAwakeTest {
    // A phone with its gps, second by second. It sleeps as soon as nothing keeps it awake.
    private static final class Phone {
        final StayAwake stay = new StayAwake();
        final StringBuilder steps = new StringBuilder();
        boolean stops;
        boolean stopsUnsaid;
        boolean had = true;
        boolean awake;
        int heldSec;
        /** Seconds before a phone that nobody touches sleeps. */
        int screenSec;
        int untouchedSec = -1;
        int wakes;
        long second;
        long placeMs;
        int longestSilence;

        Phone run(int seconds, boolean sky) {
            for (int i = 0; i < seconds; i++) {
                long ms = ++second * 1000;
                if (sky && (awake || !(stops || stopsUnsaid))) {
                    placeMs = ms;
                    had = true;
                }
                longestSilence = Math.max(longestSilence, (int) (ms - placeMs) / 1000);
                Step step = stay.at(ms, awake, had, ms - placeMs, stops);
                if (step != Step.NONE) steps.append(step).append(' ');
                if (step == Step.WAKE) {
                    awake = true;
                    wakes++;
                    untouchedSec = -1;
                }
                if (step == Step.HELPED || step == Step.LET_GO) untouchedSec = 0;
                if (untouchedSec >= 0 && untouchedSec++ >= screenSec) {
                    awake = false;
                    untouchedSec = -1;
                }
                if (awake) heldSec++;
            }
            return this;
        }
    }

    @Test
    public void aPhoneThatKeepsItsGpsSleeps() { assertEquals("", new Phone().run(3600, true).steps.toString()); }

    @Test
    public void aPhoneThatSaysItStopsTheGpsStaysAwake() {
        Phone phone = new Phone();
        phone.stops = true;
        phone.run(3600, true);
        assertEquals("WAKE HOLD ", phone.steps.toString());
        assertTrue(phone.longestSilence <= 6);
    }

    @Test
    public void aPhoneThatStopsItWithoutSayingSoStaysAwakeFromTheSecondTime() {
        Phone phone = new Phone();
        phone.stopsUnsaid = true;
        phone.run(3600, true);
        assertEquals("WAKE HELPED WAKE HOLD ", phone.steps.toString());
    }

    @Test
    public void anUnderpassDoesNotKeepTheScreenOnForTheRestOfTheRun() {
        Phone phone = new Phone().run(600, true).run(20, false).run(1200, true).run(15, false).run(1200, true);
        assertEquals("WAKE HELPED WAKE HELPED ", phone.steps.toString());
        assertTrue(phone.heldSec < 40);
    }

    @Test
    public void twoUnderpassesShortlyAfterEachOtherProveNothing() {
        Phone phone = new Phone().run(600, true).run(20, false).run(120, true).run(20, false).run(1200, true);
        assertEquals("WAKE HELPED WAKE HELPED ", phone.steps.toString());
        assertTrue(phone.heldSec < 40);
    }

    @Test
    public void aPhoneThatNeverGotAPlaceIsTriedAfterAMinute() {
        Phone phone = new Phone();
        phone.had = false;
        phone.stopsUnsaid = true;
        phone.run(600, true);
        assertEquals("WAKE HELPED WAKE HOLD ", phone.steps.toString());
    }

    @Test
    public void aSlowFirstPlaceIsNoReason() {
        Phone phone = new Phone();
        phone.had = false;
        assertEquals("", phone.run(12, false).run(3600, true).steps.toString());
    }

    @Test
    public void withPowerSavingTheFirstPlaceNeedsAnAwakePhoneToo() {
        Phone phone = new Phone();
        phone.had = false;
        phone.stops = true;
        assertEquals("WAKE HOLD ", phone.run(600, true).steps.toString());
    }

    @Test
    public void indoorsItLetsGoAndTriesNowAndThen() {
        Phone phone = new Phone().run(60, true).run(600, false);
        assertEquals("WAKE LET_GO WAKE LET_GO WAKE LET_GO ", phone.steps.toString());
        assertTrue(phone.heldSec < 100);
    }

    @Test
    public void yourOwnButtonAndTheEndOfPowerSavingLetItSleep() {
        Phone phone = new Phone();
        phone.stops = true;
        phone.run(60, true);
        phone.awake = false;
        phone.run(1, true);
        assertEquals("WAKE HOLD LET_GO ", phone.steps.toString());
        phone.run(60, true);
        assertEquals("WAKE HOLD LET_GO WAKE HOLD ", phone.steps.toString());
        phone.stops = false;
        phone.run(600, true);
        assertEquals("WAKE HOLD LET_GO WAKE HOLD LET_GO ", phone.steps.toString());
    }

    @Test
    public void aPlaceNowAndThenDoesNotLightTheScreenAllTheTime() {
        for (int every : new int[] {8, 40}) {
            Phone phone = new Phone();
            phone.screenSec = 30;
            for (int s = 0; s < 45 * 60; s += every) phone.run(every - 1, false).run(1, true);
            assertTrue(every + ": " + phone.wakes, phone.wakes <= 6);
        }
    }

    @Test
    public void aScreenThatStaysOnForAWhileStillProvesThatSleepingIsTheCause() {
        Phone phone = new Phone();
        phone.stopsUnsaid = true;
        phone.screenSec = 30;
        assertEquals("WAKE HELPED WAKE HOLD ", phone.run(600, true).steps.toString());
    }

    @Test
    public void afterATunnelPowerSavingDoesNotCostYouMinutes() {
        Phone phone = new Phone();
        phone.stops = true;
        phone.run(60, true).run(70, false);
        phone.longestSilence = 0;
        phone.run(300, true);
        assertTrue("" + phone.longestSilence, phone.longestSilence < 140);
        assertTrue(phone.awake);
    }

    @Test
    public void aFailedTryDoesNotCountOnceThereWasAPlaceAgain() {
        // Without power saving, a tunnel; the gps comes back by itself, and power saving goes on right after it.
        Phone phone = new Phone().run(60, true).run(40, false).run(10, true);
        phone.stops = true;
        phone.run(20, true);
        assertEquals("WAKE LET_GO WAKE HOLD ", phone.steps.toString());
    }

    @Test
    public void aTunnelWhileItIsHeldLetsGoToo() {
        Phone phone = new Phone();
        phone.stops = true;
        phone.run(60, true).run(70, false);
        assertEquals("WAKE HOLD LET_GO ", phone.steps.toString());
    }
}
