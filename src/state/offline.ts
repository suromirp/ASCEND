// What this phone keeps for a run or hike without internet: the data for routes, and maps around places. One state for
// every screen, so a download goes on when you close the sheet.

import { useEffect, useSyncExternalStore } from 'react';
import type { KeptArea } from '../engine/route/keptMap';
import { hasOfflineKeeping } from '../integrations/deviceShell';
import { keepMap, keptAreas, keptId, onKeptAreas, removeKeptMap, wakeKeptMap, type KeepOutcome } from '../integrations/keptMap';
import { loadOpenHomes } from '../data/openPlaces/load';
import { isOffline } from '../integrations/routing';
import { homeAround } from '../engine/route/openPlaces';
import { offlineText } from '../text/offline';
import { checkPhoneRoutes, fetchRoutes, hasPhoneRoutes, lookForRoutes, removeRoutes, routesOnline, setRoutesOnline, stopFetching, wakePhoneRoutes, type FetchOutcome, type RouteDataList } from '../integrations/phoneRoutes';

export interface RoutesState {
  /** 'missing': the installed app is older than this part. */
  phase: 'missing' | 'looking' | 'none' | 'ready';
  ready?: RouteDataList;
  /** What there is to fetch: newer than `ready`, or the first. */
  offer?: RouteDataList;
  /** What is in of `offer`. */
  have: number;
  busy: boolean;
  metered: boolean;
  /** You had every route worked out online. */
  online: boolean;
  /** How the last download or removal ended; none after a good one. */
  trouble?: Exclude<FetchOutcome, 'ready' | 'busy' | 'stopped'>;
}

export interface MapsState {
  areas: readonly KeptArea[];
  busy?: { id: string; name: string; share: number; bytes: number };
  trouble?: Exclude<KeepOutcome, 'ready' | 'stopped'>;
}

const GLANCE_MS = 3_000;

let routes: RoutesState = { phase: 'looking', have: 0, busy: false, metered: false, online: false };
let maps: MapsState = { areas: [] };
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
const setRoutes = (next: Partial<RoutesState>) => {
  routes = { ...routes, ...next };
  tell();
};
const setMaps = (next: Partial<MapsState>) => {
  maps = { ...maps, ...next };
  tell();
};
const listen = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
onKeptAreas(() => setMaps({ areas: keptAreas() }));

const newer = (offer: RouteDataList | undefined, ready: RouteDataList | undefined) => (offer && offer.made > (ready?.made ?? '') ? offer : undefined);

async function glance(): Promise<void> {
  if (!hasPhoneRoutes()) return;
  try {
    const at = await checkPhoneRoutes();
    // A download of this page tells its own progress; one of a page that is gone runs on in the phone.
    setRoutes({ phase: at.ready ? 'ready' : 'none', ready: at.ready, metered: at.metered, online: routesOnline(), ...(fetching ? {} : { have: at.have, offer: newer(at.coming, at.ready) ?? newer(routes.offer, at.ready), busy: at.fetching }) });
  } catch {
    // Nothing was asked of you yet: the button says what is wrong when you tap it.
    setRoutes({ phase: routes.phase === 'looking' ? 'none' : routes.phase });
  }
}

/** What is on the phone, and then what there is to fetch. */
async function look(): Promise<void> {
  if (!hasPhoneRoutes()) return setRoutes({ phase: 'missing' });
  await glance();
  if (fetching) return;
  const offer = await lookForRoutes().catch(() => undefined);
  if (fetching || !offer) return;
  // Another version than the one that is half in: that begins again.
  setRoutes({ offer: newer(offer, routes.ready), ...(routes.offer && routes.offer.made !== offer.made ? { have: 0 } : {}) });
}

let fetching: Promise<void> | undefined;

/** `metered`: also without wifi. */
export function startRoutes(metered: boolean): void {
  fetching ??= (async () => {
    setRoutes({ busy: true, trouble: undefined });
    const outcome = await fetchRoutes(metered, (have, total) => setRoutes({ have, ...(routes.offer ? {} : { offer: { made: '', bytes: total, squares: [] } }) })).catch((): FetchOutcome => 'failed');
    fetching = undefined;
    setRoutes({ busy: outcome === 'busy', ...(outcome === 'ready' ? { have: 0, offer: undefined } : {}), trouble: outcome === 'ready' || outcome === 'busy' || outcome === 'stopped' ? undefined : outcome });
    await look();
  })();
}

export function stopRoutes(): void {
  void stopFetching().catch(() => undefined);
}

export async function dropRoutes(): Promise<void> {
  try {
    await removeRoutes();
    setRoutes({ trouble: undefined, have: 0, offer: undefined });
  } catch {
    setRoutes({ trouble: 'failed' });
  }
  await look();
}

export function chooseOnline(online: boolean): void {
  setRoutesOnline(online);
  setRoutes({ online });
}

/** No wifi: a download costs data. */
export const onMobileData = (): boolean => !isOffline() && routes.metered || (typeof navigator !== 'undefined' && (navigator as Navigator & { connection?: { type?: string } }).connection?.type === 'cellular');

let keeping: AbortController | undefined;

export function startMap(place: Pick<KeptArea, 'name' | 'lat' | 'lon'>, anew = false): void {
  if (keeping) return;
  const stop = new AbortController();
  keeping = stop;
  const id = keptId(place);
  setMaps({ busy: { id, name: place.name, share: 0, bytes: 0 }, trouble: undefined });
  void keepMap(place, { signal: stop.signal, anew, onProgress: (share, bytes) => setMaps({ busy: { id, name: place.name, share, bytes } }) }).then((outcome) => {
    keeping = undefined;
    setMaps({ busy: undefined, trouble: outcome === 'ready' || outcome === 'stopped' ? undefined : outcome });
  });
}

export function stopMap(): void {
  keeping?.abort();
}

export async function dropMap(id: string): Promise<void> {
  try {
    await removeKeptMap(id);
  } catch {
    setMaps({ trouble: 'failed' });
  }
}

/** What to call a place without a name of its own. */
export async function nameAround(point: { lat: number; lon: number }): Promise<string> {
  const homes = await loadOpenHomes().catch(() => undefined);
  return (homes && homeAround(homes, point)) ?? offlineText.thisPlace;
}

/** At the start of the app, so the first question already knows what is on the phone. */
export function useOfflineAtStart(): void {
  useEffect(() => {
    if (!hasOfflineKeeping()) return;
    void wakeKeptMap();
    void wakePhoneRoutes();
  }, []);
}

/** While a screen about it is open. */
export function useOffline(): { routes: RoutesState; maps: MapsState } {
  const now = { routes: useSyncExternalStore(listen, () => routes), maps: useSyncExternalStore(listen, () => maps) };
  useEffect(() => {
    void wakeKeptMap();
    void look();
  }, []);
  // Wifi can come or go while you look.
  useEffect(() => {
    const again = () => void glance();
    const line = (navigator as Navigator & { connection?: EventTarget }).connection;
    window.addEventListener('online', again);
    line?.addEventListener('change', again);
    return () => {
      window.removeEventListener('online', again);
      line?.removeEventListener('change', again);
    };
  }, []);
  // A download that runs on in the phone while this page began again tells nothing by itself.
  const elsewhere = now.routes.busy;
  useEffect(() => {
    if (!elsewhere) return;
    const timer = setInterval(() => {
      if (!fetching) void glance();
    }, GLANCE_MS);
    return () => clearInterval(timer);
  }, [elsewhere]);
  return now;
}
