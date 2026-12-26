// The last loop that stood on the map, with the start it was asked from, so that a new search does not leave the map
// empty and a failed one can give it back (engine/route/lastShown.ts).

import { useState } from 'react';
import type { RoutePoint, RouteStyle } from '../../../models/route';
import type { RouteLike } from '../../../engine/route/startTray';
import type { LastShown } from '../../../engine/route/lastShown';

export function useLastShown(route: RouteLike | undefined, style: RouteStyle | undefined, scope: string, at: RoutePoint | undefined, heights?: boolean) {
  const [last, setLast] = useState<LastShown>();
  if (route && style && at && (route.points !== last?.points || scope !== last.scope || heights !== last.heights)) setLast({ scope, at, style, points: route.points, route, heights });
  return last;
}
