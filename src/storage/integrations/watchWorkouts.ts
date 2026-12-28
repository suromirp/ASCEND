// The books of "Trainingen naar je horloge sturen": the switch (off by default) and which events ASCEND put in the
// intervals.icu agenda, by planned session, with their fingerprint and event id. So a move becomes an update, a skipped
// training a delete, and nothing is sent twice. Not part of any export: it describes the link of this phone with one
// account. engine/integrations/watchWorkout.ts decides what goes to the watch.

import { PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, resetToDemoData } from '../core/database';
import { getConnection, isFetchDue, MIN_FETCH_INTERVAL_MINUTES } from './externalActivities';
import { createWorkoutEvents, deleteWorkoutEvents, fetchAscendEvents, updateWorkoutEvent } from '../../integrations/intervals/workoutEvents';
import { fetchRunSetting } from '../../integrations/intervals/sportSettings';
import { fetchWorkoutFile, heartTargetsOf } from '../../integrations/intervals/workoutFile';
import { IntervalsError, intervalsErrorMessage, type IntervalsConnection } from '../../integrations/intervals/connection';
import type { FetchOptions } from '../../integrations/intervals/request';
import { planWatchSync, selectWatchWorkouts, type TrackedWorkout, type WatchWorkout } from '../../engine/integrations/watchWorkout';
import { walkHrFromSettings } from '../../engine/body/walkHeartRate';
import { hasAscendHeartRate, ownThreshold, resolveWatchHrMode, watchHrPlanFromSettings, type IntervalsHrBasis } from '../../engine/integrations/watchHeartRate';
import { checkBeats, type BeatCheck } from '../../engine/integrations/watchBeats';
import { judgmentOptions, pacesFromLogs } from '../../engine/running/testJudgment';
import { shortTestDone, watchShortTest } from '../../engine/running/shortTest';
import { addDays, todayISO } from '../../utils/dates';
import { watchText } from '../../text/watch';
import { getWatchWorkoutState, putState, type WatchWorkoutState, type WorkoutOptions } from './watchWorkoutState';
import { keepThreshold, putThreshold, restoreThreshold } from './watchThreshold';
import { clearTrainingPlace, getTrainingPlaces, saveTrainingPlace } from '../route/trainingPlace';

export { getWatchWorkoutState, WATCH_STATE_EVENT, type WatchWorkoutState } from './watchWorkoutState';

type KeepThresholdResult =
  | { status: 'ok' }
  | { status: 'not-restored' }
  /** The threshold is back, but the workouts in the agenda could not follow yet. */
  | { status: 'not-sent'; message: string }
  | { status: 'error' };

/**
 * On only remembers the yes; the caller runs a round, which writes. Off puts back what stood in intervals.icu, unless
 * somebody else changed it since, and sends the coming workouts again on it.
 */
export function setThresholdKept(keep: boolean, options: WorkoutOptions = {}): Promise<KeepThresholdResult> {
  return inRow(() => setThresholdKeptNow(keep, options));
}

async function setThresholdKeptNow(keep: boolean, options: WorkoutOptions): Promise<KeepThresholdResult> {
  try {
    // Never asked for, so there is nothing to give back.
    if (!keep && !(await getWatchWorkoutState()).threshold) return { status: 'ok' };
    await putThreshold({ keep, problem: undefined });
    return keep ? { status: 'ok' } : await giveBackNow(options);
  } catch {
    return { status: 'error' };
  }
}

// The old threshold and the workouts in the agenda go together: percentages of the one give wrong beats with the other.
// With sending on the workouts go again, whatever became of the threshold; with sending off what is left of them goes
// first, and when that fails the threshold stays too.
async function giveBackNow(options: WorkoutOptions): Promise<KeepThresholdResult> {
  const { enabled, items, threshold } = await getWatchWorkoutState();
  // With sending on a round goes anyway: an earlier one may have failed after the threshold was back.
  if (!enabled && !threshold?.before) return { status: 'ok' };
  const today = options.today ?? todayISO();
  if (!enabled && Object.values(items).some((t) => t.date >= today) && (await removeWatchWorkoutsNow(options)).status !== 'ok') return { status: 'not-restored' };
  if (enabled) {
    // The round itself puts the threshold back before it sends.
    await putState({ ...(await getWatchWorkoutState()), items: withoutChecks(items) });
    const sent = await runSync({ ...options, force: true });
    if ((await getWatchWorkoutState()).threshold?.before) return { status: 'not-restored' };
    return sent.status === 'error' ? { status: 'not-sent', message: sent.message } : { status: 'ok' };
  }
  return (await restoreThreshold(options.connection ?? (await getConnection()), options)) === 'failed' ? { status: 'not-restored' } : { status: 'ok' };
}

const withoutChecks = (items: Record<string, TrackedWorkout>) => Object.fromEntries(Object.entries(items).map(([id, t]) => [id, { ...t, check: undefined }]));

// Reads only when needed: the choice is ASCEND's zones, and ASCEND has a threshold or maximum of its own. A failed read
// keeps what was known and marks it failed, which the row in Instellingen shows. Writes only on change.
async function refreshHrBasis(
  state: WatchWorkoutState,
  settings: { watchHeartRate?: 'ascend' | 'intervals'; heartRate?: { maxHr?: number; lthr?: number } },
  connection: IntervalsConnection | null | undefined,
  options: FetchOptions,
  now: Date,
  mayWrite: boolean,
): Promise<IntervalsHrBasis | undefined> {
  const mode = resolveWatchHrMode({ mode: settings.watchHeartRate });
  // No longer kept, or the zones of intervals.icu are chosen: what stood there comes back first. A failure is tried
  // again at the next round.
  if (connection && mayWrite && state.threshold?.before && (mode === 'intervals' || !state.threshold.keep)) {
    await restoreThreshold(connection, { ...options, now });
    state = await getWatchWorkoutState();
  }
  if (mode !== 'ascend' || !hasAscendHeartRate(settings.heartRate) || !connection) return state.hrBasis;
  let next: IntervalsHrBasis;
  try {
    const read = await fetchRunSetting(connection, options);
    const held = mayWrite && state.threshold?.keep ? await keepThreshold(read, ownThreshold(settings.heartRate), connection, options) : read;
    // Percentages of a threshold that may not stand there any more would give wrong beats, so then the zone name goes.
    next = held === 'unsure' ? { failed: true } : { lthr: held?.lthr, maxHr: held?.maxHr, readAt: now.toISOString() };
  } catch {
    next = { ...state.hrBasis, failed: true };
  }
  const before = state.hrBasis;
  const same = before?.lthr === next.lthr && before?.maxHr === next.maxHr && !!before?.failed === !!next.failed;
  if (same) return before;
  try {
    await putState({ ...(await getWatchWorkoutState()), hrBasis: next });
  } catch {
    // Not kept: the next round reads again.
  }
  return next;
}

// What should be on the watch now, and which planned sessions are done.
async function loadDesired(
  today: string,
  connection?: IntervalsConnection | null,
  options: FetchOptions = {},
  now: Date = new Date(),
  refresh: 'no' | 'read' | 'write' = 'write',
): Promise<{ desired: WatchWorkout[]; logged: Set<string>; removeDone: boolean }> {
  const [programs, templates, sessions, logs, settings, state, places] = await Promise.all([
    ProgramsRepo.getAll(),
    SessionTemplatesRepo.getAll(),
    PlannedSessionsRepo.getAll(),
    SessionLogsRepo.getAll(),
    SettingsRepo.get(),
    getWatchWorkoutState(),
    // A walking way of doing the training gets a walking workout.
    getTrainingPlaces(),
  ]);
  const basis = refresh !== 'no' ? await refreshHrBasis(state, settings, connection, options, now, refresh === 'write') : state.hrBasis;
  const hr = watchHrPlanFromSettings(settings, basis);
  // Only after "Akkoord" and with "Korte test als workout" on. shortTestDone is also what the briefing reads.
  const shortTest = watchShortTest(settings, sessions, shortTestDone(today, logs));
  const build = { namePrefix: settings.watchNamePrefix, hr, places, placeWorkout: settings.watchPlaceWorkout, walkHr: walkHrFromSettings(settings), ...(shortTest ? { shortTest } : {}) };
  const desired = selectWatchWorkouts({ sessions, logs, templates, program: programs[0], paces: pacesFromLogs(logs, judgmentOptions(settings, templates)).paces, today, options: build });
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter((id): id is string => !!id));
  return { desired, logged, removeDone: settings.watchRemoveDone !== false };
}

// One at a time: everything that writes to the agenda and to the books goes through this row, so that no round writes
// back books another just changed and nothing is sent twice. A function inside the row never calls another function of
// the row, because it would wait for itself: it calls the ...Now variant.
let row: Promise<unknown> = Promise.resolve();
function inRow<T>(work: () => Promise<T>): Promise<T> {
  const run = row.then(work, work);
  row = run.catch(() => undefined);
  return run;
}

export type WorkoutSyncResult =
  | { status: 'off' }
  | { status: 'not-connected' }
  | { status: 'too-soon' }
  | { status: 'ok'; created: number; updated: number; removed: number }
  | { status: 'error'; message: string };

/**
 * Never throws: a failure becomes a message, and what did get through is remembered, so that the next run carries on
 * from there.
 */
export function syncWatchWorkouts(options: WorkoutOptions & { force?: boolean } = {}): Promise<WorkoutSyncResult> {
  return inRow(() => runSync(options)).then((result) => {
    // Not waited for: the round is done, and looking at the files must not hold up a button.
    if (result.status === 'ok') void checkSentBeats(options);
    return result;
  });
}

let checking: Promise<void> = Promise.resolve();

/**
 * Looks once at the file intervals.icu made of every coming workout with beats. A file that could not be fetched is
 * tried again at the next round. The reading stays outside the row and only the short write goes through it. Never
 * throws.
 */
export function checkSentBeats(options: WorkoutOptions = {}): Promise<void> {
  checking = checking.then(() => lookAtBeats(options)).catch(() => undefined);
  return checking;
}

async function lookAtBeats(options: WorkoutOptions): Promise<void> {
  const connection = options.connection ?? (await getConnection());
  if (!connection) return;
  const today = options.today ?? todayISO();
  const { items } = await getWatchWorkoutState();
  for (const [plannedId, t] of Object.entries(items)) {
    if (t.date < today || t.eventId === undefined || !t.beats || t.check) continue;
    let file: Uint8Array;
    try {
      file = await fetchWorkoutFile(connection, t.eventId, options);
    } catch (err) {
      // Without a connection, or when asked to wait, the others would fail too.
      if (err instanceof IntervalsError && err.kind !== 'network' && err.kind !== 'rate') continue;
      return;
    }
    let check: BeatCheck;
    try {
      check = checkBeats(t.beats, heartTargetsOf(file));
    } catch {
      check = { status: 'unknown' };
    }
    await inRow(async () => {
      const state = await getWatchWorkoutState();
      const now = state.items[plannedId];
      // Sent again, moved or taken out in the meantime: this answer is about another workout.
      if (now?.fingerprint === t.fingerprint && now.eventId === t.eventId && now.sentAt === t.sentAt) await putState({ ...state, items: { ...state.items, [plannedId]: { ...now, check } } });
    });
  }
}

async function runSync(options: WorkoutOptions & { force?: boolean }): Promise<WorkoutSyncResult> {
  const now = options.now ?? new Date();
  const today = options.today ?? todayISO();
  let state: WatchWorkoutState;
  let connection: IntervalsConnection | null;
  try {
    state = await getWatchWorkoutState();
    if (!state.enabled) return { status: 'off' };
    connection = options.connection ?? (await getConnection());
    if (!connection) return { status: 'not-connected' };
    if (!options.force && !isFetchDue(state.syncedAt, now, MIN_FETCH_INTERVAL_MINUTES)) return { status: 'too-soon' };
  } catch {
    return { status: 'error', message: 'De opgeslagen koppeling is niet te lezen.' };
  }

  let items = { ...state.items };
  const counts = { created: 0, updated: 0, removed: 0 };
  try {
    // A new attempt is on its way, so what the last one said no longer holds. A failure writes its own reason again.
    if (state.lastError) await putState({ ...state, lastError: undefined });
    const { desired, logged, removeDone } = await loadDesired(today, connection, options, now);
    // Reading the heart rate can have stored something new; keep it when the books are written.
    const basisBefore = state.hrBasis?.lthr;
    state = await getWatchWorkoutState();
    // Another threshold there makes other beats of the same percentages, so an earlier look no longer counts.
    if (state.hrBasis?.lthr !== basisBefore) items = withoutChecks(items);
    const plan = planWatchSync(desired, items, today, logged, { removeDone });
    const remember = (w: WatchWorkout, eventId: number | undefined, previous?: TrackedWorkout) => {
      items[w.plannedId] = { externalId: w.externalId, date: w.date, fingerprint: w.fingerprint, eventId: eventId ?? previous?.eventId, sentAt: now.toISOString(), type: w.type, beats: w.beats };
    };
    // A workout from before the check has no beats yet.
    for (const w of desired) {
      const sent = items[w.plannedId];
      if (sent && !sent.beats && w.beats && sent.fingerprint === w.fingerprint) items[w.plannedId] = { ...sent, beats: w.beats };
    }

    try {
      if (plan.create.length > 0) {
        const ids = await createWorkoutEvents(connection, plan.create, options);
        for (const w of plan.create) remember(w, ids.get(w.externalId));
        counts.created = plan.create.length;
      }
      for (const { workout, tracked } of plan.update) {
        remember(workout, await updateWorkoutEvent(connection, workout, tracked.eventId, options), tracked);
        counts.updated++;
      }
      if (plan.remove.length > 0) {
        await deleteWorkoutEvents(connection, plan.remove.map((r) => r.tracked), options);
        for (const r of plan.remove) delete items[r.plannedId];
        counts.removed = plan.remove.length;
      }
      for (const id of plan.forget) delete items[id];
    } catch (err) {
      await putState({ ...state, items, lastError: intervalsErrorMessage(err) });
      return { status: 'error', message: intervalsErrorMessage(err) };
    }
    // An empty run still counts as a run: the next one waits.
    await putState({ ...state, items, syncedAt: now.toISOString(), lastError: undefined });
    return { status: 'ok', ...counts };
  } catch {
    const message = 'Je planning is niet te lezen, dus er gaan geen trainingen weg.';
    try {
      // Read again: a threshold just read from intervals.icu must not vanish.
      await putState({ ...(await getWatchWorkoutState()), items, lastError: message });
    } catch {
      // Storage fails on top of it: the message still reaches the caller.
    }
    return { status: 'error', message };
  }
}

/**
 * After a change of the plan the agenda follows right away: the pause is skipped for this one run. Does nothing while
 * the switch is off. Never throws.
 */
export function syncWatchWorkoutsAfterPlanChange(options: WorkoutOptions = {}): Promise<WorkoutSyncResult> {
  return syncWatchWorkouts({ ...options, force: true });
}

/**
 * Replaces the event in the agenda when the new way of training changes what belongs on the watch: the same event,
 * never a second one. A choice that changes nothing for the watch asks nothing of the network. Never throws; a failure
 * leaves the old workout in place and the status says so.
 */
export function syncWatchAfterPlaceChange(plannedSessionId: string, options: WorkoutOptions = {}): Promise<WorkoutSyncResult> {
  return inRow(async (): Promise<WorkoutSyncResult> => {
    try {
      const state = await getWatchWorkoutState();
      if (!state.enabled) return { status: 'off' };
      const today = options.today ?? todayISO();
      const { desired } = await loadDesired(today, null, options, options.now ?? new Date(), 'no');
      const want = desired.find((w) => w.plannedId === plannedSessionId);
      const tracked = state.items[plannedSessionId];
      // Not on its way to the watch (too far ahead, done, strength), or already what the agenda holds.
      if (!want || (tracked && tracked.fingerprint === want.fingerprint && tracked.date === want.date)) return { status: 'ok', created: 0, updated: 0, removed: 0 };
    } catch {
      // Not readable: the round itself gives the message.
    }
    return runSync({ ...options, force: true });
  }).then((result) => {
    if (result.status === 'ok') void checkSentBeats(options);
    return result;
  });
}

/**
 * First the choice is kept, then the watch follows. One function, so that the screen and the tests walk the same order.
 * `onSaved` hears whether the choice was kept, before the watch is asked.
 */
export function chooseTrainingPlace(plannedSessionId: string, date: string, key: string, options: WorkoutOptions & { onSaved?: (saved: boolean) => void } = {}): Promise<WorkoutSyncResult> {
  const { onSaved, ...rest } = options;
  return saveTrainingPlace(plannedSessionId, date, key, rest.today).then((saved) => {
    onSaved?.(saved);
    return syncWatchAfterPlaceChange(plannedSessionId, rest);
  });
}

/**
 * In the same order as a tap. `cleared` says whether wiping the choice succeeded; if not, the choice is still there and
 * the screen shows an error line.
 */
export function clearTrainingPlaceChoice(plannedSessionId: string, options: WorkoutOptions = {}): Promise<{ cleared: boolean; sync: WorkoutSyncResult }> {
  return clearTrainingPlace(plannedSessionId).then(async (cleared) => ({ cleared, sync: await syncWatchAfterPlaceChange(plannedSessionId, options) }));
}

export type TestSendResult =
  | { status: 'ok'; name: string; date: string }
  | { status: 'nothing' }
  | { status: 'not-connected' }
  | { status: 'error'; message: string };

/**
 * "Eén training testen": sends the next training whatever the switch says, and remembers it like any other, so that the
 * switch later updates it instead of adding a second one.
 */
export function sendNextWatchWorkout(options: WorkoutOptions = {}): Promise<TestSendResult> {
  return inRow(() => sendNextWatchWorkoutNow(options));
}

async function sendNextWatchWorkoutNow(options: WorkoutOptions): Promise<TestSendResult> {
  const today = options.today ?? todayISO();
  let connection: IntervalsConnection | null;
  try {
    connection = options.connection ?? (await getConnection());
  } catch {
    return { status: 'error', message: 'De opgeslagen koppeling is niet te lezen.' };
  }
  if (!connection) return { status: 'not-connected' };
  try {
    // One workout goes, so the threshold stays as it is: the others carry percentages of it.
    const { desired } = await loadDesired(today, connection, options, options.now ?? new Date(), 'read');
    const next = desired[0];
    if (!next) return { status: 'nothing' };
    const state = await getWatchWorkoutState();
    const tracked = state.items[next.plannedId];
    const eventId = tracked
      ? await updateWorkoutEvent(connection, next, tracked.eventId, options)
      : (await createWorkoutEvents(connection, [next], options)).get(next.externalId);
    await putState({
      ...state,
      items: { ...state.items, [next.plannedId]: { externalId: next.externalId, date: next.date, fingerprint: next.fingerprint, eventId: eventId ?? tracked?.eventId, sentAt: (options.now ?? new Date()).toISOString(), type: next.type, beats: next.beats } },
    });
    return { status: 'ok', name: next.name, date: next.date };
  } catch (err) {
    return { status: 'error', message: intervalsErrorMessage(err) };
  }
}

/**
 * Takes out ASCEND's own events that are still to come, and only what is in the books. What is done or past goes in the
 * regular round when watchRemoveDone is on.
 */
export function removeWatchWorkouts(options: WorkoutOptions = {}): Promise<{ status: 'ok'; removed: number } | { status: 'not-connected' } | { status: 'error'; message: string }> {
  return inRow(() => removeWatchWorkoutsNow(options));
}

async function removeWatchWorkoutsNow(options: WorkoutOptions): Promise<{ status: 'ok'; removed: number } | { status: 'not-connected' } | { status: 'error'; message: string }> {
  const today = options.today ?? todayISO();
  try {
    const connection = options.connection ?? (await getConnection());
    if (!connection) return { status: 'not-connected' };
    const state = await getWatchWorkoutState();
    const entries = Object.entries(state.items);
    const upcoming = entries.filter(([, t]) => t.date >= today);
    try {
      await deleteWorkoutEvents(connection, upcoming.map(([, t]) => t), options);
    } catch (err) {
      return { status: 'error', message: intervalsErrorMessage(err) };
    }
    const items = Object.fromEntries(entries.filter(([, t]) => t.date < today));
    await putState({ ...state, items });
    return { status: 'ok', removed: upcoming.length };
  } catch {
    return { status: 'error', message: 'De opgeslagen koppeling is niet te lezen.' };
  }
}

/**
 * Turning it off also takes the coming trainings out of the agenda, best effort: when that fails the switch is off
 * anyway and the message says what is left. Turning it on does not send by itself; the caller runs a sync.
 */
export function setWatchWorkoutsEnabled(enabled: boolean, options: WorkoutOptions = {}): Promise<{ status: 'ok'; removed: number } | { status: 'error'; message: string }> {
  return inRow(() => setEnabledNow(enabled, options));
}

async function setEnabledNow(enabled: boolean, options: WorkoutOptions): Promise<{ status: 'ok'; removed: number } | { status: 'error'; message: string }> {
  try {
    if (enabled) {
      await putState({ ...(await getWatchWorkoutState()), enabled: true, lastError: undefined });
      return { status: 'ok', removed: 0 };
    }
    await putState({ ...(await getWatchWorkoutState()), enabled: false });
    const removal = await removeWatchWorkoutsNow(options);
    if (removal.status === 'not-connected') return { status: 'ok', removed: 0 };
    if (removal.status === 'ok') {
      const restored = await restoreThreshold(options.connection ?? (await getConnection()), options);
      return restored === 'failed' ? { status: 'error', message: watchText.threshold.notRestored } : { status: 'ok', removed: removal.removed };
    }
    const left = (await getWatchWorkoutState()).threshold?.before ? ` ${watchText.threshold.leftToo}` : '';
    return { status: 'error', message: `${removal.message} De schakelaar staat uit, maar de al verstuurde trainingen staan nog in intervals.icu.${left}` };
  } catch {
    return { status: 'error', message: 'De instelling is niet opgeslagen.' };
  }
}

/**
 * After unlinking the key is gone, so nothing can be sent or removed. The list of what was sent stays, so that linking
 * again doubles nothing. The threshold is put back while the key is still there and the workouts follow, and the yes for it
 * goes, because the next link can be another account. The answer says when that did not work; the pause holds anyway.
 */
export function pauseWatchWorkouts(options: WorkoutOptions = {}): Promise<KeepThresholdResult> {
  return inRow(async () => {
    const result = await setThresholdKeptNow(false, options);
    await putState({ ...(await getWatchWorkoutState()), enabled: false });
    return result;
  });
}

/**
 * The coming trainings leave the agenda first, while the connection and the books still exist, because the reset wipes
 * both. Best effort: when it fails the reset goes ahead anyway.
 */
export async function resetAllDataAndAgenda(options: WorkoutOptions = {}): Promise<void> {
  try {
    // Off also puts the threshold back once the workouts are gone; what stood there before is only known here.
    await setWatchWorkoutsEnabled(false, options);
  } catch {
    // Never in the way of deleting.
  }
  await resetToDemoData();
}

// How far ahead the clean-up looks in the agenda for events that ASCEND once sent.
const CLEANUP_DAYS = 120;

export type CleanUpResult =
  | { status: 'ok'; removed: number; strays: number }
  | { status: 'not-connected' }
  | { status: 'error'; message: string };

/**
 * Takes out what is in the books, plus every coming event whose external_id starts with "ascend:" (from the test button
 * or an earlier install). Nothing else is asked for by id, so an event of the user stays. The agenda is read first:
 * when that fails, nothing is deleted.
 */
export function cleanUpWatchWorkouts(options: WorkoutOptions = {}): Promise<CleanUpResult> {
  return inRow(() => cleanUpWatchWorkoutsNow(options));
}

async function cleanUpWatchWorkoutsNow(options: WorkoutOptions): Promise<CleanUpResult> {
  const today = options.today ?? todayISO();
  let connection: IntervalsConnection | null;
  let state: WatchWorkoutState;
  try {
    connection = options.connection ?? (await getConnection());
    if (!connection) return { status: 'not-connected' };
    state = await getWatchWorkoutState();
  } catch {
    return { status: 'error', message: 'De opgeslagen koppeling is niet te lezen.' };
  }
  try {
    const found = await fetchAscendEvents(connection, { from: today, to: addDays(today, CLEANUP_DAYS) }, options);
    const entries = Object.entries(state.items);
    const upcoming = entries.filter(([, t]) => t.date >= today).map(([, t]) => t);
    const known = new Set(upcoming.map((t) => t.externalId));
    const strays: TrackedWorkout[] = found
      .filter((e) => !known.has(e.externalId))
      .map((e) => ({ externalId: e.externalId, date: e.date, fingerprint: '', eventId: e.id }));
    // Events the agenda knows by id: delete by that id, also for tracked ones whose id was lost.
    const byExternal = new Map(found.map((e) => [e.externalId, e.id]));
    const all = [...upcoming.map((t) => ({ ...t, eventId: t.eventId ?? byExternal.get(t.externalId) })), ...strays];
    await deleteWorkoutEvents(connection, all, options);
    await putState({ ...state, items: Object.fromEntries(entries.filter(([, t]) => t.date < today)) });
    return { status: 'ok', removed: all.length, strays: strays.length };
  } catch (err) {
    return { status: 'error', message: intervalsErrorMessage(err) };
  }
}

export type ResendResult =
  | { status: 'ok'; removed: number; sent: number }
  | { status: 'off' }
  | { status: 'not-connected' }
  | { status: 'error'; message: string };

/** Cleans up first, so that nothing is doubled, then sends the coming days again without the pause. */
export async function resendWatchWorkouts(options: WorkoutOptions = {}): Promise<ResendResult> {
  try {
    if (!(await getWatchWorkoutState()).enabled) return { status: 'off' };
  } catch {
    return { status: 'error', message: 'De opgeslagen koppeling is niet te lezen.' };
  }
  const cleaned = await cleanUpWatchWorkouts(options);
  if (cleaned.status !== 'ok') return cleaned;
  const sent = await syncWatchWorkouts({ ...options, force: true });
  if (sent.status === 'ok') return { status: 'ok', removed: cleaned.removed, sent: sent.created + sent.updated };
  if (sent.status === 'error') return { status: 'error', message: sent.message };
  if (sent.status === 'off') return { status: 'off' };
  if (sent.status === 'not-connected') return { status: 'not-connected' };
  return { status: 'error', message: 'Versturen is niet gelukt.' };
}
