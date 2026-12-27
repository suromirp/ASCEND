package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

// The messages follow the Bluetooth standard, Heart Rate Measurement (0x2A37).
public class HeartReadingTest {
    private static HeartReading of(int... bytes) {
        byte[] message = new byte[bytes.length];
        for (int i = 0; i < bytes.length; i++) message[i] = (byte) bytes[i];
        return HeartReading.of(message);
    }

    @Test
    public void readsOneByteAlsoAbove127() {
        assertEquals(62, of(0x00, 62).bpm);
        assertEquals(187, of(0x00, 187).bpm);
    }

    @Test
    public void readsTwoBytesLowFirst() {
        assertEquals(148, of(0x01, 148, 0).bpm);
        assertEquals(0, of(0x01, 0, 2).bpm);
    }

    @Test
    public void theTimesBetweenBeatsDoNotCount() {
        assertEquals(151, of(0x16, 151, 0x9a, 0x01, 0xa2, 0x01).bpm);
    }

    @Test
    public void wornUnlessTheStrapItselfSaysNo() {
        assertTrue("does not know", of(0x00, 60).worn);
        assertTrue("does not know, whatever the other bit says", of(0x02, 60).worn);
        assertTrue(of(0x06, 60).worn);
        assertFalse(of(0x04, 60).worn);
    }

    @Test
    public void nonsenseIsNoHeartRate() {
        assertNull(HeartReading.of(null));
        assertNull(of());
        assertNull(of(0x00));
        assertNull(of(0x01, 60));
        assertEquals(0, of(0x00, 0).bpm);
        assertEquals(0, of(0x00, 255).bpm);
    }
}
