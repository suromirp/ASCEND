package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Random;

import org.junit.Assume;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

public class RunLogTest {
    private static final double M_LAT = 1 / 111_195.0;
    private static final double M_LON = M_LAT / Math.cos(Math.toRadians(54));
    private static final long START = 1_790_000_000_000L;

    @Rule public TemporaryFolder folder = new TemporaryFolder();

    // A made-up square in the sea. You run it with a wobbling place, cut across a corner and lose the gps once.
    private File run(boolean cutOff) throws IOException {
        double[] lat = {54, 54 + 600 * M_LAT, 54 + 600 * M_LAT, 54, 54};
        double[] lon = {4, 4, 4 + 600 * M_LON, 4 + 600 * M_LON, 4};
        List<RouteFollower.Cue> cues = Arrays.asList(new RouteFollower.Cue("right", 600, 600), new RouteFollower.Cue("right", 1200, 1200), new RouteFollower.Cue("right", 1800, 1800));
        RouteFollower follower = new RouteFollower(lat, lon, cues, 8);
        RunLog log = RunLog.open(folder.getRoot(), START);
        log.head(START, "Phone \"X\"", 90, "{\"kind\":\"tone\"}");
        log.route(lat, lon, cues, 8);
        Random random = new Random(3);
        double[][] way = {{0, 0}, {0, 600}, {600, 600}, {600, 300}, {760, 300}, {760, 100}, {600, 100}, {600, 0}, {0, 0}};
        long ms = 0;
        for (int i = 1; i < way.length; i++) {
            double length = Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]);
            float bearing = (float) ((Math.toDegrees(Math.atan2(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1])) + 360) % 360);
            for (double d = 0; d < length; d += 2.8) {
                ms += 1000;
                if (i == 2 && d > 450 && d < 560) {
                    if (ms % 5000 == 0) {
                        String sound = follower.tick(ms);
                        log.tick(ms, 0.6, "on", follower.alongM(), sound);
                    }
                    continue;
                }
                double y = 54 + (way[i - 1][1] + (way[i][1] - way[i - 1][1]) * d / length + random.nextGaussian() * 2) * M_LAT;
                double x = 4 + (way[i - 1][0] + (way[i][0] - way[i - 1][0]) * d / length + random.nextGaussian() * 2) * M_LON;
                float accuracy = 4 + random.nextFloat() * 5;
                float speed = 2.8f + random.nextFloat() * 0.1f;
                follower.late(0.6);
                String sound = follower.fix(y, x, accuracy, speed, bearing, ms);
                log.place(ms, null, 0, 0.6, y, x, accuracy, speed, bearing, "on", follower.alongM(), sound);
                if (sound != null) log.heard(ms, sound, "tone", null);
                log.heart(ms + 300, 150, true);
            }
        }
        if (!cutOff) log.close(ms, "app", 88);
        return new File(folder.getRoot(), log.name);
    }

    @Test
    public void aReplayGivesTheSameSounds() throws IOException {
        RunReplay replay = RunReplay.of(run(false));
        assertEquals(replay.report(), 7, replay.then.size());
        assertTrue(replay.report(), replay.then.toString().contains("lost") && replay.then.toString().contains("off"));
        assertTrue(replay.report(), replay.same());
        assertTrue(replay.report(), replay.missed().isEmpty());
        assertTrue(replay.report().contains("End: app, battery 88%"));
    }

    // The strap writes between the places: every heart rate as it came, a gap as a gap, and the cues stay the same.
    @Test
    public void theHeartRateStandsBesideTheRun() throws IOException {
        long startedMs = 5000;
        RunLog log = RunLog.open(folder.getRoot(), START);
        double[] lat = {54, 54 + 600 * M_LAT};
        double[] lon = {4, 4};
        log.route(lat, lon, Collections.emptyList(), 8);
        HeartLog.heard(startedMs, message(0x16, 99));
        HeartLog.open(log, startedMs);
        HeartLog.phase(startedMs + 100, "searching");
        HeartLog.phase(startedMs + 200, "searching");
        for (int s = 1; s <= 60; s++) {
            if (s > 20 && s <= 50) continue;
            HeartLog.phase(startedMs + s * 1000L, "on");
            HeartLog.heard(startedMs + s * 1000L, s == 60 ? message(0x14, 0) : message(0x16, 100 + s));
        }
        HeartLog.close();
        HeartLog.heard(startedMs + 61_000, message(0x16, 99));
        log.close(100_000, "app", 88);
        HeartLog.open(log, startedMs);
        HeartLog.heard(startedMs + 62_000, message(0x16, 99));
        HeartLog.close();

        File file = new File(folder.getRoot(), log.name);
        String text = new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8);
        assertTrue(text, text.contains("{\"ms\":1000,\"heart\":101}\n"));
        assertTrue(text, text.contains("{\"ms\":60000,\"heart\":0,\"loose\":1}\n"));
        assertFalse(text, text.contains("\"heart\":99"));
        assertEquals(text, 2, text.split("strap ", -1).length - 1);
        String report = RunReplay.of(file).report();
        assertTrue(report, report.contains("Heart rate: 29 messages with a number and 1 without, 1 without skin, first 0:01, last 0:59, longest gap 41 s, 2 gaps over 5 s"));
        assertFalse(report, report.contains("\"heart\""));
    }

    private static HeartReading message(int flags, int bpm) { return HeartReading.of(new byte[] {(byte) flags, (byte) bpm}); }

    @Test
    public void aReplayFollowsTheOtherWayYouChose() throws IOException {
        double[] lat = {54, 54 + 600 * M_LAT, 54 + 600 * M_LAT, 54};
        double[] lon = {4, 4, 4 + 600 * M_LON, 4};
        double[] left = {4, 4, 4 - 600 * M_LON, 4};
        List<RouteFollower.Cue> rightCue = Collections.singletonList(new RouteFollower.Cue("right", 600, 600));
        List<RouteFollower.Cue> leftCue = Collections.singletonList(new RouteFollower.Cue("left", 600, 600));
        RouteFollower follower = new RouteFollower(lat, lon, rightCue, 8);
        RunLog log = RunLog.open(folder.getRoot(), START);
        log.route(lat, lon, rightCue, 8);
        for (int m = 0; m < 700; m += 3) {
            long ms = 1000 + m / 3 * 1000L;
            if (m == 300) {
                RouteFollower other = new RouteFollower(lat, left, leftCue, 8);
                other.goOnFrom(follower, 600);
                follower = other;
                log.route(ms, 600, lat, left, leftCue, 8, new int[0]);
            }
            double y = 54 + Math.min(600, m) * M_LAT;
            double x = 4 - Math.max(0, m - 600) * M_LON;
            follower.late(0.6);
            String sound = follower.fix(y, x, 5, 3, m < 600 ? 0 : 270, ms);
            log.place(ms, null, 0, 0.6, y, x, 5, 3, m < 600 ? 0 : 270, "on", follower.alongM(), sound);
        }
        log.close(300_000, "app", 88);
        RunReplay replay = RunReplay.of(new File(folder.getRoot(), log.name));
        assertEquals(replay.report(), 1, replay.now.size());
        assertEquals("left", replay.now.get(0).key);
        assertTrue(replay.report(), replay.same());
        assertTrue(replay.report(), replay.missed().isEmpty());
    }

    @Test
    public void aLogThatWasCutOffKeepsWhatWasWritten() throws IOException {
        File file = run(true);
        Files.write(file.toPath(), "{\"ms\":99,\"la".getBytes(StandardCharsets.UTF_8), java.nio.file.StandardOpenOption.APPEND);
        RunReplay replay = RunReplay.of(file);
        assertTrue(replay.same());
        assertTrue(replay.report().contains("cut off"));
    }

    @Test
    public void nothingIsWrittenAfterTheEnd() throws IOException {
        File file = run(false);
        long length = file.length();
        RunLog log = RunLog.open(folder.getRoot(), START + 1000);
        log.close(0, "app", 1);
        long closed = new File(folder.getRoot(), log.name).length();
        log.event(1, "late");
        log.close(2, "app", 1);
        assertEquals(closed, new File(folder.getRoot(), log.name).length());
        assertEquals(length, file.length());
    }

    @Test
    public void listsNewestFirstAndDropsWhatIsTwoWeeksOld() throws IOException {
        for (long day : new long[] {0, 1, 20}) RunLog.open(folder.getRoot(), START + day * 86_400_000L).close(0, "app", 1);
        folder.newFile("something-else.txt");
        List<File> kept = RunLog.kept(folder.getRoot(), START + 14 * 86_400_000L + 1000);
        assertEquals(2, kept.size());
        assertEquals(START + 20 * 86_400_000L, RunLog.startedMs(kept.get(0).getName()));
        assertEquals(3, folder.getRoot().list().length);
        assertTrue(RunLog.kept(new File(folder.getRoot(), "nowhere"), START).isEmpty());
    }

    @Test
    public void aNameNeverLeadsOutOfTheFolder() throws IOException {
        File file = run(false);
        assertNotNull(RunLog.named(folder.getRoot(), file.getName()));
        folder.newFile("secret.txt");
        for (String name : new String[] {null, "", "secret.txt", "../" + file.getName(), "ascend-loop-20260101-000000.txt"}) assertNull(name, RunLog.named(folder.getRoot(), name));
    }

    @Test
    public void saysMetresOnlyWhenTheyAreSure() {
        assertEquals(20, SpokenMetres.of(22.4, 2.8, 5, 1));
        assertEquals(40, SpokenMetres.of(45, 5.6, 12, 1));
        assertEquals(0, SpokenMetres.of(22.4, 2.8, 13, 1));
        assertEquals(0, SpokenMetres.of(22.4, 2.8, Double.NaN, 1));
        assertEquals(0, SpokenMetres.of(12, 2.8, 5, 1));
        assertEquals(0, SpokenMetres.of(-10, 2.8, 5, 1));
        assertEquals(0, SpokenMetres.of(Double.NaN, 2.8, 5, 1));
        assertEquals(0, SpokenMetres.of(22.4, 2.8, 5, 3.5));
        assertEquals(0, SpokenMetres.of(22.4, 2.8, 5, Double.POSITIVE_INFINITY));
        assertEquals("Links", new CuePlayer.Sound(null, "Links", "Over {m} meter links", -1).words(0));
        assertEquals("Over 20 meter links", new CuePlayer.Sound(null, "Links", "Over {m} meter links", -1).words(20));
        assertEquals("Links", new CuePlayer.Sound(null, "Links", null, -1).words(20));
    }

    @Test
    public void theFollowerKnowsHowFarTheTurnIs() {
        RouteFollower follower = new RouteFollower(new double[] {54, 54 + 400 * M_LAT, 54 + 400 * M_LAT}, new double[] {4, 4, 4 + 400 * M_LON},
            Arrays.asList(new RouteFollower.Cue("right", 400, 400)), 8);
        long ms = 0;
        for (double y = 0; y < 500; y += 2.8) {
            String sound = follower.fix(54 + y * M_LAT, 4, 5, 2.8, 0, ms += 1000);
            if (sound == null) {
                assertTrue(Double.isNaN(follower.toTurnM()));
                continue;
            }
            assertEquals("right", sound);
            assertEquals(400 - y, follower.toTurnM(), 1);
            return;
        }
        assertFalse("no sound", true);
    }

    // For a log from a real phone, which stays outside the repository:
    // ASCEND_RUN_LOG=/path/to/log.txt ./gradlew :app:testDebugUnitTest --tests '*RunLogTest*' --rerun
    // The report stands beside the log.
    @Test
    public void replaysYourOwnLog() throws IOException {
        String path = System.getenv("ASCEND_RUN_LOG");
        Assume.assumeTrue(path != null && !path.isEmpty());
        Files.write(new File(path + ".report.txt").toPath(), RunReplay.of(new File(path)).report().getBytes(StandardCharsets.UTF_8));
    }
}
