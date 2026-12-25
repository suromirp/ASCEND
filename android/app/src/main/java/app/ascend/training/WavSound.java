package app.ascend.training;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;

// A short sound from the web app: a wav file with 16-bit samples. Nothing else is played.
final class WavSound {
    // Wireless earbuds sleep between sounds and swallow the first moment.
    static final int LEAD_IN_MS = 300;
    private static final int MAX_BYTES = 2_000_000;

    final int sampleRate;
    final int channels;
    /** With the silence in front. */
    final byte[] samples;

    private WavSound(int sampleRate, int channels, byte[] samples) {
        this.sampleRate = sampleRate;
        this.channels = channels;
        this.samples = samples;
    }

    int durationMs() { return (int) (samples.length * 1000L / (sampleRate * 2L * channels)); }

    /** Null when it is not a wav file this app can play. */
    static WavSound parse(byte[] file) {
        if (file == null || file.length < 44 || file.length > MAX_BYTES) return null;
        ByteBuffer in = ByteBuffer.wrap(file).order(ByteOrder.LITTLE_ENDIAN);
        if (in.getInt(0) != tag("RIFF") || in.getInt(8) != tag("WAVE")) return null;
        int rate = 0;
        int channels = 0;
        int at = 12;
        while (at + 8 <= file.length) {
            int name = in.getInt(at);
            int size = in.getInt(at + 4);
            int body = at + 8;
            if (size < 0 || size > file.length - body) return null;
            if (name == tag("fmt ")) {
                if (size < 16 || in.getShort(body) != 1 || in.getShort(body + 14) != 16) return null;
                channels = in.getShort(body + 2);
                rate = in.getInt(body + 4);
                if (channels < 1 || channels > 2 || rate < 8000 || rate > 48_000) return null;
            } else if (name == tag("data")) {
                if (rate == 0) return null;
                int frame = 2 * channels;
                int lead = rate * LEAD_IN_MS / 1000 * frame;
                int length = size / frame * frame;
                if (length == 0) return null;
                byte[] samples = new byte[lead + length];
                System.arraycopy(file, body, samples, lead, length);
                return new WavSound(rate, channels, samples);
            }
            // Pieces start at an even place.
            at = body + size + (size & 1);
        }
        return null;
    }

    private static int tag(String name) {
        return name.charAt(0) | name.charAt(1) << 8 | name.charAt(2) << 16 | name.charAt(3) << 24;
    }
}
