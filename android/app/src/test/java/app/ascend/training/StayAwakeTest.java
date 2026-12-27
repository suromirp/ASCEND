package app.ascend.training;

import static org.junit.Assert.assertEquals;

import app.ascend.training.StayAwake.Step;
import org.junit.Test;

public class StayAwakeTest {
    private final StayAwake stay = new StayAwake();

    @Test
    public void aPhoneThatKeepsItsGpsSleeps() {
        for (long s = 1; s < 600; s++) assertEquals(Step.NONE, stay.at(s * 1000, false, 1000));
    }

    @Test
    public void aSilentGpsOnAWakingPhoneIsNoReason() {
        for (long s = 1; s < 600; s++) assertEquals(Step.NONE, stay.at(s * 1000, true, s * 1000));
    }

    @Test
    public void wakesAfterFiveSecondsAndStaysAwakeWhenThatHelps() {
        assertEquals(Step.NONE, stay.at(10_000, false, 4000));
        assertEquals(Step.WAKE, stay.at(11_000, false, 5000));
        assertEquals(Step.NONE, stay.at(12_000, true, 6000));
        assertEquals(Step.HELPED, stay.at(15_000, true, 200));
        for (long s = 16; s < 3600; s++) assertEquals(Step.NONE, stay.at(s * 1000, true, 1000));
    }

    @Test
    public void afterYourOwnButtonItWakesOnlyWhenTheGpsFallsSilentAgain() {
        stay.at(11_000, false, 5000);
        stay.at(15_000, true, 200);
        assertEquals(Step.LET_GO, stay.at(60_000, false, 900));
        assertEquals(Step.NONE, stay.at(61_000, false, 1900));
        assertEquals(Step.WAKE, stay.at(65_000, false, 5900));
    }

    @Test
    public void withoutAnyGpsItLetsGoAndWaitsBeforeTheNextTry() {
        assertEquals(Step.WAKE, stay.at(11_000, false, 5000));
        assertEquals(Step.NONE, stay.at(41_000, true, 35_000));
        assertEquals(Step.LET_GO, stay.at(42_000, true, 36_000));
        assertEquals(Step.NONE, stay.at(200_000, false, 194_000));
        assertEquals(Step.WAKE, stay.at(223_000, false, 217_000));
    }

    @Test
    public void aTunnelWhileItIsHeldLetsGoToo() {
        stay.at(11_000, false, 5000);
        stay.at(15_000, true, 200);
        assertEquals(Step.NONE, stay.at(80_000, true, 60_000));
        assertEquals(Step.LET_GO, stay.at(81_000, true, 61_000));
    }
}
