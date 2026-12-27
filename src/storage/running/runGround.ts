// Puts on a run how much of it was paved and unpaved (`SessionLog.ground`): derived and append-only like `heightCheck`,
// added when absent or made for other totals. While the track is in memory at the import, and for older runs once in
// the background: the track of that run is fetched again, laid along the map on the phone and let go. The track is
// never stored. Nothing leaves the phone without a yes to the first route question, or with the setting off.

import type { SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import type { RoutePoint } from '../../models/route';
import type { GroundAnswer } from '../../models/runGround';
import { fromIntervals } from '../../engine/history/logSource';
import { isIndoorLog, logSport } from '../../engine/history/sports';
import { GROUND_STEP_M, isStaleGround } from '../../engine/running/runGround';
import { testTotals } from '../../engine/running/racePrediction';
import { runDetailFingerprint } from '../../engine/running/detail/buildRunDetail';
import { trackForHeights } from '../../engine/route/heightCalibration';
import { detailsWanted } from '../../engine/integrations/watchUse';
import { mapGround, sharedMapGround, type GroundFn } from '../../integrations/groundTiles';
import { createIntervalsIcuAdapter } from '../../integrations/intervals/adapter';
import { IntervalsError } from '../../integrations/intervals/connection';
import type { FetchOptions } from '../../integrations/intervals/request';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { isNum } from '../../utils/guards';
import { withTimeout } from '../../utils/withTimeout';
import { getDB, SessionLogsRepo, SettingsRepo } from '../core/database';
import { getConnection, getWatchState } from '../integrations/externalActivities';
import { TRACK_STREAMS, WATCH_TRACK_LIMIT_MS } from '../integrations/watchRoute';
import { hasRouteConsent } from '../route/routeProposal';
import { ZONE2_BACKFILL } from './zone2Pieces';

const printOf = (log: SessionLog): string => {
  const { km, minutes } = testTotals(log);
  return runDetailFingerprint(km, minutes);
};

// A run outside without the field for its current totals.
function wantsGround(log: SessionLog): boolean {
  if (logSport(log) !== 'running' || log.trim || isIndoorLog(log)) return false;
  const { km, minutes } = testTotals(log);
  if (km <= 0 || minutes <= 0 || log.groundTried === runDetailFingerprint(km, minutes)) return false;
  return !log.ground || isStaleGround(log.ground, km, minutes);
}

async function groundAllowed(): Promise<boolean> {
  return (await SettingsRepo.get()).runGround !== false && (await hasRouteConsent());
}

// Reads and writes in one transaction: the log may have changed while the tiles were on their way.
async function changeLog(logId: string, change: (log: SessionLog) => SessionLog | undefined): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  const next = current ? change(current) : undefined;
  if (next) await tx.store.put(next);
  await tx.done;
  return !!next;
}

// The steps of 20 m can stop just before the finish, in the tile beside it. With the real first and last place the
// tiles of your start and finish are always recognised.
function trackWithEnds(streams: StreamSet): RoutePoint[] | undefined {
  const track = trackForHeights(streams, GROUND_STEP_M);
  const pos = streams.position;
  if (!track || !pos) return undefined;
  const places = pos.lat.flatMap((lat, i) => { const lon = pos.lon[i]; return isNum(lat) && isNum(lon) ? [{ lat, lon }] : []; });
  return [places[0], ...track.points, places[places.length - 1]];
}

type Outcome = 'added' | 'nothing' | 'failed';

async function groundFromStreams(log: SessionLog, streams: StreamSet | undefined, ground: GroundFn): Promise<Outcome> {
  const print = printOf(log);
  const same = (l: SessionLog) => wantsGround(l) && printOf(l) === print;
  const points = streams && trackWithEnds(streams);
  const found = points ? await ground(points) : undefined;
  if (found && !found.ok && found.reason === 'failed') return 'failed';
  if (!found?.ok) {
    // No track, or one the map cannot be asked for: not fetched again for these totals.
    await changeLog(log.id, (l) => (same(l) ? { ...l, groundTried: print } : undefined));
    return 'nothing';
  }
  const { km, minutes } = testTotals(log);
  const { paved, unpaved } = found;
  const added = await changeLog(log.id, (l) => (same(l) ? { ...l, ground: { version: 1, wholeKm: km, wholeMinutes: minutes, builtAt: new Date().toISOString(), paved, unpaved } } : undefined));
  return added ? 'added' : 'nothing';
}

/** While fetching: the track is there anyway. Never throws. */
export async function attachGroundFromStreams(log: SessionLog, streams: StreamSet, options: { ground?: GroundFn; fetchImpl?: typeof fetch } = {}): Promise<boolean> {
  try {
    if (!wantsGround(log) || !(await groundAllowed())) return false;
    return (await groundFromStreams(log, streams, options.ground ?? (options.fetchImpl ? mapGround({ fetchImpl: options.fetchImpl }) : sharedMapGround()))) === 'added';
  } catch {
    return false;
  }
}

/** A few runs per opening, newest first; the rest follows next time. Each is a request at the source. */
export const GROUND_BACKFILL = { maxLogs: 6, budgetMs: 30_000 } as const;

export interface EnsureGroundOptions {
  today?: string;
  maxLogs?: number;
  ground?: GroundFn;
  fetch?: FetchOptions;
}

/** Runs of the weeks the card reads, whose track the source still has. Stops at the first
 * request that fails, except for a run the source no longer has. Never
 * throws; says if anything was added. */
export async function ensureRunGround(options: EnsureGroundOptions = {}): Promise<boolean> {
  let added = false;
  try {
    const connection = await getConnection();
    if (!connection || !(await groundAllowed())) return false;
    const state = await getWatchState();
    if (!detailsWanted(state.use)) return false;
    const since = addDays(mondayOfWeek(options.today ?? todayISO()), -7 * (ZONE2_BACKFILL.weeks - 1));
    const logs = (await SessionLogsRepo.getAll())
      .filter((l) => l.completedDate >= since && fromIntervals(l) && wantsGround(l))
      .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
    if (logs.length === 0) return false;
    const known = new Map([...state.activities, ...state.history].map((a) => [a.externalId, a]));
    const adapter = createIntervalsIcuAdapter(connection, options.fetch);
    const start = Date.now();
    let left = options.maxLogs ?? GROUND_BACKFILL.maxLogs;
    for (const log of logs) {
      const { externalId } = log;
      if (!externalId || !adapter.fetchActivityStreams || left <= 0 || Date.now() - start > GROUND_BACKFILL.budgetMs) break;
      const available = known.get(externalId)?.streamsAvailable;
      const kinds = TRACK_STREAMS.filter((k) => !available || available.includes(k));
      let streams: StreamSet | undefined;
      try {
        if (kinds.includes('position')) streams = await withTimeout(adapter.fetchActivityStreams({ externalId, kind: 'run', streamsAvailable: kinds }), WATCH_TRACK_LIMIT_MS);
      } catch (err) {
        // Gone at the source: the older runs still get their turn.
        if (err instanceof IntervalsError && err.kind === 'athlete') continue;
        throw err;
      }
      left--;
      const outcome = await groundFromStreams(log, streams, options.ground ?? sharedMapGround());
      if (outcome === 'failed') break;
      if (outcome === 'added') added = true;
    }
  } catch {
    // The next opening tries again.
  }
  return added;
}

/** "Waar liep je?": your answer beside the log; the same answer again takes it away. Returns whether it was written. */
export function answerGroundStored(logId: string, answer: GroundAnswer): Promise<boolean> {
  return changeLog(logId, ({ groundAnswer, ...rest }) => (groundAnswer === answer ? rest : { ...rest, groundAnswer: answer }));
}
