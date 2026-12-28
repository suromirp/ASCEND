package app.ascend.training;

// One message of a heart rate strap: the characteristic Heart Rate Measurement (0x2A37) of the Bluetooth standard, the
// same for every brand.
final class HeartReading {
    /** 0 when the strap gives no heart rate. */
    final int bpm;
    /** False only when the strap says itself that it does not feel skin. */
    final boolean worn;

    private HeartReading(int bpm, boolean worn) {
        this.bpm = bpm;
        this.worn = worn;
    }

    private static final int WIDE = 1;
    private static final int TOUCHES = 1 << 1;
    private static final int KNOWS_TOUCH = 1 << 2;
    private static final int MOST_BPM = 250;

    /** Null for a message that is too short to hold a heart rate. */
    static HeartReading of(byte[] message) {
        if (message == null || message.length < 2) return null;
        int flags = message[0];
        boolean wide = (flags & WIDE) != 0;
        if (wide && message.length < 3) return null;
        int bpm = message[1] & 0xff;
        if (wide) bpm |= (message[2] & 0xff) << 8;
        return new HeartReading(bpm > MOST_BPM ? 0 : bpm, (flags & KNOWS_TOUCH) == 0 || (flags & TOUCHES) != 0);
    }
}
