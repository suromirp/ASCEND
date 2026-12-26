// The last route that stood on the map, so that a new search does not leave the map empty.

import { useState } from 'react';
import type { RoutePoint, RouteStyle } from '../../../models/route';

export function useLastShown(route: { points: RoutePoint[] } | undefined, style: RouteStyle | undefined) {
  const [last, setLast] = useState<{ style: RouteStyle; points: RoutePoint[] }>();
  if (route && style && route.points !== last?.points) setLast({ style, points: route.points });
  return last;
}
