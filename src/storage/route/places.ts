// Places and saved routes under two meta keys. Reading never throws. Every write reads the
// current state and writes all in one transaction, writes run one after another, and a failed
// read never counts as "no places", so nothing is written then. Nothing here touches the plan or
// a log.

import { getDB } from '../core/database';
import { migratePlaces, readPlace, readPlaceList, readSavedRoute, readSavedRouteList, routesOfPlaces } from '../core/migrationsPlaces';
import { homeFromStartPoint, homeOf, withHomePoint } from '../../engine/route/places';
import { validStartPoint } from '../../engine/route/routeStart';
import type { Place, PlaceSource, SavedRoute, SavedRouteChoice } from '../../models/place';
import { keepAtPlace, keepWatchTrack, type KeepAtPlace, type WatchKeep } from '../../engine/route/placeRoutes';
import type { RoutePoint } from '../../models/route';
import { todayISO } from '../../utils/dates';
import { forgetPlaceChoices } from './startPlaceChoice';
import { forgetSearches } from './searchMemory';

export const PLACES_KEY = 'places';
export const SAVED_ROUTES_KEY = 'savedRoutes';
// The old key of the fixed point. It disappears in the migration to "Thuis"; `backupClean` still
// removes it from old settings.
export const OLD_START_POINT_KEY = 'routeStartPoint';

// What storage needs; tests pass their own to replay a failure halfway.
export interface PlacesMeta {
  get: (key: string) => Promise<unknown>;
  // All or nothing: puts and deletes in one transaction.
  write: (puts: Record<string, unknown>, deletes?: readonly string[]) => Promise<void>;
}

const metaRepo: PlacesMeta = {
  get: async (key) => (await getDB()).get('meta', key),
  write: async (puts, deletes = []) => {
    const db = await getDB();
    const tx = db.transaction('meta', 'readwrite');
    await Promise.all([
      ...Object.entries(puts).map(([key, value]) => tx.store.put(value, key)),
      ...deletes.map((key) => tx.store.delete(key)),
      tx.done,
    ]);
  },
};

// For screens that want to know places or routes changed. Only after a successful write.
const listeners = new Set<() => void>();
export function subscribePlaceStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function changed(meta: PlacesMeta) {
  if (meta !== metaRepo) return;
  for (const l of [...listeners]) {
    try { l(); } catch {/* A listener that throws must not stop the others. */}
  }
}

// Each write waits for the previous one, also a failed one.
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

interface Store {
  places: Place[];
  routes: SavedRoute[];
}

// Throws when storage does not answer; only writes and `readPlaceStore` use it.
async function readStore(meta: PlacesMeta): Promise<Store> {
  const [places, routes] = await Promise.all([meta.get(PLACES_KEY), meta.get(SAVED_ROUTES_KEY)]);
  const list = readPlaceList(places);
  return { places: list, routes: routesOfPlaces(readSavedRouteList(routes), list) };
}

export type PlaceStoreRead = ({ ok: true } & Store) | { ok: false; places: []; routes: [] };

// For a screen that must tell "no places yet" from "could not read".
export async function readPlaceStore(meta: PlacesMeta = metaRepo): Promise<PlaceStoreRead> {
  try {
    return { ok: true, ...(await readStore(meta)) };
  } catch {
    return { ok: false, places: [], routes: [] };
  }
}

export async function loadPlaces(meta: PlacesMeta = metaRepo): Promise<Place[]> {
  return (await readPlaceStore(meta)).places;
}

export async function loadSavedRoutes(meta: PlacesMeta = metaRepo): Promise<SavedRoute[]> {
  return (await readPlaceStore(meta)).routes;
}

// Read, compute, write. `change` returns undefined when there is nothing to do or the input is
// invalid. The result says whether the state is now as asked.
function update(meta: PlacesMeta, change: (store: Store) => { puts: Record<string, unknown>; deletes?: string[] } | 'same' | undefined): Promise<boolean> {
  return serial(async () => {
    try {
      const next = change(await readStore(meta));
      if (next === undefined) return false;
      if (next === 'same') return true;
      await meta.write(next.puts, next.deletes);
      changed(meta);
      return true;
    } catch {
      return false;
    }
  });
}

// Adds or updates a place by id. A new "Thuis" turns the previous one into an ordinary place.
export function savePlace(place: Place, meta: PlacesMeta = metaRepo): Promise<boolean> {
  const valid = readPlace(place);
  if (!valid) return Promise.resolve(false);
  return update(meta, ({ places }) => {
    const others = places.filter((p) => p.id !== valid.id);
    const list = migratePlaces(valid.home ? [valid, ...others] : [...others, valid]).list ?? [];
    return { puts: { [PLACES_KEY]: list } };
  });
}

// Removing a place removes its routes in the same transaction. Logs never change; the screen
// asks about the routes.
export function removePlace(id: string, meta: PlacesMeta = metaRepo): Promise<boolean> {
  // A remembered choice that pointed to this place goes too.
  return removeFromStore(id, meta).then(async (ok) => {
    if (ok && meta === metaRepo) await forgetPlaceChoices(id);
    // The loops found from this place carry its exact point.
    if (ok && meta === metaRepo) return forgetSearches();
    return ok;
  });
}

function removeFromStore(id: string, meta: PlacesMeta): Promise<boolean> {
  return update(meta, ({ places, routes }) => {
    const gone = places.find((p) => p.id === id);
    if (!gone) return 'same';
    // Removing "Thuis" also removes the old key, or the point returns at the next start.
    return { puts: { [PLACES_KEY]: places.filter((p) => p.id !== id), [SAVED_ROUTES_KEY]: routes.filter((r) => r.placeId !== id) }, ...(gone.home ? { deletes: [OLD_START_POINT_KEY] } : {}) };
  });
}

// Adds or updates a route by id. Without its place it is not saved.
export function saveRoute(route: SavedRoute, meta: PlacesMeta = metaRepo): Promise<boolean> {
  const valid = readSavedRoute(route);
  if (!valid) return Promise.resolve(false);
  return update(meta, ({ places, routes }) => {
    if (!places.some((p) => p.id === valid.placeId)) return undefined;
    return { puts: { [SAVED_ROUTES_KEY]: [...routes.filter((r) => r.id !== valid.id), valid] } };
  });
}

// Read, decide and write in one queue step, so two quick taps never give two routes. `undefined`
// means reading or writing failed.
export function keepRouteAtPlace(
  input: Omit<Parameters<typeof keepAtPlace>[0], 'places' | 'routes'>,
  meta: PlacesMeta = metaRepo,
): Promise<KeepAtPlace | undefined> {
  return serial(async () => {
    try {
      const store = await readStore(meta);
      const result = keepAtPlace({ ...input, places: store.places, routes: store.routes });
      if (result.kind === 'new' || result.kind === 'same') {
        const valid = readSavedRoute(result.route);
        if (!valid) return undefined;
        await meta.write({ [SAVED_ROUTES_KEY]: [...store.routes.filter((r) => r.id !== valid.id), valid] });
        changed(meta);
      }
      return result;
    } catch {
      return undefined;
    }
  });
}

// Same one-step write for a track from a watch run. The track arrives as an argument and is not
// stored: only the route, and with "Bewaar als plek" the place. `undefined` means failure.
export function keepWatchRouteInStore(
  input: Omit<Parameters<typeof keepWatchTrack>[0], 'places' | 'routes'>,
  meta: PlacesMeta = metaRepo,
): Promise<WatchKeep | undefined> {
  return serial(async () => {
    try {
      const store = await readStore(meta);
      const result = keepWatchTrack({ ...input, places: store.places, routes: store.routes });
      if (result.kind === 'none' || result.kind === 'full') return result;
      const route = readSavedRoute(result.route);
      if (!route) return undefined;
      const puts: Record<string, unknown> = { [SAVED_ROUTES_KEY]: [...store.routes.filter((r) => r.id !== route.id), route] };
      if (result.kind === 'placed') {
        const place = readPlace(result.place);
        if (!place) return undefined;
        puts[PLACES_KEY] = migratePlaces([...store.places, place]).list ?? [];
      }
      await meta.write(puts);
      changed(meta);
      return result;
    } catch {
      return undefined;
    }
  });
}

// Sets the training on a saved route. Without the route nothing happens.
export function chooseSavedRoute(routeId: string, choice: SavedRouteChoice, meta: PlacesMeta = metaRepo): Promise<boolean> {
  return update(meta, ({ routes }) => {
    const route = routes.find((r) => r.id === routeId);
    if (!route) return undefined;
    const chosenFor = [...(route.chosenFor ?? []).filter((c) => c.plannedSessionId !== choice.plannedSessionId), choice];
    return { puts: { [SAVED_ROUTES_KEY]: routes.map((r) => (r.id === routeId ? { ...r, chosenFor } : r)) } };
  });
}

export function removeRoute(id: string, meta: PlacesMeta = metaRepo): Promise<boolean> {
  return update(meta, ({ routes }) => {
    if (!routes.some((r) => r.id === id)) return 'same';
    return { puts: { [SAVED_ROUTES_KEY]: routes.filter((r) => r.id !== id) } };
  });
}

// "Thuis" at this point: an existing one moves (name and routes stay), otherwise it is added.
// The old key goes in the same transaction, so two points never exist side by side.
export function setHomePoint(point: RoutePoint, source: PlaceSource, today: string = todayISO(), meta: PlacesMeta = metaRepo, address?: string): Promise<boolean> {
  return update(meta, ({ places }) => {
    const list = withHomePoint(places, point, today, source, address);
    return list ? { puts: { [PLACES_KEY]: list }, deletes: [OLD_START_POINT_KEY] } : undefined;
  });
}

// Removes "Thuis" with its routes and the old key in one transaction.
export function clearHome(meta: PlacesMeta = metaRepo): Promise<boolean> {
  return update(meta, ({ places, routes }) => {
    const home = homeOf(places);
    if (!home) return { puts: {}, deletes: [OLD_START_POINT_KEY] };
    return {
      puts: { [PLACES_KEY]: places.filter((p) => p.id !== home.id), [SAVED_ROUTES_KEY]: routes.filter((r) => r.placeId !== home.id) },
      deletes: [OLD_START_POINT_KEY],
    };
  });
}

// 'none': no old key. 'migrated': the old point is now "Thuis", or "Thuis" already existed, and
// the old key is gone. 'failed': nothing changed or the old key remains, and the next start
// retries.
export type HomeMigration = 'none' | 'migrated' | 'failed';

// Once at start: an old `routeStartPoint` without a "Thuis" becomes it. The old key goes only
// once "Thuis" reads back. A failed write keeps everything and a second run does nothing. Never
// throws.
export function migrateStartPointToHome(today: string = todayISO(), meta: PlacesMeta = metaRepo): Promise<HomeMigration> {
  return serial(async () => {
    try {
      const old = await meta.get(OLD_START_POINT_KEY);
      if (old === undefined) return 'none';
      const { places } = await readStore(meta);
      const home = homeFromStartPoint(old, today);
      // A broken old value was never a point: nothing to move.
      if (home && !homeOf(places)) {
        await meta.write({ [PLACES_KEY]: [home, ...places.filter((p) => p.id !== home.id)] });
        const back = homeOf((await readStore(meta)).places);
        const point = validStartPoint(back);
        if (!point || point.lat !== home.lat || point.lon !== home.lon) return 'failed';
      }
      await meta.write({}, [OLD_START_POINT_KEY]);
      return 'migrated';
    } catch {
      return 'failed';
    }
  });
}
