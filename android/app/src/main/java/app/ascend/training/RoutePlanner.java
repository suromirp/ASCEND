package app.ascend.training;

import java.io.File;
import java.util.List;
import java.util.Map;

import btools.router.FormatJson;
import btools.router.OsmNodeNamed;
import btools.router.OsmTrack;
import btools.router.RoutingContext;
import btools.router.RoutingEngine;
import btools.router.RoutingParamCollector;

/**
 * One question to BRouter on the kept data. The question and the answer are those of its public server, so the page
 * reads both the same way (src/integrations/brouter.ts). No Android in here.
 */
final class RoutePlanner {
    static final class Answer {
        final int status;
        final String text;

        Answer(int status, String text) {
            this.status = status;
            this.text = text;
        }
    }

    private RoutePlanner() {}

    /** Never throws. 400 with the words of BRouter when there is no route, 500 when something broke, such as damaged data. */
    static Answer ask(File data, File profiles, String query, long limitMs) {
        try {
            RoutingParamCollector reader = new RoutingParamCollector();
            Map<String, String> params = reader.getUrlParams("/brouter?" + query);
            String profile = params.remove("profile");
            String places = params.get("lonlats");
            if (profile == null || !profile.matches("[a-z-]+") || places == null) return new Answer(400, "no question");
            File rules = new File(profiles, profile + ".brf");
            if (!rules.isFile()) return new Answer(400, "no such profile");
            RoutingContext context = new RoutingContext();
            context.localFunction = rules.getAbsolutePath();
            context.memoryclass = 64;
            List<OsmNodeNamed> stops = reader.getWayPointList(places);
            reader.setParams(context, stops, params);
            RoutingEngine engine = new RoutingEngine(null, null, data, stops, context);
            engine.quite = true;
            engine.doRun(limitMs);
            if (engine.getErrorMessage() != null) return new Answer(400, engine.getErrorMessage());
            OsmTrack track = engine.getFoundTrack();
            return track == null ? new Answer(400, "no track found") : new Answer(200, new FormatJson(context).format(track));
        } catch (Throwable broken) {
            // Also when memory runs out: the page then asks the public server.
            return new Answer(500, String.valueOf(broken));
        }
    }
}
