// Asks for the position of the device. The timeout of navigator.geolocation only starts once permission is given, so
// a hard clock runs around it and there is always an answer. The position is rounded to two decimals (about a
// kilometre): enough for weather and distances, no address.

import { roundCoordinate } from '../integrations/openMeteo';
import { appGeolocationOrUndefined } from '../integrations/geolocation';
import { weatherText } from '../text/weather';

export type LocateFailure = 'unsupported' | 'denied' | 'unavailable' | 'timeout';

export class LocateError extends Error {
  reason: LocateFailure;
  constructor(reason: LocateFailure) {
    super(reason);
    this.name = 'LocateError';
    this.reason = reason;
  }
}

export interface Position2 {
  lat: number;
  lon: number;
  /** Accuracy in metres, only with `precise`. The Android app gives a coarse position. */
  accuracyM?: number;
}

const LOCATE_TIMEOUT_MS = 10_000;
const LOCATE_MAX_AGE_MS = 600_000;
// Just after the timeout of the device itself, as a safety net.
const HARD_LIMIT_EXTRA_MS = 3_000;

export interface LocateOptions {
  geolocation?: Pick<Geolocation, 'getCurrentPosition'> | undefined;
  timeoutMs?: number;
  maximumAge?: number;
  /** Without rounding: only for your position on a stage, which stays in memory and is never stored. */
  precise?: boolean;
  /** A fine position (GPS), only for a starting point of your own for a loop. */
  fine?: boolean;
}

export function locateMe(options: LocateOptions = {}): Promise<Position2> {
  // The plugin in the Android app, navigator.geolocation in the browser.
  const geo = 'geolocation' in options ? options.geolocation : appGeolocationOrUndefined() ?? (typeof navigator !== 'undefined' ? navigator.geolocation : undefined);
  const timeoutMs = options.timeoutMs ?? LOCATE_TIMEOUT_MS;
  return new Promise<Position2>((resolve, reject) => {
    if (!geo) {
      reject(new LocateError('unsupported'));
      return;
    }
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new LocateError('timeout'))), timeoutMs + HARD_LIMIT_EXTRA_MS);
    try {
      geo.getCurrentPosition(
        (pos) => finish(() => resolve(options.precise ? { lat: pos.coords.latitude, lon: pos.coords.longitude, ...(Number.isFinite(pos.coords.accuracy) ? { accuracyM: pos.coords.accuracy } : {}) } : { lat: roundCoordinate(pos.coords.latitude), lon: roundCoordinate(pos.coords.longitude) })),
        (err) => finish(() => reject(new LocateError(err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable'))),
        { timeout: timeoutMs, maximumAge: options.maximumAge ?? LOCATE_MAX_AGE_MS, ...(options.fine ? { enableHighAccuracy: true } : {}) },
      );
    } catch {
      finish(() => reject(new LocateError('unavailable')));
    }
  });
}

export function locateErrorMessage(err: unknown): string {
  return weatherText.locate[err instanceof LocateError ? err.reason : 'unavailable'];
}

/**
 * Follows your position until it is sharp. The returned stop always works, also before the device answered. The
 * caller keeps the time limit.
 */
export type WatchFn = (onFix: (pos: Position2) => void, onFail: (reason: LocateFailure) => void) => () => void;

export function watchFine(options: { geolocation?: Pick<Geolocation, 'watchPosition' | 'clearWatch'> | undefined; timeoutMs?: number; maximumAge?: number } = {}): WatchFn {
  return (onFix, onFail) => {
    const geo = 'geolocation' in options ? options.geolocation : appGeolocationOrUndefined() ?? (typeof navigator !== 'undefined' ? navigator.geolocation : undefined);
    if (!geo) {
      onFail('unsupported');
      return () => undefined;
    }
    let id: number | undefined;
    try {
      id = geo.watchPosition(
        (pos) => onFix({ lat: pos.coords.latitude, lon: pos.coords.longitude, ...(Number.isFinite(pos.coords.accuracy) ? { accuracyM: pos.coords.accuracy } : {}) }),
        (err) => onFail(err.code === 1 ? 'denied' : err.code === 3 ? 'timeout' : 'unavailable'),
        { enableHighAccuracy: true, timeout: options.timeoutMs ?? LOCATE_TIMEOUT_MS, maximumAge: options.maximumAge ?? 30_000 },
      );
    } catch {
      onFail('unavailable');
    }
    return () => {
      if (id === undefined) return;
      const stopId = id;
      id = undefined;
      try {
        geo.clearWatch(stopId);
      } catch {
        // Stopping must never throw.
      }
    };
  };
}
