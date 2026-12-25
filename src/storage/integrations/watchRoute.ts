// "Bewaar deze route" from a run of the watch. The track of a run is never stored. Only after a tap is the track of
// that one run fetched again, a route made of it (engine/route/placeRoutes.ts#keepWatchTrack) and the track let go;
// only the route is stored. Without a tap there is no request. Never touches a log or the planning.

import { getConnection, getWatchState } from './externalActivities';
import { keepWatchRouteInStore } from '../route/places';
import type { StreamSet, StreamKind } from '../../models/activityDetail';
import type { RoutePoint } from '../../models/route';
import type { SessionLog } from '../../models/training';
import type { WatchRouteOutcome } from '../../engine/route/placeRoutes';
import { fromIntervals } from '../../engine/history/logSource';
import { isIndoorLog, isWalkOrTripLog, logSport } from '../../engine/history/sports';
import { createIntervalsIcuAdapter } from '../../integrations/intervals/adapter';
import type { FetchOptions } from '../../integrations/intervals/request';
import { formatDateNL, todayISO } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { withTimeout } from '../../utils/withTimeout';
import { inDutch } from '../../text/language';

export const WATCH_TRACK_LIMIT_MS = 15_000;
/** Only what the route needs: the track and the height. No heart rate, no pace. */
export const TRACK_STREAMS: readonly StreamKind[] = ['time', 'distance', 'altitude', 'position'];

/** A run or walk outside from intervals.icu. */
export function watchRouteLog(log: SessionLog): boolean {
  if (!fromIntervals(log) || isIndoorLog(log) || log.type === 'strength') return false;
  const sport = logSport(log);
  return sport === 'running' || isWalkOrTripLog(log) || (sport === undefined && !!(log.cardioData ?? log.outdoorData));
}

/** Local only: no row when this device knows that the activity has no track, or without a link. Never throws. */
export async function watchRouteOffered(log: SessionLog): Promise<boolean> {
  try {
    if (!watchRouteLog(log) || !(await getConnection())) return false;
    const state = await getWatchState();
    const known = [...state.activities, ...state.history].find((a) => a.externalId === log.externalId);
    return !known?.streamsAvailable || known.streamsAvailable.includes('position');
  } catch {
    return false;
  }
}

/** With the height where there is one. Points without latitude and longitude fall away. */
export function trackOf(set: StreamSet | undefined): RoutePoint[] {
  const pos = set?.position;
  if (!pos) return [];
  const out: RoutePoint[] = [];
  for (let i = 0; i < Math.min(pos.lat.length, pos.lon.length); i++) {
    const lat = pos.lat[i];
    const lon = pos.lon[i];
    if (lat === null || lon === null) continue;
    const ele = set.altitudeM?.[i];
    out.push(typeof ele === 'number' && Number.isFinite(ele) ? { lat, lon, ele } : { lat, lon });
  }
  return out;
}

// A stored name stays Dutch for now.
const watchPlaceName = (log: Pick<SessionLog, 'completedDate'>) => inDutch(() => `Start van je loop, ${formatDateNL(log.completedDate)}`);

/** `asPlace`: the tap on "Bewaar als plek", when no place lies near the start. Never throws. */
export async function keepWatchRoute(log: SessionLog, options: { asPlace?: boolean; fetch?: FetchOptions } = {}): Promise<WatchRouteOutcome> {
  let track: RoutePoint[];
  try {
    const connection = await getConnection();
    if (!connection || !log.externalId) return { kind: 'failed' };
    const state = await getWatchState();
    const known = [...state.activities, ...state.history].find((a) => a.externalId === log.externalId);
    const kinds = TRACK_STREAMS.filter((k) => !known?.streamsAvailable || known.streamsAvailable.includes(k));
    if (!kinds.includes('position')) return { kind: 'noTrack' };
    const adapter = createIntervalsIcuAdapter(connection, options.fetch);
    const set = await withTimeout(
      adapter.fetchActivityStreams!({ externalId: log.externalId, kind: isWalkOrTripLog(log) ? 'hike' : 'run', streamsAvailable: kinds }),
      WATCH_TRACK_LIMIT_MS,
    );
    track = trackOf(set);
  } catch {
    return { kind: 'failed' };
  }
  if (track.length < 2) return { kind: 'noTrack' };
  const result = await keepWatchRouteInStore({
    track,
    walk: isWalkOrTripLog(log),
    today: todayISO(),
    ...(log.plannedSessionId ? { choice: { date: log.completedDate, plannedSessionId: log.plannedSessionId } } : {}),
    newId: makeId('route'),
    ...(options.asPlace ? { newPlace: { id: makeId('place'), name: watchPlaceName(log) } } : {}),
  });
  // The track goes out of scope here: nothing holds on to it.
  return result ?? { kind: 'notSaved' };
}
