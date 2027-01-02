// The own start point of a loop is the place "Thuis"; this file reads and sets it, and the
// setting keeps the value `exact`. "Thuis" is in the backup. Until the old `routeStartPoint` is
// migrated it is still read here. Finding the point has a time limit and never throws.

import { MetaRepo } from '../core/database';
import { forgetFoundTurns } from './foundTurns';
import { forgetSearches } from './searchMemory';
import { clearExactTerrain } from './nearbyTerrain';
import { OLD_START_POINT_KEY, clearHome, loadPlaces, setHomePoint } from './places';
import { homeOf, placePoint } from '../../engine/route/places';
import type { PlaceSource } from '../../models/place';
import { MAX_START_ACCURACY_M, roundExact, validStartPoint, type StartFailure } from '../../engine/route/routeStart';
import type { RoutePoint } from '../../models/route';
import { watchFine, type Position2, type WatchFn } from '../../utils/geolocation';
import { withTimeout } from '../../utils/withTimeout';
import { checkFineAppLocationPermission, requestFineAppLocationPermission } from '../../integrations/geolocation';

export const START_LOCATE_LIMIT_MS = 15_000;

export async function getRouteStartPoint(): Promise<RoutePoint | undefined> {
  try {
    const home = homeOf(await loadPlaces());
    if (home) return validStartPoint(placePoint(home));
    // Not migrated yet: the old point counts until it is "Thuis".
    return validStartPoint(await MetaRepo.get<unknown>(OLD_START_POINT_KEY));
  } catch {
    return undefined;
  }
}

// `source` says where a new "Thuis" comes from; an existing one only moves.
export async function saveRouteStartPoint(point: RoutePoint, source: PlaceSource = 'here', address?: string): Promise<boolean> {
  const valid = validStartPoint(point);
  if (!valid) return false;
  try {
    if (!(await setHomePoint(roundExact(valid), source, undefined, undefined, address))) return false;
    // The hills around the previous point must not stay, and the loops found there neither.
    await clearExactTerrain();
    await forgetSearches();
    return true;
  } catch {
    return false;
  }
}

// Whether the point is gone now, also when there was none.
export async function clearRouteStartPoint(): Promise<boolean> {
  // "Thuis", its routes and the old key together.
  await clearHome();
  // Also the hills saved around this point, which carry it to four decimals.
  await clearExactTerrain();
  forgetFoundTurns();
  const forgotten = await forgetSearches();
  return forgotten && (await getRouteStartPoint()) === undefined;
}

// `rough` is the last coarse position while following, in memory only; the centre of the map
// without a loop.
export type StartLocation = { ok: true; point: RoutePoint } | { ok: false; reason: StartFailure; rough?: RoutePoint };

export interface UseMyPlaceDeps {
  // Follows your position; the device by default.
  watch?: WatchFn;
  // Undefined in the browser; in the app the outcome of the Android dialog.
  askPermission?: () => Promise<unknown>;
  // Reads what Android knows without a dialog; only after an answer that was no clear yes or no.
  checkPermission?: () => Promise<unknown>;
  limitMs?: number;
  // Closing the panel stops following and saving.
  signal?: AbortSignal;
  // false: only the current position, the fixed point stays.
  persist?: boolean;
}

const PERMISSION_LIMIT_MS = 60_000;

type Followed = { ok: true; pos: Position2 } | { ok: false; reason: StartFailure; rough?: RoutePoint };

// Follows until sharp (50 m at most) and takes the first good one: indoors the first fix is
// coarse (wifi or cell) and sharpens in seconds. Always stops at a good fix, the limit, closing
// or an error. After the limit only coarse fixes mean `coarse`, none `timeout`.
function followUntilSharp(watch: WatchFn, limitMs: number, signal?: AbortSignal): Promise<Followed> {
  return new Promise<Followed>((resolve) => {
    let done = false;
    let rough: RoutePoint | undefined;
    let stop: (() => void) | undefined;
    const onAbort = () => finish({ ok: false, reason: 'timeout' });
    const timer = setTimeout(() => finish(rough ? { ok: false, reason: 'coarse', rough } : { ok: false, reason: 'timeout' }), limitMs);
    function finish(out: Followed) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      stop?.();
      resolve(out);
    }
    if (signal?.aborted) {
      finish({ ok: false, reason: 'timeout' });
      return;
    }
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      stop = watch(
        (pos) => {
          if (done) return;
          if (pos.accuracyM !== undefined && pos.accuracyM <= MAX_START_ACCURACY_M) finish({ ok: true, pos });
          else rough = validStartPoint(pos) ?? rough;
        },
        (reason) => {
          // A device timeout: our own limit decides. Another error stops at once; with a coarse
          // fix that is the more useful reason.
          if (reason === 'timeout') return;
          finish(rough && reason === 'unavailable' ? { ok: false, reason: 'coarse', rough } : { ok: false, reason });
        },
      );
    } catch {
      finish({ ok: false, reason: 'unavailable' });
    }
    // A fix or error during watch(): stop did not exist yet.
    if (done) stop?.();
  });
}

// The fine position, followed until sharp, with a time limit; the Android dialog has its own
// generous one. The 15 seconds run from the start of following. Saves on a good fix unless
// `persist: false`. Denied: `denied`; approximate only: `approximate` at once. A permission
// request that fails is not a refusal. Backgrounding does not stop following.
export async function locateStartHere(deps: UseMyPlaceDeps = {}): Promise<StartLocation> {
  try {
    const asked = await withTimeout((deps.askPermission ?? requestFineAppLocationPermission)(), PERMISSION_LIMIT_MS).catch(() => 'unknown');
    if (asked === 'denied') return { ok: false, reason: 'denied' };
    if (asked === 'approximate') return { ok: false, reason: 'approximate' };
    // No yes or no (dialog dismissed, error or timeout): look once at what Android knows. Only
    // "approximate" counts at once.
    const known = asked === undefined || asked === 'granted' ? asked : await withTimeout((deps.checkPermission ?? checkFineAppLocationPermission)(), PERMISSION_LIMIT_MS).catch(() => undefined);
    if (known === 'approximate') return { ok: false, reason: 'approximate' };
    if (deps.signal?.aborted) return { ok: false, reason: 'timeout' };
    const watch = deps.watch ?? watchFine({ timeoutMs: deps.limitMs ?? START_LOCATE_LIMIT_MS });
    const found = await followUntilSharp(watch, deps.limitMs ?? START_LOCATE_LIMIT_MS, deps.signal);
    if (!found.ok) return found;
    const point = validStartPoint(found.pos);
    if (!point) return { ok: false, reason: 'unavailable' };
    if (deps.signal?.aborted) return { ok: false, reason: 'timeout' };
    if (deps.persist === false) return { ok: true, point: roundExact(point) };
    const saved = await saveRouteStartPoint(point);
    if (!saved) return { ok: false, reason: 'unavailable' };
    return { ok: true, point: roundExact(point) };
  } catch {
    return { ok: false, reason: 'timeout' };
  }
}

// A tapped point ("Start hier") holds for this search only and is not saved. Making it "Thuis"
// goes through saveRouteStartPoint.
export async function startFromMap(from: { tap: RoutePoint }, deps: Pick<UseMyPlaceDeps, 'signal'> = {}): Promise<StartLocation> {
  const point = validStartPoint(from.tap);
  if (!point) return { ok: false, reason: 'unavailable' };
  if (deps.signal?.aborted) return { ok: false, reason: 'timeout' };
  return { ok: true, point: roundExact(point) };
}
