// Loops found earlier in this visit, per start place and question: coming back to a place shows them at once, without
// a call. In memory only, so nothing is stored about where you were. Pure.

import type { RoutePoint } from '../../models/route';
import { metersBetween } from './routeGeometry';
import type { RoutePlans } from './planner/planInput';

// The phone never says the same spot twice.
export const SAME_START_M = 40;
export const REMEMBERED_MAX = 12;

export interface RememberedSearch {
  // Everything about the question but the start point.
  question: string;
  at: RoutePoint;
  plans: RoutePlans;
}

// Only a whole answer: a loop, the map was there and no part failed on a slow or silent service.
export function worthRemembering(plans: RoutePlans): boolean {
  const loops = [plans.simple, plans.adventure];
  return !plans.more && plans.map !== 'none' && loops.some((o) => o.ok) && !loops.some((o) => !o.ok && (o.reason === 'timeout' || o.reason === 'offline' || o.reason === 'error'));
}

const same = (e: RememberedSearch, question: string, at: RoutePoint): boolean => e.question === question && metersBetween(e.at, at) <= SAME_START_M;

export function recallSearch(list: readonly RememberedSearch[], question: string, at: RoutePoint): RoutePlans | undefined {
  return list.find((e) => same(e, question, at))?.plans;
}

// The newest first; the oldest drops out.
export function rememberSearch(list: readonly RememberedSearch[], entry: RememberedSearch): RememberedSearch[] {
  return [entry, ...list.filter((e) => !same(e, entry.question, entry.at))].slice(0, REMEMBERED_MAX);
}
