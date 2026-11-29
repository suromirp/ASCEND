// ASCEND: Bewaar deze route uit een horlogeloop (I-210, besluit docs/beslissingen/2026-11-29-route-uit-horlogeloop.md).
//
// Het spoor van een loop wordt nooit bewaard (models/activityStreams.ts). Pas na jouw tik haalt deze stap het spoor
// van die ene loop opnieuw op bij de bron, met een grens van 15 seconden, maakt er de route van
// (engine/placeRoutes.ts#keepWatchTrack) en laat het spoor dan los. Alleen de route gaat de opslag in, net als bij
// een lus uit de Briefing. Zonder tik geen aanroep: `watchRouteOffered` leest alleen wat al op dit toestel staat.
// Raakt nooit een log, de planning of een geplande training.

import { getConnection, getWatchState } from './externalActivities';
import { keepWatchRouteInStore } from './places';
import type { StreamSet } from '../models/activityDetail';
import type { RoutePoint } from '../models/route';
import type { SessionLog } from '../models/training';
import type { StreamKind } from '../models/activityDetail';
import type { WatchRouteOutcome } from '../engine/placeRoutes';
import { fromIntervals } from '../engine/logSource';
import { isIndoorLog, isWalkOrTripLog, logSport } from '../engine/sports';
import { createIntervalsIcuAdapter, type FetchOptions } from '../integrations/intervalsIcu';
import { formatDateNL, todayISO } from '../utils/dates';
import { makeId } from '../utils/id';
import { withTimeout } from '../utils/withTimeout';

export const WATCH_TRACK_LIMIT_MS = 15_000;
// Alleen wat de route nodig heeft: het spoor en de hoogte. Geen hartslag, geen tempo.
export const TRACK_STREAMS: readonly StreamKind[] = ['time', 'distance', 'altitude', 'position'];

// Een loop of wandeling buiten van je horloge (intervals.icu). Niet bij een loopband of een training binnen.
export function watchRouteLog(log: SessionLog): boolean {
  if (!fromIntervals(log) || isIndoorLog(log) || log.type === 'strength') return false;
  const sport = logSport(log);
  return sport === 'running' || isWalkOrTripLog(log) || (sport === undefined && !!(log.cardioData ?? log.outdoorData));
}

// Staat de rij Bewaar deze route er? Alleen lokaal: weet het toestel dat de activiteit geen spoor heeft, dan niet.
// Gooit nooit; zonder koppeling geen rij.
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

// Het spoor als punten met hoogte waar die er is. Punten zonder breedte en lengte vallen weg.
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

// De naam van een nieuwe plek op de start van de loop, aan te passen bij Je plekken.
export const watchPlaceName = (log: Pick<SessionLog, 'completedDate'>) => `Start van je loop, ${formatDateNL(log.completedDate)}`;

// Haalt het spoor op en bewaart de route. `asPlace`: de tik op Bewaar als plek, als er bij de start geen plek ligt.
// Gooit nooit.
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
  // Het spoor gaat hier uit beeld: niets houdt het vast.
  return result ?? { kind: 'notSaved' };
}
