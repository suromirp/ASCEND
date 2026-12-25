// The route of one planned training, in a list of its own and not as a field on the PlannedSession: every write that
// puts back an earlier row would lose the field in silence. The id survives moving and swapping; a catch-up reads the
// route of its old row (`routeOfSession`).

import type { RoutePoint, RouteSource, RouteStyle } from './route';

export interface SessionRoute {
  plannedSessionId: string;
  style: RouteStyle;
  source: RouteSource;
  distanceM: number;
  ascentM: number;
  /** Simple loop with repeats: how often the same slope. */
  repeats?: number;
  /**
   * Straight distance in metres from your place to the foot of the slope, when a simple loop starts there. Older
   * routes lack it.
   */
  footStartM?: number;
  /** At most ROUTE_MAX_POINTS points, only position and elevation. */
  points: RoutePoint[];
  /** ISO date. */
  chosenAt: string;
}
