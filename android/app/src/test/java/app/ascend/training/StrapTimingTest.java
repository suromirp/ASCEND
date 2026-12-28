package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

import java.util.ArrayList;
import java.util.List;

public class StrapTimingTest {
    @Test
    public void waitsLongerEveryTimeAndNeverLongerThanTwentySeconds() {
        assertEquals(1000, StrapTiming.waitMs(0));
        assertEquals(1000, StrapTiming.waitMs(1));
        for (int i = 1; i < 10; i++) assertTrue(StrapTiming.waitMs(i + 1) >= StrapTiming.waitMs(i));
        assertEquals(20_000, StrapTiming.waitMs(5));
        assertEquals(20_000, StrapTiming.waitMs(500));
    }

    @Test
    public void anOldHeartRateIsNotNow() {
        assertTrue(StrapTiming.isFresh(10_000, 15_000));
        assertFalse(StrapTiming.isFresh(10_000, 15_001));
        assertFalse("never read", StrapTiming.isFresh(0, 1000));
    }

    // However often it is tapped: never more than five searches in any thirty seconds, or Android gives nothing.
    @Test
    public void neverSearchesTooOften() {
        StrapTiming timing = new StrapTiming();
        List<Long> starts = new ArrayList<>();
        for (long now = 1; now < 300_000; now += 500) {
            if (timing.searchWaitMs(now) > 0) continue;
            timing.searched(now);
            starts.add(now);
        }
        assertTrue(starts.size() > 30);
        for (int i = 5; i < starts.size(); i++) assertTrue(starts.get(i) - starts.get(i - 5) > 30_000);
    }

    @Test
    public void theWaitIsExact() {
        StrapTiming timing = new StrapTiming();
        for (int i = 0; i < 4; i++) timing.searched(1000 + i * 100);
        long wait = timing.searchWaitMs(2000);
        assertTrue(wait > 0);
        assertEquals(0, timing.searchWaitMs(2000 + wait));
    }
}
