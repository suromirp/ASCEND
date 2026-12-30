package app.ascend.training;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.util.List;

/**
 * The routing data on this phone: one complete version, and perhaps a newer one that is still coming in. A version only
 * counts once every file has the right checksum. No Android in here.
 */
final class RouteData {
    static final class Item {
        final String name;
        /** What the file is called where it comes from: with a date, so a new version never takes the place of an old one. */
        final String from;
        final long bytes;
        final String sha256;

        Item(String name, String from, long bytes, String sha256) {
            this.name = name;
            this.from = from;
            this.bytes = bytes;
            this.sha256 = sha256;
        }
    }

    /** Gives the bytes of a file, called as in `Item.from`, after the first `skip`. */
    interface Source {
        InputStream open(String file, long skip) throws IOException;
    }

    /** Hears how much is in, and says whether to go on. */
    interface Watch {
        boolean goOn(long have);
    }

    enum Outcome { READY, STOPPED, DAMAGED }

    private static final String INDEX = "index.json";
    private static final String COMING = "coming";
    private static final String READY = "ready";
    private static final String OLD = "old";
    private final File root;

    RouteData(File root) {
        this.root = root;
    }

    /** A list of a shape this app knows, for the words this app knows. */
    static boolean fits(int format, int tagVersion, int ours) {
        return format == 1 && tagVersion == ours;
    }

    /** The folder with a complete version, or null. */
    File ready() {
        File done = new File(root, READY);
        return new File(done, INDEX).isFile() ? done : null;
    }

    /** The list that belongs to the complete version, or null. */
    String readyIndex() {
        return read(ready());
    }

    /** The list of a version that is not in yet, or null. */
    String comingIndex() {
        return read(new File(root, COMING));
    }

    long comingBytes() {
        return size(new File(root, COMING));
    }

    /**
     * Fetches what is missing. What is in already stays, also after a break, as long as it belongs to the same list. The
     * version is not used before `use`.
     */
    Outcome fetch(String index, List<Item> items, Source source, Watch watch) throws IOException {
        File coming = new File(root, COMING);
        if (!index.equals(read(coming))) {
            wipe(coming);
            if (!coming.mkdirs() && !coming.isDirectory()) throw new IOException("no folder");
            Files.write(new File(coming, INDEX).toPath(), index.getBytes(StandardCharsets.UTF_8));
        }
        long before = 0;
        for (Item item : items) {
            if (!item.name.matches("[A-Za-z0-9_]+\\.rd5") || !item.from.matches("[A-Za-z0-9_-]+\\.rd5")) throw new IOException("strange name");
            File file = new File(coming, item.name);
            if (file.length() > item.bytes) Files.delete(file.toPath());
            if (file.length() < item.bytes && !fill(file, item, source, watch, before)) return Outcome.STOPPED;
            if (!item.sha256.equals(sha256(file))) {
                Files.deleteIfExists(file.toPath());
                return Outcome.DAMAGED;
            }
            before += item.bytes;
        }
        return Outcome.READY;
    }

    /** Puts the version that came in at the place of the old one. Not while a route is being worked out. */
    void use() throws IOException {
        File coming = new File(root, COMING);
        File done = new File(root, READY);
        File old = new File(root, OLD);
        wipe(old);
        if (done.exists()) Files.move(done.toPath(), old.toPath(), StandardCopyOption.ATOMIC_MOVE);
        Files.move(coming.toPath(), done.toPath(), StandardCopyOption.ATOMIC_MOVE);
        wipe(old);
    }

    /** The phone stopped between the two moves of `use`: the old version is put back. */
    void repair() {
        File old = new File(root, OLD);
        if (!old.exists()) return;
        if (ready() == null && old.renameTo(new File(root, READY))) return;
        wipe(old);
    }

    void wipeAll() {
        wipe(root);
    }

    private static boolean fill(File file, Item item, Source source, Watch watch, long before) throws IOException {
        long have = file.length();
        if (!watch.goOn(before + have)) return false;
        try (InputStream in = source.open(item.from, have); FileOutputStream out = new FileOutputStream(file, true)) {
            byte[] piece = new byte[64 * 1024];
            for (int n = in.read(piece); n >= 0; n = in.read(piece)) {
                if (have + n > item.bytes) throw new IOException("longer than it should be");
                out.write(piece, 0, n);
                have += n;
                if (!watch.goOn(before + have)) return false;
            }
        }
        if (have < item.bytes) throw new IOException("shorter than it should be");
        return true;
    }

    private static String sha256(File file) throws IOException {
        MessageDigest digest;
        try {
            digest = MessageDigest.getInstance("SHA-256");
        } catch (java.security.NoSuchAlgorithmException never) {
            throw new IOException(never);
        }
        try (InputStream in = new FileInputStream(file)) {
            byte[] piece = new byte[64 * 1024];
            for (int n = in.read(piece); n >= 0; n = in.read(piece)) digest.update(piece, 0, n);
        }
        StringBuilder hex = new StringBuilder();
        for (byte b : digest.digest()) hex.append(String.format("%02x", b));
        return hex.toString();
    }

    private static String read(File folder) {
        if (folder == null) return null;
        try {
            return new String(Files.readAllBytes(new File(folder, INDEX).toPath()), StandardCharsets.UTF_8);
        } catch (IOException none) {
            return null;
        }
    }

    private static long size(File folder) {
        long sum = 0;
        File[] files = folder.listFiles();
        if (files != null) for (File file : files) if (file.getName().endsWith(".rd5")) sum += file.length();
        return sum;
    }

    private static void wipe(File file) {
        File[] files = file.listFiles();
        if (files != null) for (File inside : files) wipe(inside);
        file.delete();
    }
}
