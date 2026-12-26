// The last route that stood on the map, so that a new search does not leave the map empty, and a failed one gives
// you back what you had.

import { useState } from 'react';
import type { RouteStyle } from '../../../models/route';
import type { RouteLike } from '../../../engine/route/startTray';

export function useLastShown(route: RouteLike | undefined, style: RouteStyle | undefined) {
  const [last, setLast] = useState<{ style: RouteStyle; points: RouteLike['points']; route: RouteLike }>();
  if (route && style && route.points !== last?.points) setLast({ style, points: route.points, route });
  return last;
}
