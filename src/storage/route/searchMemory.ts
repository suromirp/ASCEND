// The loops found per start place (engine/route/searchMemory.ts). They carry exact points, so they stay on this
// device, never in a backup, for KEPT_SEARCH_DAYS; wiping the start point wipes them too. Never throws.

import { MetaRepo } from '../core/database';
import { REMEMBERED_MAX, freshSearches, readKeptSearches, recallSearch, rememberSearch, worthRemembering, type RememberedSearch } from '../../engine/route/searchMemory';
import type { RoutePlans } from '../../engine/route/planner/planInput';
import type { RoutePoint } from '../../models/route';
import { withTimeout } from '../../utils/withTimeout';

const KEY = 'routeSearchMemory';
// Reading the kept loops may not hold up a search.
const WAKE_LIMIT_MS = 1_500;

let list: RememberedSearch[] = [];
let awake = false;
let waking: Promise<void> | undefined;
// Counts every wipe, so a read that was under way does not bring back what was wiped.
let wipes = 0;

export const rememberedPlans = (question: string, at: RoutePoint, now = new Date()): RoutePlans | undefined => recallSearch(freshSearches(list, now), question, at);

export const searchesAwake = (): boolean => awake;

// Reads the kept loops once per visit. What this visit already found stays in front.
export function wakeSearches(now = new Date()): Promise<void> {
  waking ??= (async () => {
    const before = wipes;
    try {
      const kept = readKeptSearches(await withTimeout(MetaRepo.get<unknown>(KEY), WAKE_LIMIT_MS), now);
      if (before === wipes) list = kept.reduce((all, e) => (recallSearch(all, e.question, e.at) ? all : [...all, e]), list).slice(0, REMEMBERED_MAX);
    } catch {
      // Without storage the loops of this visit still count.
    }
    awake = true;
  })();
  return waking;
}

export function keepSearch(question: string, at: RoutePoint, plans: RoutePlans, now = new Date()): void {
  if (!worthRemembering(plans)) return;
  list = rememberSearch(freshSearches(list, now), { question, at, plans, keptAt: now.toISOString() });
  void MetaRepo.set(KEY, list).catch(() => undefined);
}

// Also what is stored. Whether the stored loops are gone now.
export async function forgetSearches(): Promise<boolean> {
  list = [];
  wipes += 1;
  try {
    await MetaRepo.delete(KEY);
    return true;
  } catch {
    return false;
  }
}
