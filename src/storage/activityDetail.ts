// ASCEND: the compact profile of a stored run or tocht, and its full series.
//
// When a run or tocht from the watch is stored, one request fetches its series
// (the adapter, integrations/intervalsIcu.ts), the weather of that day is looked
// up for a place rounded to two decimals, engine/activityDetail.ts makes the
// profile of 48 pieces, and the profile is put on the log as `detail`. The same request
// gives the full series, which are packed and kept in their own store (`activityStreams`,
// engine/streamPack.ts) unless "Volledige reeks bewaren" is off, and the kilometres and
// laps (`runDetail`, engine/runDetail.ts) go on the log. The track is not kept at all: it
// is used for the heading per kilometre (the wind) and let go.
//
// Only a log that lacks something gets it, and only that field is added: the log is not
// otherwise touched. The work never throws and never blocks the save; a failure leaves the
// log as it was, and it can be fetched another time
// (docs/beslissingen/2026-10-22-loopinzicht.md,
// docs/beslissingen/2026-10-27-run-in-detail-gegevens.md). One log at a time: background
// jobs run after each other.

import { ActivityStreamsRepo, getDB, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo } from './database';
import type { ActivityDetail } from '../models/activityDetail';
import type { BestEffort, SessionLog } from '../models/training';
import type { RunDetail } from '../models/runDetail';
import type { ActivityStreams, StoredLap } from '../models/activityStreams';
import { bestEffortFromStream, resolveTestStops, EFFORT_VERSION, effortTried, isStaleEffort, isUsableBestEffort } from '../engine/bestEffort';
import { TEST_DISTANCE_KM, testTotals } from '../engine/racePrediction';
import { effortFreshAllowed, mayAcceptAtOnce, wantsBestEffort } from '../engine/testJudgment';
import { getConnection, getWatchState } from './externalActivities';
import type { ExternalActivity, ExternalActivityKind } from '../engine/activityImport';
import { buildActivityDetail } from '../engine/activityDetail';
import { resolveRunInsight } from '../engine/runInsightSettings';
import { detailsWanted } from '../engine/watchUse';
import { createIntervalsIcuAdapter, streamsToRequest, WANTED_STREAMS } from '../integrations/intervalsIcu';
import { fetchPastWeather, type FetchOptions, type HourlyWindPoint } from '../integrations/openMeteo';
import { buildRunDetail, edgePausesOfStreams, isStaleRunDetail, type EdgePauses, isUsableRunDetail, runDetailFingerprint, windAgainstFn, windFromStored, windPerKm } from '../engine/runDetail';
import { packStreams, unpackStreams } from '../engine/streamPack';
import { isWalkOrTripLog, logSport } from '../engine/sports';
import type { DetailConditions } from '../models/activityDetail';
import { daysBetween, todayISO } from '../utils/dates';
import { TimeoutError, withTimeout } from '../utils/withTimeout';
import { attachZone2PiecesFromStreams } from './zone2Pieces';
import { attachHrTimeFromStreams } from './hrTime';
import type { HeightFn } from '../models/route';
import type { HeightCheck } from '../models/heightCheck';
import { heightCheckFrom, isStaleHeightCheck, trackForHeights } from '../engine/heightCalibration';
import { resolveHeightCheckMode } from '../engine/routeClimbPlan';
import { hasRouteConsent } from './routeProposal';
import { mapterhornHeights, sharedTrackHeights, HEIGHT_LIMIT_MS } from '../integrations/elevationTiles';

export type AttachResult = 'attached' | 'skipped' | 'failed';

export interface AttachOptions extends FetchOptions {
  // The weather lookup may use its own fetch in a test.
  weatherFetchImpl?: typeof fetch;
  today?: string;
  // The test has just come in (linked right after it was saved): its best stretch may count at
  // once. Left out when an older test is opened later: then it counts at once only when it
  // changes no pace, and otherwise waits for your Akkoord in the log sheet.
  fresh?: boolean;
  // The start of the activity is not known exactly (rebuilt from the log): no weather lookup.
  skipWeather?: boolean;
  // How long ensureRunDetail waits before it says so (a test makes it short).
  timeoutMs?: number;
  // A tap on "Details ophalen" (engine/detailFetch.ts): ask once more, even when this log failed
  // earlier this session. Only for the one log of the tap.
  manual?: boolean;
  // De hoogte uit de tegels voor het ijkpaar (een test geeft er een eigen); standaard de gedeelde bron.
  heights?: HeightFn;
  // Hoort welke fout een poging liet mislukken (Oudere lopen ophalen stopt bij de eerste 'wacht even' van de bron).
  onError?: (err: unknown) => void;
}

// A series that could not be fetched this session (no connection, no stream): not asked again
// until the app is opened anew. A series that was fetched but gave no best stretch is kept on
// the log instead (SessionLog.bestEffortTried), and one that gave no kilometres on
// SessionLog.runDetailTried.
const failedThisSession = new Set<string>();

// Forgets which logs failed this session (a new session, or a test).
export function forgetFailures(): void {
  failedThisSession.clear();
}

// Which activities have a profile at all: runs and tochten that say they have
// series ASCEND can use, and that are not strength or a ride.
export function wantsDetail(activity: Pick<ExternalActivity, 'kind' | 'streamsAvailable'>): boolean {
  return (activity.kind === 'run' || activity.kind === 'hike') && streamsToRequest(activity.streamsAvailable).length > 0;
}

let chain: Promise<unknown> = Promise.resolve();

export function attachActivityDetail(activity: ExternalActivity, options: AttachOptions = {}): Promise<AttachResult> {
  const job = chain.then(() => attachNow(activity, options));
  chain = job.catch(() => undefined);
  return job.catch(() => 'failed' as const);
}

// What a log still lacks of what the series can give.
export interface DetailNeeds {
  detail: boolean;
  effort: boolean;
  runDetail: boolean;
  streams: boolean;
}

export function needsOf(log: SessionLog, opts: { keepStreams: boolean; streamsFresh: boolean; retry: boolean; today?: string }): DetailNeeds {
  const { km, minutes } = testTotals(log);
  const rd = log.runDetail;
  // Series that gave nothing for these totals (runDetailTried) are not fetched again for the
  // profile either; a correction at the source changes the totals and tries once more.
  const gaveNothing = log.runDetailTried === runDetailFingerprint(km, minutes);
  return {
    detail: !log.detail && !gaveNothing,
    effort: wantsBestEffort(log, opts.today) && opts.retry,
    runDetail: opts.retry && (!isUsableRunDetail(rd) || isStaleRunDetail(rd, km, minutes)) && !gaveNothing,
    // A set that gave nothing (or could not be packed) for these totals is not asked for again.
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

async function attachNow(activity: ExternalActivity, options: AttachOptions): Promise<AttachResult> {
  if (!wantsDetail(activity)) return 'skipped';
  const state = await getWatchState();
  if (!detailsWanted(state.use)) return 'skipped';
  const log = (await SessionLogsRepo.getAll()).find((l) => l.externalId === activity.externalId);
  // A log that was cut has the profile of what is kept (or none): never of the whole.
  if (!log || log.trim) return 'skipped';
  const settings = await SettingsRepo.get();
  const needs = needsOf(log, { keepStreams: settings.keepStreams !== false, streamsFresh: await streamsAreFresh(log), retry: !failedThisSession.has(log.id), today: options.today ?? todayISO() });
  if (!anyNeed(needs)) return 'skipped';
  const templates = await SessionTemplatesRepo.getAll();
  const connection = await getConnection();
  if (!connection) return 'skipped';

  try {
    const { km: logKm, minutes: logMinutes } = testTotals(log);
    // The kilometres can be worked out again from a set that is kept, without asking the source.
    const stored = needs.runDetail && !needs.detail && !needs.effort && !needs.streams ? await ActivityStreamsRepo.get(log.id) : undefined;
    const storedSet = stored && !isStaleRunDetail(stored, logKm, logMinutes) ? unpackStreams(stored) : undefined;

    const adapter = createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });
    const streams = storedSet ?? (await adapter.fetchActivityStreams!(activity));
    if (!streams) {
      // The source has no series for it: written on the log for these totals, so it is not
      // asked again at every opening (a correction at the source changes the totals). Not a
      // failure: the fingerprint does the work, so a second opening says "no-series".
      await attachDerivedToStoredLog(log.id, {
        runTried: runDetailFingerprint(logKm, logMinutes),
        tried: needs.effort ? effortTried(logKm, logMinutes) : undefined,
      });
      return 'skipped';
    }
    // The laps come in a request of their own; without them the kilometres still work.
    let laps: StoredLap[] = stored?.laps ?? [];
    if (!storedSet && (needs.runDetail || needs.streams)) {
      try {
        laps = (await adapter.fetchActivityLaps?.(activity, streams.timeSec)) ?? [];
      } catch {
        laps = [];
      }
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
          // The one that counts stays. The new reading is a candidate: it takes over at once only when
          // that changes no pace, otherwise it waits for Akkoord in the log sheet.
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
          // A new test counts at once (not when it has stops and runs faster than the whole run, and
          // changes a pace); an older one only when no pace changes, else it waits for Akkoord.
          const fresh = effortFreshAllowed(bestEffort, options.fresh === true, logKm, logMinutes);
          if (mayAcceptAtOnce(logs, settings, log.id, fresh, templates)) bestEffort = { ...bestEffort, accepted: true };
        }
      } else {
        tried = effortTried(logKm, logMinutes);
      }
    }

    // The weather of the day: the conditions for the profile, the wind of each hour for the
    // wind against you. One request; no weather is no reason to lose the rest.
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

    const detail = needs.detail ? buildActivityDetail(streams, { source: activity.source, treadmill: activity.treadmill, reportedGainM: activity.elevationGainM, conditions }) : undefined;

    // The kilometres. The wind per kilometre is worked out while the track is still in memory
    // and kept as numbers; the track itself goes with the StreamSet.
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

    // The full series in their own store. Packed before the StreamSet is let go.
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
        // Series that cannot be packed: remembered for these totals, not tried at every opening.
        runTried = runDetailFingerprint(logKm, logMinutes);
      }
    }

    // Het ijkpaar voor de hoogtemeters (engine/heightCalibration.ts): de hoogtekaart langs het spoor, terwijl het
    // spoor nog in het geheugen is. Alleen het paar en de kaarthoogte op de lijn blijven; het spoor gaat mee met de
    // StreamSet. Geen tegels, te laat of mislukt: geen paar, en niets meldt zich.
    const heightCheck = !storedSet && !activity.treadmill ? await heightCheckOf(log, streams, activity.elevationGainM ?? log.outdoorData?.elevationGainM, runDetail, settings.routeHeightCheck, options) : undefined;

    // De stabiele stukken voor tempo bij zone 2 (engine/zone2Pieces.ts): de reeks is er nu toch.
    const piecesAdded = activity.kind === 'run' && !activity.treadmill ? await attachZone2PiecesFromStreams(log, streams) : false;
    // De seconden per hartslag voor de zonebalk als uitslag (engine/hrTime.ts): elke soort, ook op de band.
    const hrAdded = await attachHrTimeFromStreams(log, streams);
    if (!detail && !bestEffort && !reread && !tried && !runDetail && !runTried && !heightCheck) return streamsKept || piecesAdded || hrAdded ? 'attached' : 'skipped';
    // Read and write in one transaction: the log may have changed while the
    // series were on their way (your feeling, a putting back), and this only
    // adds the derived fields, never writes back an older copy of the rest.
    const added = await attachDerivedToStoredLog(log.id, { detail, bestEffort, reread, supersede, tried, runDetail, runTried, heightCheck });
    return added || streamsKept || piecesAdded || hrAdded ? 'attached' : 'skipped';
  } catch (err) {
    failedThisSession.add(log.id);
    options.onError?.(err);
    return 'failed';
  }
}

// De reeks bewaren, alleen als het log er nog staat: in de tijd dat de reeks onderweg was kan Ongedaan maken
// (storage/oldRuns.ts#undoOldRuns) of een verwijderen het log hebben weggehaald, en dan blijft er geen losse reeks.
// Kijken en schrijven in één transactie.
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

// Het ijkpaar van één loop, of undefined. Alleen met spoor, een getal van het horloge, de instelling niet op Uit,
// een ja op de eerste routevraag en nog geen geldig paar op het log. Gooit nooit: de tegels hebben hun eigen tijdsgrens (HEIGHT_LIMIT_MS).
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
  // Alleen na je ja op de eerste routevraag: zonder dat ja gaat er na een loop niets de deur uit.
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

// Adds what is derived from the series (the profile, the best effort of a test, the
// kilometres) to the log as it is stored now, in one readwrite transaction, and only what the
// log does not have yet. Nothing measured is touched. Returns whether anything was added.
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
    // Added when there is none, or when the one there was read for other totals (a correction at
    // the source). One that is still good is never written over.
    const { km, minutes } = testTotals(current);
    const cur = current.bestEffort;
    // One that waits and was read before stops were told apart is read once more; one that counts is
    // never written over, except by a new reading that changes no pace (`supersede`).
    const again = isUsableBestEffort(cur) && (cur.v ?? 1) < EFFORT_VERSION && (cur.accepted !== true || derived.supersede === true);
    if (!isUsableBestEffort(cur) || isStaleEffort(cur, km, minutes) || again) {
      add.bestEffort = derived.bestEffort;
      dropReread = true;
    }
  }
  if (derived.reread) {
    // A candidate next to the one that counts; written when none is there for these totals yet.
    const { km, minutes } = testTotals(current);
    const old = current.bestEffortReread;
    if (!isUsableBestEffort(old) || isStaleEffort(old, km, minutes)) add.bestEffortReread = derived.reread;
  }
  if (derived.tried && !derived.bestEffort && !derived.reread && current.bestEffortTried !== derived.tried) add.bestEffortTried = derived.tried;
  if (derived.runDetail) {
    // Added when there is none, or when the one there was read for other totals. One that is
    // still good is never written over.
    const { km, minutes } = testTotals(current);
    if (!isUsableRunDetail(current.runDetail) || isStaleRunDetail(current.runDetail, km, minutes)) add.runDetail = derived.runDetail;
  }
  if (derived.runTried && current.runDetailTried !== derived.runTried) add.runDetailTried = derived.runTried;
  if (derived.heightCheck) {
    // Zoals `runDetail`: alleen als er geen is, of de bestaande voor andere totalen gemaakt is.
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

// Your Akkoord: from now on the test counts with its best stretch. Only the flag on the derived
// best effort is set, and only when it is still good for the totals the log has now.
export async function acceptBestEffort(logId: string): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  if (current && !current.trim && current.bestEffortReread) {
    // A new reading next to the one that counts: it takes over, the candidate is cleaned up.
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

// A test run that was linked before the best 5 km existed: look for its activity in what
// the watch last gave, and read the series once. Never throws.
export async function ensureBestEffort(logId: string, options: AttachOptions = {}): Promise<AttachResult> {
  try {
    const log = (await SessionLogsRepo.getAll()).find((l) => l.id === logId);
    if (!log || !log.externalId || !wantsBestEffort(log, options.today ?? todayISO())) return 'skipped';
    const state = await getWatchState();
    // What is known of the activity from the last fetches (the new ones, then the older ones); an
    // activity that fell out of both gets the minimal one ensureRunDetail makes, so a test from a
    // few weeks back is still read. No weather is fetched for it.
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

// How far back the opening looks for a test that still wants its best 5 km, and how long one read may take.
const RECENT_TEST_DAYS = 60;
const RECENT_TEST_TIMEOUT_MS = 20_000;

// At the opening, in the background: the test runs of the last 60 days that carry an activity and
// still want their best 5 km, one after the other, each with a limit in time. What is read for the
// same totals is not asked again (the fingerprints), a test that was read counts at once or waits for
// Akkoord (the line on Vandaag). Never throws; returns whether anything was added.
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
        // Next one (a timeout too).
      }
    }
  } catch {
    // Never an error outwards.
  }
  return added;
}

// --- an older run: fill in the kilometres and the series when its sheet opens ------------------

// How long the whole fetch may take before the sheet says so (the requests each have their own
// limit of 15 seconds).
const ENSURE_TIMEOUT_MS = 25_000;

export type EnsureOutcome =
  // Nothing to do: the log has its kilometres and, if wanted, its series.
  | 'ready'
  // Fetched and stored.
  | 'added'
  // The switch "Details van loopjes en tochten" is off.
  | 'off'
  // Not a watch run, or no connection with the source.
  | 'no-link'
  // The source gave no usable series for it (tried once; not asked again for the same totals).
  | 'no-series'
  | 'failed'
  | 'timeout';

// The sentence to show for an outcome; undefined when there is nothing to say. `manual`: the
// outcome of a tap on "Details ophalen", where nothing tries again by itself.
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

// Only a run is read as a run and a walk, tocht or bergtocht as a hike; strength, a ride or
// anything else has no series ASCEND uses, so nothing is fetched for it.
function kindOfLog(log: SessionLog): ExternalActivityKind | undefined {
  if (logSport(log) === 'running') return 'run';
  if (isWalkOrTripLog(log)) return 'hike';
  return undefined;
}

// Called when the sheet or the detail screen of a run opens: once per log (and per set of
// totals), fills in the kilometres and the series of a run that has none. Never throws and
// always answers within ENSURE_TIMEOUT_MS with something to show.
export async function ensureRunDetail(logId: string, options: AttachOptions = {}): Promise<EnsureOutcome> {
  // A tap asks again, also after a failure earlier this session; only for this log.
  if (options.manual) failedThisSession.delete(logId);
  const work = async (): Promise<EnsureOutcome> => {
    const log = (await SessionLogsRepo.getAll()).find((l) => l.id === logId);
    if (!log || !log.externalId || log.trim) return 'no-link';
    const kind = kindOfLog(log);
    if (!kind) return 'no-link';
    const state = await getWatchState();
    if (!detailsWanted(state.use)) return 'off';
    const settings = await SettingsRepo.get();
    const needs = needsOf(log, { keepStreams: settings.keepStreams !== false, streamsFresh: await streamsAreFresh(log), retry: !failedThisSession.has(log.id), today: options.today ?? todayISO() });
    // The best 5 km of a test and the profile have their own routes; here it is about the new parts.
    if (!needs.runDetail && !needs.streams) {
      const { km, minutes } = testTotals(log);
      if (!isUsableRunDetail(log.runDetail) && log.runDetailTried === runDetailFingerprint(km, minutes)) return 'no-series';
      return failedThisSession.has(log.id) ? 'failed' : 'ready';
    }
    if (!(await getConnection())) return 'no-link';
    // What is known of the activity from the last fetches; else everything ASCEND uses.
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

// The standing still before the first and after the last movement of a run, from its kept series,
// for the screen "Run in detail" (2026-11-03-testloop-in-detail.md). Only read, never written.
// Undefined when the series is not kept, belongs to other totals, or the log was cut.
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

// Adds the profile to the log as it is stored now, in one readwrite
// transaction, and only when it has none yet. Returns whether it was added.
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
