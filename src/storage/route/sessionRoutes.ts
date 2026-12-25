// The route per planned training, one meta key listing them by PlannedSession.id. Reading never
// throws; writes are all or nothing, run one after another, and nothing is written when reading
// fails. Each write drops routes of trainings that no longer exist. Plan and logs are never
// touched.

import { getDB, PlannedSessionsRepo } from '../core/database';
import { afterWipe } from '../core/databaseBackupWrites';
import { readSessionRoute, readSessionRouteList } from '../core/migrationsSessionRoutes';
import { routesOfSessions, withoutSessionRoute, withSessionRoute } from '../../engine/route/sessionRoute';
import type { PlannedSession } from '../../models/training';
import type { SessionRoute } from '../../models/sessionRoute';

export const SESSION_ROUTES_KEY = 'sessionRoutes';

// What storage needs; tests pass their own to replay a failure halfway.
export interface SessionRoutesStore {
  get: () => Promise<unknown>;
  // All or nothing: the whole list in one transaction.
  put: (routes: SessionRoute[]) => Promise<void>;
  // The current planned trainings, for cleaning up; undefined or an error means no cleanup.
  sessions: () => Promise<readonly Pick<PlannedSession, 'id' | 'catchUp'>[] | undefined>;
}

const deviceStore: SessionRoutesStore = {
  get: async () => (await getDB()).get('meta', SESSION_ROUTES_KEY),
  put: async (routes) => {
    const db = await getDB();
    const tx = db.transaction('meta', 'readwrite');
    await Promise.all([tx.store.put(routes, SESSION_ROUTES_KEY), tx.done]);
  },
  sessions: () => PlannedSessionsRepo.getAll(),
};

// The last read or saved list, so Week, Today and the Briefing show the same.
let cache: SessionRoute[] | undefined;
const listeners = new Set<() => void>();
function notify(): void {
  for (const l of listeners) l();
}

export function subscribeSessionRoutes(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function peekSessionRoutes(): SessionRoute[] | undefined {
  return cache;
}

// After an import or wiping everything the next read comes from storage again.
export function forgetSessionRoutesCache(): void {
  cache = undefined;
  notify();
}

afterWipe(() => forgetSessionRoutesCache());

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

// Routes of rows that no longer exist: hidden on read and cleaned up at the next write. If the
// trainings cannot be read everything stays. Never touches a log.
async function withoutOrphans(store: SessionRoutesStore, list: SessionRoute[]): Promise<SessionRoute[]> {
  if (list.length === 0) return list;
  try {
    const sessions = await store.sessions();
    return sessions ? routesOfSessions(list, sessions) : list;
  } catch {
    return list;
  }
}

export async function loadSessionRoutes(store: SessionRoutesStore = deviceStore): Promise<SessionRoute[]> {
  try {
    const list = await withoutOrphans(store, readSessionRouteList(await store.get()));
    if (store === deviceStore) { cache = list; notify(); }
    return list;
  } catch {
    return cache ?? [];
  }
}

async function update(store: SessionRoutesStore, change: (routes: SessionRoute[], sessions: readonly Pick<PlannedSession, 'id' | 'catchUp'>[] | undefined) => SessionRoute[]): Promise<boolean> {
  return serial(async () => {
    try {
      const now = readSessionRouteList(await store.get());
      let sessions: readonly Pick<PlannedSession, 'id' | 'catchUp'>[] | undefined;
      try {
        sessions = await store.sessions();
      } catch {
        sessions = undefined;
      }
      const changed = change(now, sessions);
      const next = sessions ? routesOfSessions(changed, sessions) : changed;
      await store.put(next);
      if (store === deviceStore) { cache = next; notify(); }
      return true;
    } catch {
      return false;
    }
  });
}

// Replaces the old route of the same training. A broken route is not saved.
export function saveSessionRoute(session: Pick<PlannedSession, 'id' | 'catchUp'>, route: SessionRoute, store: SessionRoutesStore = deviceStore): Promise<boolean> {
  const valid = readSessionRoute({ ...route, plannedSessionId: session.id });
  if (!valid) return Promise.resolve(false);
  return update(store, (routes, sessions) => withSessionRoute(routes, session, valid, sessions));
}

export function removeSessionRoute(session: Pick<PlannedSession, 'id' | 'catchUp'>, store: SessionRoutesStore = deviceStore): Promise<boolean> {
  return update(store, (routes, sessions) => withoutSessionRoute(routes, session, sessions));
}
