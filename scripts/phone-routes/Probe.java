package app.ascend.training;

import java.io.File;

import btools.mapaccess.PhysicalFile;

/**
 * Asks the routing data a few routes with the planner of the app, before it goes out. Made-up loops in towns all over the
 * country. Arguments: the folder with the data under the names of BRouter, and the folder with its rules.
 */
final class Probe {
    private static final String[] PLACES = { "3.61,51.50", "4.90,52.37", "5.70,50.85", "5.97,52.21", "6.57,53.22", "6.89,52.22", "5.11,52.09", "4.75,53.05" };

    public static void main(String[] args) throws Exception {
        File data = new File(args[0]);
        for (File file : data.listFiles()) if (file.getName().endsWith(".rd5")) PhysicalFile.checkFileIntegrity(file);
        for (String place : PLACES) {
            String[] at = place.split(",");
            double lon = Double.parseDouble(at[0]);
            double lat = Double.parseDouble(at[1]);
            String query = String.format(java.util.Locale.ROOT, "lonlats=%s|%.4f,%.4f|%.4f,%.4f|%s&profile=hiking-mountain&profile:consider_noise=1&profile:turnInstructionMode=2&alternativeidx=0&format=geojson", place, lon + 0.02, lat + 0.01, lon + 0.02, lat - 0.008, place);
            long began = System.nanoTime();
            RoutePlanner.Answer answer = RoutePlanner.ask(data, new File(args[1]), query, 5000);
            System.out.printf("%s: %d in %d ms, %d bytes%n", place, answer.status, (System.nanoTime() - began) / 1_000_000, answer.text.length());
            if (answer.status != 200 || !answer.text.contains("voicehints")) throw new IllegalStateException(answer.text.substring(0, Math.min(200, answer.text.length())));
        }
    }
}
