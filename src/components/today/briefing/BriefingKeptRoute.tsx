// The place of the map in the Briefing with a route that is kept: the quiet map and one line of numbers. A tap on the
// map opens the start screen, where the route is changed or removed. It needs no search; only the map tiles can be
// missing.

import type { SessionRoute } from '../../../models/sessionRoute';
import type { RouteTarget } from '../../../models/route';
import type { MapBase, MapPhoto } from '../../../engine/route/routeMap';
import { BRIEFING_MAP_HEIGHT } from '../../../engine/route/routeSheet';
import { ROUTE_STYLE_NAME, sessionRouteFacts } from '../../../engine/route/sessionRoute';
import { RouteMap } from '../../route/RouteMap';
import { RunLoopButton } from '../../route/guide/RunLoopButton';
import type { MapShare } from '../../route/mapShare';

export function BriefingKeptRoute({ route, templateId, target, base, photo, onOpen, share, noRun }: {
  route: SessionRoute;
  templateId: string;
  // What the training asks of a loop, for the words about the climb.
  target?: RouteTarget;
  base: MapBase;
  photo: MapPhoto;
  onOpen: () => void;
  share: MapShare;
  // The screen's own main button already runs the route.
  noRun: boolean;
}) {
  return (
    <div className="flex flex-col gap-2" data-saved-route="">
      <RouteMap
        routes={[{ style: route.style, points: route.points }]}
        chosen={route.style}
        start={route.points[0]}
        base={base}
        photo={photo}
        onChoose={() => undefined}
        onStart={async () => ({ ok: false, line: '' })}
        height={BRIEFING_MAP_HEIGHT}
        onOpen={onOpen}
        share={share}
      />
      <p className="text-sm tabular-nums leading-snug" style={{ color: 'var(--color-ink)' }}>{ROUTE_STYLE_NAME[route.style]} · {sessionRouteFacts(route, target)}</p>
      {!noRun && <RunLoopButton points={route.points} templateId={templateId} />}
    </div>
  );
}
