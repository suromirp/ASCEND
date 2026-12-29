// Loops found earlier, per start place and question: coming back to a place shows them at once, without a call.
// They are kept on this device for KEPT_SEARCH_DAYS and never in a backup (storage/route/searchMemory.ts). Pure.

import type { RoutePoint } from '../../models/route';
import { metersBetween } from './routeGeometry';
import type { RoutePlans } from './planner/planInput';
import { takeBetter } from './earlyLoop';

// The phone never says the same spot twice.
const SAME_START_M = 40;
export const REMEMBERED_MAX = 12;
// After this many days a place is asked again: paths change, and where you started is not kept longer than it helps.
export const KEPT_SEARCH_DAYS = 3;

export interface RememberedSearch {
  // Everything about the question but the start point.
  question: string;
  at: RoutePoint;
  plans: RoutePlans;
  // When the answer came, as an ISO time; an entry without one is not kept past the visit.
  keptAt?: string;
  // The app version and language the answer was made in: its sentences and shape are only good for those.
  stamp?: string;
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

// What may still be shown: found at most KEPT_SEARCH_DAYS ago, and not in the future (a clock that was set back).
export function freshSearches(list: readonly RememberedSearch[], now: Date): RememberedSearch[] {
  return list.filter((e) => {
    const age = now.getTime() - Date.parse(e.keptAt ?? '');
    return Number.isFinite(age) && age >= 0 && age <= KEPT_SEARCH_DAYS * 86_400_000;
  });
}

const isPoint = (v: unknown): v is RoutePoint => {
  const p = v as RoutePoint | null;
  return !!p && Number.isFinite(p.lat) && Number.isFinite(p.lon);
};

const isOutcome = (v: unknown): boolean => !!v && typeof (v as { ok?: unknown }).ok === 'boolean';

// What storage gives back, read as a list: anything that is not a whole entry of this app version and language is
// left out.
export function readKeptSearches(stored: unknown, now: Date, stamp: string): RememberedSearch[] {
  if (!Array.isArray(stored)) return [];
  const entries = stored.filter(
    (e: Partial<RememberedSearch> | null): e is RememberedSearch =>
      !!e && typeof e.question === 'string' && isPoint(e.at) && typeof e.keptAt === 'string' && e.stamp === stamp && !!e.plans && isOutcome(e.plans.simple) && isOutcome(e.plans.adventure),
  );
  // Nothing is on the screen yet, so an answer kept with a better route beside it opens on that one.
  return freshSearches(entries, now).slice(0, REMEMBERED_MAX).map((e) => (e.plans.better ? { ...e, plans: takeBetter(e.plans) } : e));
}

// Without the entry of this place and question, for a search that is asked anew.
export function withoutSearch(list: readonly RememberedSearch[], question: string, at: RoutePoint): RememberedSearch[] {
  return list.filter((e) => !same(e, question, at));
}

// What goes to storage: not an answer made with an old area map, because that map is fetched again.
export function searchesToStore(list: readonly RememberedSearch[], now: Date): RememberedSearch[] {
  return freshSearches(list, now).filter((e) => !e.plans.map);
}
