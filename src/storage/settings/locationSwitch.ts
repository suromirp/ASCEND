// Turning on "Je locatie". Only then the device asks for permission, and your place is found once to see that it
// works. That place is not stored here. Everything has a limit of ten seconds and ends with a place or a reason; the
// caller never gets an exception.

import { requestAppLocationPermission } from '../../integrations/geolocation';
import { autoLocateAllowed } from '../../engine/settings/locationSetting';
import { readLocationPermission } from '../weather/weatherLocation';
import type { LocationPermission } from '../../engine/weather/weatherLocation';
import { LocateError, locateMe, type LocateFailure, type Position2 } from '../../utils/geolocation';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';

const SWITCH_LIMIT_MS = 10_000;
// The clock of the browser itself runs out before the hard limit above.
const LOCATE_TIMEOUT_MS = 6_000;

// 'found': the caller uses the place; it is never stored here.
export type SwitchResult = { status: 'found'; position: Position2 } | { status: 'failed'; reason: LocateFailure };

export interface SwitchOptions {
  requestPermission?: () => Promise<LocationPermission | undefined>;
  locate?: () => Promise<Position2>;
  limitMs?: number;
}

export async function askForLocation(options: SwitchOptions = {}): Promise<SwitchResult> {
  const requestPermission = options.requestPermission ?? requestAppLocationPermission;
  const locate = options.locate ?? (() => locateMe({ timeoutMs: LOCATE_TIMEOUT_MS, maximumAge: 0 }));
  try {
    const work = (async (): Promise<SwitchResult> => {
      const permission = await requestPermission();
      if (permission === 'denied') return { status: 'failed', reason: 'denied' };
      return { status: 'found', position: await locate() };
    })();
    return await withTimeout(work, options.limitMs ?? SWITCH_LIMIT_MS);
  } catch (err) {
    if (err instanceof LocateError) return { status: 'failed', reason: err.reason };
    if (err instanceof TimeoutError) return { status: 'failed', reason: 'timeout' };
    return { status: 'failed', reason: 'unavailable' };
  }
}

// Your place for where you are on a stage: not rounded, only in the memory of the caller, with the same limit of ten
// seconds and always an outcome.
export function locateOnce(options: { locate?: () => Promise<Position2>; limitMs?: number } = {}): Promise<SwitchResult> {
  return askForLocation({
    requestPermission: () => Promise.resolve(undefined),
    locate: options.locate ?? (() => locateMe({ timeoutMs: LOCATE_TIMEOUT_MS, maximumAge: 60_000, precise: true })),
    limitMs: options.limitMs,
  });
}

// Without a question from you, your place is only found when the permission is already there: a device that still has
// to ask never shows a window by itself. 'skipped' leaves the work to the button.
export async function locateIfGranted(options: { getPermission?: () => Promise<LocationPermission>; locate?: () => Promise<Position2>; limitMs?: number } = {}): Promise<SwitchResult | { status: 'skipped' }> {
  let permission: LocationPermission;
  try {
    permission = await (options.getPermission ?? readLocationPermission)();
  } catch {
    permission = 'unknown';
  }
  if (!autoLocateAllowed(permission)) return { status: 'skipped' };
  return locateOnce(options);
}
