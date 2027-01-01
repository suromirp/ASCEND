package app.ascend.training;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class RouteDataTest {
    @Rule public TemporaryFolder folder = new TemporaryFolder();
    private File root;
    private RouteData data;
    private final byte[] one = bytes(200_000, 1);
    private final byte[] two = bytes(300_000, 2);
    private final List<String> asked = new ArrayList<>();

    @Before
    public void begin() {
        root = new File(folder.getRoot(), "routes");
        data = new RouteData(root);
    }

    private static byte[] bytes(int count, int seed) {
        byte[] out = new byte[count];
        new java.util.Random(seed).nextBytes(out);
        return out;
    }

    private static RouteData.Item item(String name, byte[] content) throws Exception {
        StringBuilder hex = new StringBuilder();
        for (byte b : MessageDigest.getInstance("SHA-256").digest(content)) hex.append(String.format("%02x", b));
        return new RouteData.Item(name, name.replace(".rd5", "-2026-12-30.rd5"), content.length, hex.toString());
    }

    private List<RouteData.Item> items() throws Exception {
        return Arrays.asList(item("E0_N50.rd5", one), item("E5_N50.rd5", two));
    }

    private final RouteData.Source source = (name, from) -> {
        asked.add(name + "@" + from);
        byte[] all = name.startsWith("E0") ? one : two;
        return new ByteArrayInputStream(all, (int) from, all.length - (int) from);
    };

    @Test
    public void bringsInAVersionAndUsesItOnlyWhenAsked() throws Exception {
        assertEquals(RouteData.Outcome.READY, data.fetch("a", items(), source, (have) -> true));
        assertNull(data.ready());
        data.use();
        assertEquals("a", data.readyIndex());
        assertNull(data.comingIndex());
        assertEquals(one.length, new File(data.ready(), "E0_N50.rd5").length());
    }

    @Test
    public void goesOnWhereItStopped() throws Exception {
        assertEquals(RouteData.Outcome.STOPPED, data.fetch("a", items(), source, (have) -> have < 250_000));
        long in = data.comingBytes();
        assertTrue(in >= 250_000 && in < 500_000);
        asked.clear();
        assertEquals(RouteData.Outcome.READY, data.fetch("a", items(), source, (have) -> true));
        assertEquals(Arrays.asList("E5_N50-2026-12-30.rd5@" + (in - one.length)), asked);
    }

    @Test
    public void beginsAgainForAnotherList() throws Exception {
        data.fetch("a", items(), source, (have) -> have < 100_000);
        asked.clear();
        data.fetch("b", items(), source, (have) -> true);
        assertEquals("E0_N50-2026-12-30.rd5@0", asked.get(0));
    }

    @Test
    public void throwsADamagedFileAwayAndKeepsTheVersionInUse() throws Exception {
        data.fetch("a", items(), source, (have) -> true);
        data.use();
        byte[] wrong = two.clone();
        wrong[7]++;
        RouteData.Source bad = (name, from) -> name.startsWith("E0") ? source.open(name, from) : new ByteArrayInputStream(wrong);
        assertEquals(RouteData.Outcome.DAMAGED, data.fetch("b", items(), bad, (have) -> true));
        assertEquals("a", data.readyIndex());
        assertEquals(RouteData.Outcome.READY, data.fetch("b", items(), source, (have) -> true));
        data.use();
        assertEquals("b", data.readyIndex());
    }

    @Test
    public void aShortOrLongAnswerIsNoFile() throws Exception {
        RouteData.Source brief = (name, from) -> new ByteArrayInputStream(one, 0, 5_000);
        assertThrows(IOException.class, () -> data.fetch("a", items(), brief, (have) -> true));
        assertEquals(5_000, data.comingBytes());
        RouteData.Source longer = (name, from) -> new ByteArrayInputStream(bytes(400_000, 3));
        assertThrows(IOException.class, () -> data.fetch("a", items(), longer, (have) -> true));
        assertNull(data.ready());
    }

    @Test
    public void leavesDataForANewerAppAlone() {
        assertTrue(RouteData.fits(1, 11, 11));
        assertFalse(RouteData.fits(2, 11, 11));
        assertFalse(RouteData.fits(1, 12, 11));
    }

    @Test
    public void refusesAStrangeName() {
        assertThrows(IOException.class, () -> data.fetch("a", Arrays.asList(new RouteData.Item("../x.rd5", "x.rd5", 1, "")), source, (have) -> true));
        assertThrows(IOException.class, () -> data.fetch("a", Arrays.asList(new RouteData.Item("x.rd5", "../../x.rd5", 1, "")), source, (have) -> true));
    }

    @Test
    public void putsTheOldVersionBackWhenThePhoneStoppedHalfway() throws Exception {
        data.fetch("a", items(), source, (have) -> true);
        data.use();
        Files.move(new File(root, "ready").toPath(), new File(root, "old").toPath());
        data.repair();
        assertNotNull(data.ready());
        assertEquals("a", data.readyIndex());
    }

    @Test
    public void wipesEverything() throws Exception {
        data.fetch("a", items(), source, (have) -> true);
        data.use();
        data.wipeAll();
        assertNull(data.ready());
        assertEquals(0, data.comingBytes());
    }
}
