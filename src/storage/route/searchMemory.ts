// The loops found per start place (engine/route/searchMemory.ts). They carry exact points, so they stay on this
// device, never in the backup of ASCEND, for KEPT_SEARCH_DAYS: after that they are also removed from storage, at the
// start of the app. Wiping everything, removing or moving "Thuis" and removing a place wipe them too. Never throws.

import { MetaRepo } from '../core/database';
import { afterWipe } from '../core/databaseBackupWrites';
import { readKeptSearches, recallSearch, rememberSearch, searchesToStore, freshSearches, withoutSearch, worthRemembering, REMEMBERED_MAX, type RememberedSearch } from '../../engine/route/searchMemory';
import type { RoutePlans } from '../../engine/route/planner/planInput';
import type { RoutePoint } from '../../models/route';
import { language } from '../../text/language';
import { withTimeout } from '../../utils/withTimeout';

const KEY = 'routeSearchMemory';
// Reading the kept loops may not hold up a search.
const WAKE_LIMIT_MS = 1_500;
// Goes up when the shape of an answer changes without a new app version, as in a test build.
const KEPT_VERSION = 1;

// An answer holds sentences and a shape: both are only good in the app version and language that made it.
const stampNow = (): string => `${KEPT_VERSION}|${typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'}|${language()}`;

let list: RememberedSearch[] = [];
let awake = false;
let waking: Promise<void> | undefined;
// Counts every wipe, so a read that was under way does not bring back what was wiped.
let wipes = 0;
// Writes one at a time, so the last one wins.
let chain: Promise<unknown> = Promise.resolve();

function store(now: Date): Promise<boolean> {
  const next = chain.then(async () => {
    const keep = searchesToStore(list, now);
    try {
      if (keep.length > 0) await MetaRepo.set(KEY, keep);
      else await MetaRepo.delete(KEY);
      return true;
    } catch {
      return false;
    }
  });
  chain = next;
  return next;
}

// Wiping everything also forgets these from memory, so a later answer does not write the old starts back.
afterWipe(() => {
  list = [];
  wipes += 1;
});

export const rememberedPlans = (question: string, at: RoutePoint, now = new Date()): RoutePlans | undefined => recallSearch(freshSearches(list, now), question, at);

export const searchesAwake = (): boolean => awake;

// Reads the kept loops once per visit and removes from storage what is past its days, of another app version or
// language, or broken. What this visit already found stays in front. The app start calls it too, so the end date
// holds without opening a route.
export function wakeSearches(now = new Date()): Promise<void> {
  waking ??= (async () => {
    const before = wipes;
    try {
      const stored = await withTimeout(MetaRepo.get<unknown>(KEY), WAKE_LIMIT_MS);
      const kept = readKeptSearches(stored, now, stampNow());
      if (before === wipes) {
        list = kept.reduce((all, e) => (recallSearch(all, e.question, e.at) ? all : [...all, e]), list).slice(0, REMEMBERED_MAX);
        if (stored !== undefined && (!Array.isArray(stored) || stored.length !== kept.length)) await withTimeout(store(now), WAKE_LIMIT_MS);
      }
    } catch {
      // Without storage the loops of this visit still count.
    }
    awake = true;
  })();
  return waking;
}

export function keepSearch(question: string, at: RoutePoint, plans: RoutePlans, now = new Date()): void {
  if (!worthRemembering(plans)) return;
  list = rememberSearch(freshSearches(list, now), { question, at, plans, keptAt: now.toISOString(), stamp: stampNow() });
  void store(now);
}

// "Opnieuw" asks this place anew: the old answer must not come back when the new one is not kept.
export function dropSearch(question: string, at: RoutePoint, now = new Date()): void {
  if (!recallSearch(list, question, at)) return;
  list = withoutSearch(list, question, at);
  void store(now);
}

// Also what is stored. Whether the stored loops are gone now.
export function forgetSearches(): Promise<boolean> {
  list = [];
  wipes += 1;
  return store(new Date());
}
