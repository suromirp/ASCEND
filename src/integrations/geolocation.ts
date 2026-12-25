// Where the user is now: navigator.geolocation in the browser, the Geolocation plugin in the Android app, so that
// Android asks for the permission itself. The rest of the app knows only utils/geolocation.ts (locateMe), and this file
// for the permission; nobody asks the platform directly.

import { Capacitor } from '@capacitor/core';
import type { LocationPermission } from '../engine/weather/weatherLocation';

type Callback = Parameters<Geolocation['getCurrentPosition']>;

const isApp = () => Capacitor.getPlatform() === 'android';

// The module in a promise, never the plugin itself: a plugin is a Proxy with a method `then`.
const load = () => import('@capacitor/geolocation');

/**
 * The plugin throws an error with a code (OS-PLUG-GLOC-0003 refused, -0010 too late) and an English text; locateMe
 * expects the codes of the browser (1 refused, 2 not available, 3 too late). The text is only the fallback.
 */
export function errorCode(err: unknown): 1 | 2 | 3 {
  const code = String((err as { code?: unknown } | undefined)?.code ?? '');
  if (/GLOC-0003$/.test(code)) return 1;
  if (/GLOC-0010$/.test(code)) return 3;
  const text = String((err as { message?: unknown } | undefined)?.message ?? err).toLowerCase();
  if (/denied|permission|toestemming/.test(text)) return 1;
  if (/timeout|timed out|in time/.test(text)) return 3;
  return 2;
}

const toPositionError = (err: unknown) => ({ code: errorCode(err), message: String((err as Error | undefined)?.message ?? '') }) as unknown as GeolocationPositionError;

// The plugin gives its own id later, in a promise, and the browser a number at once. So each watch gets a number of its
// own, and stopping also works before the plugin answered.
let nextWatch = 1;
const appWatches = new Map<number, Promise<string | undefined>>();

// The shape of the browser, so that locateMe and watchFine go the same way for both.
const appGeolocation: Pick<Geolocation, 'getCurrentPosition' | 'watchPosition' | 'clearWatch'> = {
  getCurrentPosition(success: Callback[0], failure?: Callback[1], options?: Callback[2]) {
    void load()
      .then((m) => m.Geolocation.getCurrentPosition({ enableHighAccuracy: options?.enableHighAccuracy === true, timeout: options?.timeout, maximumAge: options?.maximumAge }))
      .then(
        (pos) => success({ coords: pos.coords, timestamp: pos.timestamp } as unknown as GeolocationPosition),
        (err) => failure?.(toPositionError(err)),
      );
  },
  // A new place every second (the plugin waits 5 s by default), because within the limit of 15 s every fix counts.
  watchPosition(success: Callback[0], failure?: Callback[1], options?: Callback[2]): number {
    const handle = nextWatch++;
    const id: Promise<string | undefined> = load()
      .then((m) =>
        m.Geolocation.watchPosition(
          { enableHighAccuracy: options?.enableHighAccuracy === true, timeout: options?.timeout, maximumAge: options?.maximumAge, interval: 1000, minimumUpdateInterval: 1000 },
          (pos, err) => {
            // After stopping nothing counts any more. A place that still comes means that watching began only after the
            // stop (Android's dialog was still open), when the plugin did not know the id yet. So this place stops the
            // watch once more.
            if (!appWatches.has(handle)) {
              void id.then((cid) => (cid === undefined ? undefined : load().then((m) => m.Geolocation.clearWatch({ id: cid })))).catch(() => undefined);
              return;
            }
            if (pos) success({ coords: pos.coords, timestamp: pos.timestamp } as unknown as GeolocationPosition);
            else failure?.(toPositionError(err));
          },
        ),
      )
      .then(
        (cid) => cid,
        (err) => {
          if (appWatches.has(handle)) failure?.(toPositionError(err));
          return undefined;
        },
      );
    appWatches.set(handle, id);
    return handle;
  },
  clearWatch(handle: number) {
    const id = appWatches.get(handle);
    appWatches.delete(handle);
    void id
      ?.then((cid) => (cid === undefined ? undefined : load().then((m) => m.Geolocation.clearWatch({ id: cid }))))
      .catch(() => undefined);
  },
};

/** Undefined in the browser: there locateMe uses navigator.geolocation itself. */
export function appGeolocationOrUndefined(): Pick<Geolocation, 'getCurrentPosition' | 'watchPosition' | 'clearWatch'> | undefined {
  return isApp() ? appGeolocation : undefined;
}

const mapState = (state: string | undefined): LocationPermission => (state === 'granted' || state === 'denied' || state === 'prompt' ? state : 'unknown');

/** Without a dialog: reads only what Android already knows. Undefined in the browser. */
export async function appLocationPermission(): Promise<LocationPermission | undefined> {
  if (!isApp()) return undefined;
  try {
    const status = await (await load()).Geolocation.checkPermissions();
    return mapState(status.coarseLocation === 'granted' ? 'granted' : status.location);
  } catch {
    return 'unknown';
  }
}

/**
 * Android's dialog, only when the user turns on "Je locatie". Undefined in the browser, where the dialog comes with the
 * first request for a place.
 */
export async function requestAppLocationPermission(): Promise<LocationPermission | undefined> {
  if (!isApp()) return undefined;
  try {
    const status = await (await load()).Geolocation.requestPermissions({ permissions: ['coarseLocation'] });
    return mapState(status.coarseLocation === 'granted' ? 'granted' : status.location);
  } catch {
    return 'unknown';
  }
}

// `approximate`: the phone gives only a rough place, which never gets sharp enough for a starting point.
export type FineLocationAccess = LocationPermission | 'approximate';

/**
 * In the plugin `location` is granted only with precise access; only `coarseLocation` granted means approximate. A
 * request that throws or gives 'prompt' is no refusal: the app then just tries, and Android says whether it may.
 */
export const fineAccessOf = (status: { location?: string; coarseLocation?: string }): FineLocationAccess =>
  status.location === 'granted' ? 'granted' : status.coarseLocation === 'granted' ? 'approximate' : status.location === 'denied' ? 'denied' : mapState(status.location);

/**
 * For the starting point of a loop a rough place is too coarse, so this asks for the fine one, only after a tap of the
 * user. The manifest has both permissions.
 */
export async function requestFineAppLocationPermission(): Promise<FineLocationAccess | undefined> {
  if (!isApp()) return undefined;
  try {
    return fineAccessOf(await (await load()).Geolocation.requestPermissions({ permissions: ['location'] }));
  } catch {
    return 'unknown';
  }
}

/**
 * Without a dialog: what Android knows now, right before watching. Undefined in the browser; 'unknown' when the plugin
 * throws.
 */
export async function checkFineAppLocationPermission(): Promise<FineLocationAccess | undefined> {
  if (!isApp()) return undefined;
  try {
    return fineAccessOf(await (await load()).Geolocation.checkPermissions());
  } catch {
    return 'unknown';
  }
}
