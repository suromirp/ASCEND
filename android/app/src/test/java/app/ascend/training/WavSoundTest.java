package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;

import org.junit.Test;

public class WavSoundTest {
    private static byte[] wav(int format, int bits, int extra, int dataSize, int realData) {
        ByteBuffer out = ByteBuffer.allocate(44 + extra + realData).order(ByteOrder.LITTLE_ENDIAN);
        out.put("RIFF".getBytes(StandardCharsets.US_ASCII)).putInt(36 + extra + realData).put("WAVEfmt ".getBytes(StandardCharsets.US_ASCII));
        out.putInt(16).putShort((short) format).putShort((short) 2).putInt(10_000).putInt(40_000).putShort((short) 4).putShort((short) bits);
        if (extra > 0) out.put("LIST".getBytes(StandardCharsets.US_ASCII)).putInt(extra - 9).put(new byte[extra - 8]);
        out.put("data".getBytes(StandardCharsets.US_ASCII)).putInt(dataSize);
        for (int i = 0; i < realData; i++) out.put((byte) 7);
        return out.array();
    }

    @Test
    public void readsTheSamplesWithSilenceInFront() {
        WavSound sound = WavSound.parse(wav(1, 16, 0, 4000, 4000));
        assertNotNull(sound);
        assertEquals(10_000, sound.sampleRate);
        assertEquals(2, sound.channels);
        assertEquals(12_000 + 4000, sound.samples.length);
        assertEquals(0, sound.samples[11_999]);
        assertEquals(7, sound.samples[12_000]);
        assertEquals(400, sound.durationMs());
    }

    @Test
    public void skipsOtherPieces() {
        assertNotNull(WavSound.parse(wav(1, 16, 12, 4000, 4000)));
    }

    @Test
    public void refusesWhatItCannotPlay() {
        assertNull(WavSound.parse(null));
        assertNull(WavSound.parse(new byte[100]));
        assertNull(WavSound.parse(wav(3, 16, 0, 4000, 4000)));
        assertNull(WavSound.parse(wav(1, 24, 0, 4000, 4000)));
        assertNull(WavSound.parse(wav(1, 16, 0, 4001, 4000)));
        assertNull(WavSound.parse(wav(1, 16, 0, -1, 4000)));
        assertNull(WavSound.parse(wav(1, 16, 0, 0, 0)));
    }
}
