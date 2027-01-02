// Fetches the series of a watch activity once and puts on the log only the derived fields it lacks. The full series go
// into their own store, unless "Volledige reeks bewaren" is off. The track is never stored. What leaves the phone: the
// requests for the series and for the recording, which is read and dropped, a weather lookup for a place rounded to two decimals, and, only after a yes to the first
// route question, requests for the height and map tiles along the track.

import { ActivityStreamsRepo, getDB, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo } from '../core/database';
import type { ActivityDetail, DetailConditions } from '../../models/activityDetail';
import type { SessionLog } from '../../models/training';
import type { BestEffort } from '../../models/sessionMeasures';
import type { RunDetail } from '../../models/runDetail';
import type { ActivityStreams, StoredLap } from '../../models/activityStreams';
import { bestEffortFromStream, resolveTestStops, EFFORT_VERSION, effortTried, isStaleEffort, isUsableBestEffort } from '../../engine/running/bestEffort';
import { TEST_DISTANCE_KM, testTotals } from '../../engine/running/racePrediction';
import { effortFreshAllowed, mayAcceptAtOnce, wantsBestEffort } from '../../engine/running/testJudgment';
import { getConnection, getWatchState } from '../integrations/externalActivities';
import type { ExternalActivity, ExternalActivityKind } from '../../engine/integrations/activityImport/externalActivity';
import { buildActivityDetail } from '../../engine/history/activityDetail';
import { resolveRunInsight } from '../../engine/running/runInsightSettings';
import { detailsWanted } from '../../engine/integrations/watchUse';
import { createIntervalsIcuAdapter } from '../../integrations/intervals/adapter';
import { intervalsActivityId } from '../../integrations/intervals/connection';
import type { DataSourceAdapter } from '../../integrations/types';
import { streamsToRequest, WANTED_STREAMS } from '../../integrations/intervals/streams';
import { fetchPastWeather, type FetchOptions, type HourlyWindPoint } from '../../integrations/openMeteo';
import { buildRunDetail, edgePausesOfStreams, isStaleRunDetail, type EdgePauses, isUsableRunDetail, runDetailFingerprint } from '../../engine/running/detail/buildRunDetail';
import { windAgainstFn, windFromStored, windPerKm } from '../../engine/running/detail/wind';
import { packStreams, unpackStreams } from '../../engine/integrations/streamPack';
import { isWalkOrTripLog, logSport } from '../../engine/history/sports';
import { daysBetween, todayISO } from '../../utils/dates';
import { TimeoutError, withTimeout } from '../../utils/withTimeout';
import { attachZone2PiecesFromStreams } from '../running/zone2Pieces';
import { attachGroundFromStreams } from '../running/runGround';
import type { GroundFn } from '../../integrations/groundTiles';
import { sensorInTime } from './heartSensor';
import { attachHrTimeFromStreams } from './hrTime';
import type { HeightFn } from '../../models/route';
import type { HeightCheck } from '../../models/heightCheck';
import { heightCheckFrom, isStaleHeightCheck, trackForHeights } from '../../engine/route/heightCalibration';
import { resolveHeightCheckMode } from '../../engine/route/routeClimbPlan';
import { hasRouteConsent } from '../route/routeProposal';
import { mapterhornHeights, sharedTrackHeights, HEIGHT_LIMIT_MS } from '../../integrations/elevationTiles';

export type AttachResult = 'attached' | 'skipped' | 'failed';

export interface AttachOptions extends FetchOptions {
  weatherFetchImpl?: typeof fetch;
  today?: string;
  // The test was linked right after it was saved, so its best stretch may count at once. For an older test it only
  // counts at once when it changes no pace; otherwise it waits for your Akkoord.
  fresh?: boolean;
  // The start of the activity is only rebuilt from the log, so there is no weather lookup.
  skipWeather?: boolean;
  // No extra request for the original recording: for many older runs at once that is a lot of data.
  skipSensor?: boolean;
  // How long ensureRunDetail waits before it says so; a test makes it short.
  timeoutMs?: number;
  // A tap on "Details ophalen": ask once more, also when this log failed earlier this session.
  manual?: boolean;
  // The altitude and the ways from the tiles; a test passes its own.
  heights?: HeightFn;
  ground?: GroundFn;
  // Where the series come from instead of intervals.icu: a file that is in memory now.
  adapter?: Pick<DataSourceAdapter, 'fetchActivityStreams' | 'fetchActivityLaps' | 'fetchHeartSensor'>;
  // Hears which error made an attempt fail: fetching older runs stops at the first request of the source to wait.
  onError?: (err: unknown) => void;
}

// Not asked again until the app is opened anew. Series that were fetched but gave nothing are remembered on the log
// instead (bestEffortTried, runDetailTried).
const failedThisSession = new Set<string>();

export function forgetFailures(): void {
  failedThisSession.clear();
}

// Runs and treks with series ASCEND can use, not strength or a ride.
export function wantsDetail(activity: Pick<ExternalActivity, 'kind' | 'streamsAvailable'>): boolean {
  return (activity.kind === 'run' || activity.kind === 'hike') && streamsToRequest(activity.streamsAvailable).length > 0;
}

let chain: Promise<unknown> = Promise.resolve();

export function attachActivityDetail(activity: ExternalActivity, options: AttachOptions = {}): Promise<AttachResult> {
  const job = chain.then(() => attachNow(activity, options));
  chain = job.catch(() => undefined);
  return job.catch(() => 'failed' as const);
}

export interface DetailNeeds {
  detail: boolean;
  effort: boolean;
  runDetail: boolean;
  streams: boolean;
}

export function needsOf(log: SessionLog, opts: { keepStreams: boolean; streamsFresh: boolean; retry: boolean; today?: string }): DetailNeeds {
  const { km, minutes } = testTotals(log);
  const rd = log.runDetail;
  // Series that gave nothing for these totals are not fetched again for the profile either. A correction at the source
  // changes the totals and tries once more.
  const gaveNothing = log.runDetailTried === runDetailFingerprint(km, minutes);
  return {
    detail: !log.detail && !gaveNothing,
    effort: wantsBestEffort(log, opts.today) && opts.retry,
    runDetail: opts.retry && (!isUsableRunDetail(rd) || isStaleRunDetail(rd, km, minutes)) && !gaveNothing,
    // A set that gave nothing, or could not be packed, for these totals is not asked for again.
    streams: opts.retry && opts.keepStreams && !opts.streamsFresh && !gaveNothing,
  };
}

const anyNeed = (n: DetailNeeds) => n.detail || n.effort || n.runDetail || n.streams;

async function streamsAreFresh(log: SessionLog): Promise<boolean> {
  const stored = await ActivityStreamsRepo.get(log.id);
  if (!stored) return false;
  const { km, minutes } = testTotals(log);
  return !isStaleRunDetail(stored, km, minutes);
}

async function attachNow(activity: ExternalActivity, options: AttachOptions, since = Date.now()): Promise<AttachResult> {
  if (!wantsDetail(activity)) return 'skipped';
  const state = await getWatchState();
  if (!detailsWanted(state.use)) return 'skipped';
  const log = (await SessionLogsRepo.getAll()).find((l) => l.externalId === activity.externalId);
  // A cut log has the profile of what is kept, or none: never that of the whole.
  if (!log || log.trim) return 'skipped';
  if (options.adapter) failedThisSession.delete(log.id); // Picked by hand, so an earlier failure does not count.
  const settings = await SettingsRepo.get();
  const needs = needsOf(log, { keepStreams: settings.keepStreams !== false, streamsFresh: await streamsAreFresh(log), retry: !failedThisSession.has(log.id), today: options.today ?? todayISO() });
  if (!anyNeed(needs)) return 'skipped';
  const templates = await SessionTemplatesRepo.getAll();
  // intervals.icu knows nothing of a training from another source; asking would mark its log as one without series.
  const connection = options.adapter || !intervalsActivityId(activity.externalId) ? null : await getConnection();

  try {
    const { km: logKm, minutes: logMinutes } = testTotals(log);
    // The kilometres can be made again from stored series, without asking the source.
    // Everything, when the source was a file: it is gone after the app closes.
    const fromStoreOnly = !options.adapter && !intervalsActivityId(activity.externalId);
    const stored = fromStoreOnly || (needs.runDetail && !needs.detail && !needs.effort && !needs.streams) ? await ActivityStreamsRepo.get(log.id) : undefined;
    const storedSet = stored && !isStaleRunDetail(stored, logKm, logMinutes) ? unpackStreams(stored) : undefined;

    if (!storedSet && !options.adapter && !connection) return 'skipped';
    const adapter = options.adapter ?? createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });
    const streams = storedSet ?? (await adapter.fetchActivityStreams!(activity));
    if (!streams) {
      // The source has no series for it: remembered on the log for these totals, so not every start asks again. This
      // is no failure, so a second opening says "no-series".
      await attachDerivedToStoredLog(log.id, {
        runTried: runDetailFingerprint(logKm, logMinutes),
        tried: needs.effort ? effortTried(logKm, logMinutes) : undefined,
      });
      return 'skipped';
    }
    // A new profile asks where the heart rate was measured; a log that has one keeps its mark. It runs beside the other requests.
    const asked = needs.detail && !streams.heartSensor && !options.skipSensor && streams.heartRate?.some((v) => v !== null) ? sensorInTime(adapter, activity, since) : undefined;
    // The laps need a request of their own; without them the kilometres still work.
    let laps: StoredLap[] = stored?.laps ?? [];
    if (!storedSet && (needs.runDetail || needs.streams)) {
      try {
        laps = (await adapter.fetchActivityLaps?.(activity, streams.timeSec)) ?? [];
      } catch {
        laps = [];
      }
    }

    // The file is in memory only and the weather can take long: the series go first, so that closing the app loses none.
    if (options.adapter && needs.streams) {
      const early = packStreams(streams, { logId: log.id, externalId: activity.externalId, fetchedAt: new Date().toISOString(), wholeKm: logKm, wholeMinutes: logMinutes, laps, unknownKinds: activity.otherStreams });
      if (early) await putStreamsIfLogStays(early);
    }

    let bestEffort: BestEffort | undefined;
    let tried: string | undefined;
    let reread: BestEffort | undefined;
    let supersede = false;
    if (needs.effort) {
      bestEffort = bestEffortFromStream(streams, TEST_DISTANCE_KM, logKm, logMinutes, resolveTestStops(settings.testStops));
      if (bestEffort) {
        const cur = log.bestEffort;
        const countsOld = isUsableBestEffort(cur) && cur.accepted === true && (cur.v ?? 1) < EFFORT_VERSION && !isStaleEffort(cur, logKm, logMinutes);
        if (countsOld) {
          // The reading that counts stays. The new one takes over at once only when that changes no pace; otherwise it
          // waits for Akkoord in the log sheet.
          const cand: BestEffort = { ...bestEffort, prevMinutes: cur.minutes };
          const logs = (await SessionLogsRepo.getAll()).map((l) => (l.id === log.id ? { ...l, bestEffortReread: cand } : l));
          if (mayAcceptAtOnce(logs, settings, log.id, false, templates)) {
            bestEffort = { ...bestEffort, accepted: true };
            supersede = true;
          } else {
            bestEffort = undefined;
            reread = cand;
          }
        } else {
          if (isUsableBestEffort(cur) && cur.accepted !== true) bestEffort = { ...bestEffort, prevMinutes: cur.minutes };
          const logs = (await SessionLogsRepo.getAll()).map((l) => (l.id === log.id ? { ...l, bestEffort } : l));
          // A new test counts at once, unless it has stops, runs faster than the whole run and changes a pace. An
          // older one only counts at once when no pace changes; otherwise it waits for Akkoord.
          const fresh = effortFreshAllowed(bestEffort, options.fresh === true, logKm, logMinutes);
          if (mayAcceptAtOnce(logs, settings, log.id, fresh, templates)) bestEffort = { ...bestEffort, accepted: true };
        }
      } else {
        tried = effortTried(logKm, logMinutes);
      }
    }

    // One request gives the conditions for the profile and the wind per hour for the headwind.
    let conditions: DetailConditions | undefined;
    let hourlyWind: HourlyWindPoint[] = [];
    if ((needs.detail || (needs.runDetail && !storedSet)) && resolveRunInsight(settings.runInsight).weather && !activity.treadmill && !options.skipWeather) {
      const place = streams.start ?? (settings.homeLocation ? { lat: settings.homeLocation.lat, lon: settings.homeLocation.lon } : undefined);
      if (place) {
        try {
          const weather = await fetchPastWeather(
            { name: '', lat: place.lat, lon: place.lon },
            activity.start,
            activity.durationSec,
            daysBetween(activity.start.slice(0, 10), options.today ?? todayISO()),
            { fetchImpl: options.weatherFetchImpl ?? options.fetchImpl },
          );
          conditions = weather?.conditions;
          hourlyWind = weather?.wind ?? [];
        } catch {
          // No weather is no reason to lose the profile: it compares without it.
        }
      }
    }

    const sensor = (await asked) ?? log.detail?.quality.heartSensor;
    // Also with the series that were stored already: what moves a number reads those.
    if (stored && storedSet && sensor && !stored.heartSensor) await putStreamsIfLogStays({ ...stored, heartSensor: sensor });
    if (sensor) streams.heartSensor ??= sensor;
    const detail = needs.detail ? buildActivityDetail(streams, { source: activity.source, treadmill: activity.treadmill, reportedGainM: activity.elevationGainM, conditions }) : undefined;

    // The headwind per kilometre is worked out while the track is in memory and kept as numbers; the track is dropped.
    let runDetail: RunDetail | undefined;
    let runTried: string | undefined;
    let perKm: (number | null)[] | undefined = stored?.headwindKmh;
    if (needs.runDetail) {
      const wind = storedSet ? windFromStored(stored?.headwindKmh) : windAgainstFn(streams, hourlyWind);
      if (!storedSet) perKm = windPerKm(streams, wind);
      runDetail = buildRunDetail(streams, {
        logKm,
        logMinutes,
        builtAt: new Date().toISOString(),
        laps,
        wind,
        bestKm: activity.kind === 'run' ? TEST_DISTANCE_KM : null,
      });
      if (!runDetail) runTried = runDetailFingerprint(logKm, logMinutes);
    }

    let streamsKept = false;
    if (needs.streams && !storedSet) {
      const packed = packStreams(streams, {
        logId: log.id,
        externalId: activity.externalId,
        fetchedAt: new Date().toISOString(),
        wholeKm: logKm,
        wholeMinutes: logMinutes,
        headwindKmh: perKm,
        laps,
        unknownKinds: activity.otherStreams,
      });
      if (packed) {
        streamsKept = await putStreamsIfLogStays(packed);
      } else {
        // Remembered for these totals, not tried at every start.
        runTried = runDetailFingerprint(logKm, logMinutes);
      }
    }

    // The altitude map along the track. Only the pair and the map altitude on the line are kept.
    const heightCheck = !storedSet && !activity.treadmill ? await heightCheckOf(log, streams, activity.elevationGainM ?? log.outdoorData?.elevationGainM, runDetail, settings.routeHeightCheck, options) : undefined;

    // The stable pieces for the pace at zone 2, because the series are here anyway.
    const piecesAdded = activity.kind === 'run' && !activity.treadmill ? await attachZone2PiecesFromStreams(log, streams) : false;
    // For every kind of activity, also on a treadmill.
    const hrAdded = await attachHrTimeFromStreams(log, streams);
    // In one transaction: the log may have changed while the series were on their way.
    const derived = !!(detail || bestEffort || reread || tried || runDetail || runTried || heightCheck);
    const added = derived && (await attachDerivedToStoredLog(log.id, { detail, bestEffort, reread, supersede, tried, runDetail, runTried, heightCheck }));
    // Last, because the tiles can take long.
    const groundAdded = !storedSet && activity.kind === 'run' && !activity.treadmill ? await attachGroundFromStreams(log, streams, options) : false;
    return added || streamsKept || piecesAdded || groundAdded || hrAdded ? 'attached' : 'skipped';
  } catch (err) {
    failedThisSession.add(log.id);
    options.onError?.(err);
    return 'failed';
  }
}

// Only when the log is still there: an undo or a removal may have taken it away while the series were on their way,
// and loose series must not stay behind. Looks and writes in one transaction.
async function putStreamsIfLogStays(packed: ActivityStreams): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction(['sessionLogs', 'activityStreams'], 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  const there = (await tx.objectStore('sessionLogs').getKey(packed.logId)) !== undefined;
  if (there) await tx.objectStore('activityStreams').put(packed);
  await done;
  return there;
}

// The calibration pair of one run. Only with a track, a number from the watch, the setting not off and no valid pair
// on the log yet. Never throws; the tiles have their own time limit.
async function heightCheckOf(
  log: SessionLog,
  streams: Parameters<typeof trackForHeights>[0],
  watchGainM: number | undefined,
  runDetail: RunDetail | undefined,
  mode: unknown,
  options: AttachOptions,
): Promise<HeightCheck | undefined> {
  if (resolveHeightCheckMode(mode) === 'off' || watchGainM === undefined || !Number.isFinite(watchGainM)) return undefined;
  const { km, minutes } = testTotals(log);
  if (log.heightCheck && !isStaleHeightCheck(log.heightCheck, km, minutes)) return undefined;
  const track = trackForHeights(streams);
  if (!track) return undefined;
  // Nothing leaves the phone after a run without a yes to the first route question.
  if (!(await hasRouteConsent())) return undefined;
  try {
    const heights = options.heights ?? (options.fetchImpl ? mapterhornHeights({ pdok: false, fetchImpl: options.fetchImpl }) : sharedTrackHeights());
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => resolve(undefined), HEIGHT_LIMIT_MS + 1_000);
    });
    const answer = await Promise.race([heights(track.points), late]);
    clearTimeout(timer);
    if (!answer || !answer.ok) return undefined;
    return heightCheckFrom({ points: answer.points, distM: track.distM, height: answer.height, watchGainM, wholeKm: km, wholeMinutes: minutes, builtAt: new Date().toISOString(), lineDistM: runDetail?.line.distM });
  } catch {
    return undefined;
  }
}

// Adds only the derived fields the log does not have yet, on the log as it is stored now and in one transaction.
// Nothing measured is touched. Returns whether anything was added.
async function attachDerivedToStoredLog(
  logId: string,
  derived: { detail?: ActivityDetail; bestEffort?: BestEffort; reread?: BestEffort; supersede?: boolean; tried?: string; runDetail?: RunDetail; runTried?: string; heightCheck?: HeightCheck },
): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  if (!current || current.trim) {
    await tx.done;
    return false;
  }
  const add: Partial<SessionLog> = {};
  let dropReread = false;
  if (derived.detail && !current.detail) add.detail = derived.detail;
  if (derived.bestEffort) {
    // Added when there is none, or when the existing one was read for other totals. One that is still good is never
    // written over.
    const { km, minutes } = testTotals(current);
    const cur = current.bestEffort;
    // One that waits and was read before stops were told apart is read once more. One that counts is never written
    // over, except by a reading that changes no pace (`supersede`).
    const again = isUsableBestEffort(cur) && (cur.v ?? 1) < EFFORT_VERSION && (cur.accepted !== true || derived.supersede === true);
    if (!isUsableBestEffort(cur) || isStaleEffort(cur, km, minutes) || again) {
      add.bestEffort = derived.bestEffort;
      dropReread = true;
    }
  }
  if (derived.reread) {
    // A candidate next to the one that counts, written when there is none for these totals yet.
    const { km, minutes } = testTotals(current);
    const old = current.bestEffortReread;
    if (!isUsableBestEffort(old) || isStaleEffort(old, km, minutes)) add.bestEffortReread = derived.reread;
  }
  if (derived.tried && !derived.bestEffort && !derived.reread && current.bestEffortTried !== derived.tried) add.bestEffortTried = derived.tried;
  if (derived.runDetail) {
    // Added when there is none, or when the existing one was read for other totals. One that is still good is never
    // written over.
    const { km, minutes } = testTotals(current);
    if (!isUsableRunDetail(current.runDetail) || isStaleRunDetail(current.runDetail, km, minutes)) add.runDetail = derived.runDetail;
  }
  if (derived.runTried && current.runDetailTried !== derived.runTried) add.runDetailTried = derived.runTried;
  if (derived.heightCheck) {
    // As with `runDetail`: only when there is none, or when the existing one was made for other totals.
    const { km, minutes } = testTotals(current);
    if (!current.heightCheck || isStaleHeightCheck(current.heightCheck, km, minutes)) add.heightCheck = derived.heightCheck;
  }
  if (Object.keys(add).length === 0) {
    await tx.done;
    return false;
  }
  const next: SessionLog = { ...current, ...add };
  if (dropReread && !add.bestEffortReread) delete next.bestEffortReread;
  await tx.store.put(next);
  await tx.done;
  return true;
}

// Your Akkoord: from now on the test counts with its best stretch. It only sets the flag on the derived effort, and
// only while that fits the current totals of the log.
export async function acceptBestEffort(logId: string): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  if (current && !current.trim && current.bestEffortReread) {
    // A new reading next to the one that counts takes over, and the candidate is cleaned up.
    const r = current.bestEffortReread;
    const t = testTotals(current);
    if (isUsableBestEffort(r) && !isStaleEffort(r, t.km, t.minutes)) {
      const { bestEffortReread: _gone, ...rest } = current;
      void _gone;
      const { prevMinutes: _p, ...taken } = r;
      void _p;
      await tx.store.put({ ...rest, bestEffort: { ...taken, accepted: true } });
      await tx.done;
      return true;
    }
  }
  const b = current?.bestEffort;
  if (!current || current.trim || !isUsableBestEffort(b) || b.accepted === true) {
    await tx.done;
    return false;
  }
  const { km, minutes } = testTotals(current);
  if (isStaleEffort(b, km, minutes)) {
    await tx.done;
    return false;
  }
  await tx.store.put({ ...current, bestEffort: { ...b, accepted: true } });
  await tx.done;
  return true;
}

// For a linked test run without its best 5 km: finds its activity in what the watch last gave and reads the series
// once. Never throws.
export async function ensureBestEffort(logId: string, options: AttachOptions = {}): Promise<AttachResult> {
  try {
    const log = (await SessionLogsRepo.getAll()).find((l) => l.id === logId);
    if (!log || !log.externalId || !wantsBestEffort(log, options.today ?? todayISO())) return 'skipped';
    const state = await getWatchState();
    // An activity that fell out of the last fetches gets a minimal one, so a test from a few weeks back is still read.
    // No weather is fetched for that one.
    const known = [...state.activities, ...state.history].find((a) => a.externalId === log.externalId);
    const activity: ExternalActivity = known ?? {
      externalId: log.externalId,
      source: log.source === 'garmin' ? 'garmin' : 'import',
      start: `${log.completedDate}T00:00:00`,
      kind: 'run',
      durationSec: Math.max(60, Math.round(testTotals(log).minutes * 60)),
      treadmill: (log.cardioData ?? log.outdoorData)?.environment === 'treadmill',
      streamsAvailable: WANTED_STREAMS,
    };
    return await attachActivityDetail(activity, known ? options : { ...options, skipWeather: true });
  } catch {
    return 'failed';
  }
}

const RECENT_TEST_DAYS = 60;
const RECENT_TEST_TIMEOUT_MS = 20_000;

// At the start, in the background: test runs that still want their best 5 km, one after the other, each with a time
// limit. A test that was read counts at once or waits for Akkoord. Never throws; returns whether anything was added.
export async function ensureRecentTestEfforts(options: AttachOptions & { today?: string } = {}): Promise<boolean> {
  let added = false;
  try {
    const today = options.today ?? todayISO();
    const logs = (await SessionLogsRepo.getAll())
      .filter((l) => l.externalId && wantsBestEffort(l, today) && daysBetween(l.completedDate, today) <= RECENT_TEST_DAYS && daysBetween(l.completedDate, today) >= 0)
      .sort((a, b) => b.completedDate.localeCompare(a.completedDate));
    for (const log of logs) {
      try {
        const result = await withTimeout(ensureBestEffort(log.id, options), RECENT_TEST_TIMEOUT_MS);
        if (result === 'attached') added = true;
      } catch {
        // A failure or a timeout goes on with the next one.
      }
    }
  } catch {
    // A background step never shows an error.
  }
  return added;
}

// For the whole fetch, before the sheet says so. Each request has its own limit of 15 seconds.
const ENSURE_TIMEOUT_MS = 25_000;

export type EnsureOutcome =
  // The log has its kilometres and, if wanted, its series.
  | 'ready'
  | 'added'
  // The switch "Details van loopjes en tochten" is off.
  | 'off'
  // Not a run from the watch, or no connection with the source.
  | 'no-link'
  // The source gave no usable series; not asked again for the same totals.
  | 'no-series'
  | 'failed'
  | 'timeout';

// Undefined when there is nothing to say. `manual`: after a tap on "Details ophalen" nothing tries again by itself.
export function ensureOutcomeText(outcome: EnsureOutcome, manual = false): string | undefined {
  switch (outcome) {
    case 'ready':
      return undefined;
    case 'added':
      return manual ? 'Opgehaald. Kilometer na kilometer staat nu bij Run in detail.' : undefined;
    case 'off':
      return 'Details van lopen en tochten staan uit. Er zijn geen kilometers opgehaald.';
    case 'no-link':
      return 'Kilometer na kilometer komt van je horloge, via intervals.icu.';
    case 'no-series':
      return 'intervals.icu heeft van deze training geen reeks per moment. Er is niets veranderd.';
    case 'failed':
      return `Het ophalen lukte niet. Er is niets veranderd. ${manual ? 'Probeer het later nog eens.' : 'De volgende keer dat je de app opent, probeert hij het opnieuw.'}`;
    case 'timeout':
      return `Het ophalen duurde te lang. Er is niets veranderd. ${manual ? 'Probeer het later nog eens.' : 'De volgende keer dat je de app opent, probeert hij het opnieuw.'}`;
  }
}

// Strength, a ride or anything else has no series ASCEND uses, so nothing is fetched for it.
function kindOfLog(log: SessionLog): ExternalActivityKind | undefined {
  if (logSport(log) === 'running') return 'run';
  if (isWalkOrTripLog(log)) return 'hike';
  return undefined;
}

// Runs when the sheet or the detail screen of a run opens: fills in the kilometres and the series once per set of
// totals. Never throws and always answers within ENSURE_TIMEOUT_MS.
export async function ensureRunDetail(logId: string, options: AttachOptions = {}): Promise<EnsureOutcome> {
  // A tap asks again, also after a failure earlier this session, and only for this log.
  if (options.manual) failedThisSession.delete(logId);
  const work = async (): Promise<EnsureOutcome> => {
    const log = (await SessionLogsRepo.getAll()).find((l) => l.id === logId);
    if (!log || !log.externalId || log.trim) return 'no-link';
    const kind = kindOfLog(log);
    if (!kind) return 'no-link';
    const state = await getWatchState();
    if (!detailsWanted(state.use)) return 'off';
    const settings = await SettingsRepo.get();
    const streamsFresh = await streamsAreFresh(log);
    const needs = needsOf(log, { keepStreams: settings.keepStreams !== false, streamsFresh, retry: !failedThisSession.has(log.id), today: options.today ?? todayISO() });
    // The best 5 km of a test and the profile have their own routes; this is about the kilometres and the series.
    if (!needs.runDetail && !needs.streams) {
      const { km, minutes } = testTotals(log);
      if (!isUsableRunDetail(log.runDetail) && log.runDetailTried === runDetailFingerprint(km, minutes)) return 'no-series';
      return failedThisSession.has(log.id) ? 'failed' : 'ready';
    }
    // Another source has nothing to ask again; its kilometres can only come from the stored series.
    if (intervalsActivityId(log.externalId) ? !(await getConnection()) : !streamsFresh) return 'no-link';
    // Without the activity from the last fetches: everything ASCEND uses.
    const known = [...state.activities, ...state.history].find((a) => a.externalId === log.externalId);
    const activity: ExternalActivity = known ?? {
      externalId: log.externalId,
      source: log.source === 'garmin' ? 'garmin' : 'import',
      start: `${log.completedDate}T00:00:00`,
      kind,
      durationSec: Math.max(60, Math.round(testTotals(log).minutes * 60)),
      treadmill: (log.cardioData ?? log.outdoorData)?.environment === 'treadmill',
      streamsAvailable: WANTED_STREAMS,
    };
    const result = await attachActivityDetail(activity, known ? options : { ...options, skipWeather: true });
    if (result === 'failed') return 'failed';
    const after = (await SessionLogsRepo.getAll()).find((l) => l.id === logId);
    if (result === 'attached') return 'added';
    return after?.runDetail ? 'ready' : 'no-series';
  };
  try {
    return await withTimeout(work(), options.timeoutMs ?? ENSURE_TIMEOUT_MS);
  } catch (err) {
    return err instanceof TimeoutError ? 'timeout' : 'failed';
  }
}

// The standing still before the first and after the last movement of a run, from its stored series. Only read, never
// written. Undefined when the series are not stored, belong to other totals, or the log was cut.
export async function edgePausesFor(log: Pick<SessionLog, 'id' | 'runDetail'> & { trim?: unknown }, timeoutMs = 3000): Promise<EdgePauses | undefined> {
  const rd = log.runDetail;
  if (!rd || log.trim) return undefined;
  try {
    const stored = await withTimeout(ActivityStreamsRepo.get(log.id), timeoutMs);
    if (!stored || isStaleRunDetail(stored, rd.wholeKm, rd.wholeMinutes)) return undefined;
    const set = unpackStreams(stored);
    return set ? edgePausesOfStreams(set) : undefined;
  } catch {
    return undefined;
  }
}

// Only when the log has no profile yet. Returns whether it was added.
export async function attachDetailToStoredLog(logId: string, detail: ActivityDetail): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  if (!current || current.detail || current.trim) {
    await tx.done;
    return false;
  }
  await tx.store.put({ ...current, detail });
  await tx.done;
  return true;
}
