// The loop that stood on the screen comes back after a failed search only when it is still true: asked from the same
// start as the card that is marked now, for the same training and way. Else the screen has no loop. Pure.

import type { RoutePoint, RouteStyle } from '../../models/route';
import { metersBetween } from './routeGeometry';
import type { RouteLike } from './startTray';

/** The phone never says the same spot twice. */
const SAME_ASK_M = 150;
// A card belongs to a loop when the loop was asked from this close to it.
const BY_CARD_M = 150;

export interface LastShown {
  // Which training and way, as text.
  scope: string;
  // The start that was asked for this loop, not where the planner let it begin.
  at: RoutePoint;
  style: RouteStyle;
  points: RouteLike['points'];
  route: RouteLike;
  // Its heights came from the Mapterhorn tiles, so their licence stays beside the map.
  heights?: boolean;
}

export function handedBack(last: LastShown | undefined, now: { scope: string; at: RoutePoint | undefined }): LastShown | undefined {
  return last && now.at && last.scope === now.scope && metersBetween(last.at, now.at) <= SAME_ASK_M ? last : undefined;
}

/** The card of the place the last loop came from, when another one is marked now: the way back to it. */
export function cardToGoBack<T extends { point: RoutePoint; chosen: boolean; locate?: boolean }>(cards: readonly T[], last: LastShown | undefined, now: { scope: string; at: RoutePoint | undefined }): T | undefined {
  if (!last || last.scope !== now.scope || handedBack(last, now)) return undefined;
  const near = cards.filter((c) => !c.chosen && !c.locate && metersBetween(c.point, last.at) <= BY_CARD_M);
  return near.sort((a, b) => metersBetween(a.point, last.at) - metersBetween(b.point, last.at))[0];
}
