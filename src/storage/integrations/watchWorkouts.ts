// The books of "Trainingen naar je horloge sturen": the switch (off by default) and which events ASCEND put in the
// intervals.icu agenda, by planned session, with their fingerprint and event id. So a move becomes an update, a skipped
// training a delete, and nothing is sent twice. Not part of any export: it describes the link of this phone with one
// account. engine/integrations/watchWorkout.ts decides what goes to the watch.

import { MetaRepo, PlannedSessionsRepo, ProgramsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo, resetToDemoData } from '../core/database';
import { getConnection, isFetchDue, MIN_FETCH_INTERVAL_MINUTES } from './externalActivities';
import { createWorkoutEvents, deleteWorkoutEvents, fetchAscendEvents, updateWorkoutEvent } from '../../integrations/intervals/workoutEvents';
import { fetchRunHeartRateBasis } from '../../integrations/intervals/wellness';
import { intervalsErrorMessage, type IntervalsConnection } from '../../integrations/intervals/connection';
import type { FetchOptions } from '../../integrations/intervals/request';
import { planWatchSync, selectWatchWorkouts, type TrackedWorkout, type WatchWorkout } from '../../engine/integrations/watchWorkout';
import { walkHrFromSettings } from '../../engine/body/walkHeartRate';
import { hasAscendHeartRate, resolveWatchHrMode, watchHrPlanFromSettings, type IntervalsHrBasis } from '../../engine/integrations/watchHeartRate';
import { judgmentOptions, pacesFromLogs } from '../../engine/running/testJudgment';
import { shortTestDone, watchShortTest } from '../../engine/running/shortTest';
import { addDays, todayISO } from '../../utils/dates';
import { clearTrainingPlace, getTrainingPlaces, saveTrainingPlace } from '../route/trainingPlace';

const STATE_KEY = 'watchWorkoutsSync';

export interface WatchWorkoutState {
  enabled: boolean;
  /** plannedSessionId to what ASCEND put in the agenda for it. */
  items: Record<string, TrackedWorkout>;
  /** The last successful run; the pause counts from here. */
  syncedAt?: string;
  /** What the last attempt said when it failed; the next success clears it. */
  lastError?: string;
  /** The threshold and maximum heart rate for running that intervals.icu holds, as last read. On this device only. */
  hrBasis?: IntervalsHrBasis;
}

function cleanBasis(raw: unknown): IntervalsHrBasis | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : undefined);
  return { lthr: num(r.lthr), maxHr: num(r.maxHr), readAt: typeof r.readAt === 'string' ? r.readAt : undefined, failed: r.failed === true ? true : undefined };
}

export async function getWatchWorkoutState(): Promise<WatchWorkoutState> {
  const stored = await MetaRepo.get<Partial<WatchWorkoutState>>(STATE_KEY);
  return {
    enabled: stored?.enabled === true,
    items: stored?.items && typeof stored.items === 'object' ? stored.items : {},
    syncedAt: stored?.syncedAt,
    lastError: stored?.lastError,
    hrBasis: cleanBasis(stored?.hrBasis),
  };
}

/**
 * Fired after every write, also from the background run at boot, so that a screen that shows the status reads it again.
 */
export const WATCH_STATE_EVENT = 'ascend-watch-workouts-changed';

async function putState(state: WatchWorkoutState): Promise<void> {
  await MetaRepo.set(STATE_KEY, state);
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') window.dispatchEvent(new Event(WATCH_STATE_EVENT));
}

export interface WorkoutOptions extends FetchOptions {
  connection?: IntervalsConnection;
  now?: Date;
  today?: string;
}

// Reads only when needed: the choice is ASCEND's zones, and ASCEND has a threshold or maximum of its own. A failed read
// keeps what was known and marks it failed, which the row in Instellingen shows. Writes only on change.
async function refreshHrBasis(
  state: WatchWorkoutState,
  settings: { watchHeartRate?: 'ascend' | 'intervals'; heartRate?: { maxHr?: number; lthr?: number } },
  connection: IntervalsConnection | null | undefined,
  options: FetchOptions,
  now: Date,
): Promise<IntervalsHrBasis | undefined> {
  if (resolveWatchHrMode({ mode: settings.watchHeartRate }) !== 'ascend' || !hasAscendHeartRate(settings.heartRate) || !connection) return state.hrBasis;
  let next: IntervalsHrBasis;
  try {
    const read = await fetchRunHeartRateBasis(connection, options);
    next = { lthr: read.lthr, maxHr: read.maxHr, readAt: now.toISOString() };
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
  refresh = true,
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
  const basis = refresh ? await refreshHrBasis(state, settings, connection, options, now) : state.hrBasis;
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
  return inRow(() => runSync(options));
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

  const items = { ...state.items };
  const counts = { created: 0, updated: 0, removed: 0 };
  try {
    // A new attempt is on its way, so what the last one said no longer holds. A failure writes its own reason again.
    if (state.lastError) await putState({ ...state, lastError: undefined });
    const { desired, logged, removeDone } = await loadDesired(today, connection, options, now);
    // Reading the heart rate can have stored something new; keep it when the books are written.
    state = await getWatchWorkoutState();
    const plan = planWatchSync(desired, items, today, logged, { removeDone });
    const remember = (w: WatchWorkout, eventId: number | undefined, previous?: TrackedWorkout) => {
      items[w.plannedId] = { externalId: w.externalId, date: w.date, fingerprint: w.fingerprint, eventId: eventId ?? previous?.eventId, sentAt: now.toISOString(), type: w.type };
    };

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
      const { desired } = await loadDesired(today, null, options, options.now ?? new Date(), false);
      const want = desired.find((w) => w.plannedId === plannedSessionId);
      const tracked = state.items[plannedSessionId];
      // Not on its way to the watch (too far ahead, done, strength), or already what the agenda holds.
      if (!want || (tracked && tracked.fingerprint === want.fingerprint && tracked.date === want.date)) return { status: 'ok', created: 0, updated: 0, removed: 0 };
    } catch {
      // Not readable: the round itself gives the message.
    }
    return runSync({ ...options, force: true });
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
    const { desired } = await loadDesired(today, connection, options, options.now ?? new Date());
    const next = desired[0];
    if (!next) return { status: 'nothing' };
    const state = await getWatchWorkoutState();
    const tracked = state.items[next.plannedId];
    const eventId = tracked
      ? await updateWorkoutEvent(connection, next, tracked.eventId, options)
      : (await createWorkoutEvents(connection, [next], options)).get(next.externalId);
    await putState({
      ...state,
      items: { ...state.items, [next.plannedId]: { externalId: next.externalId, date: next.date, fingerprint: next.fingerprint, eventId: eventId ?? tracked?.eventId, sentAt: (options.now ?? new Date()).toISOString(), type: next.type } },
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
    if (removal.status === 'ok') return { status: 'ok', removed: removal.removed };
    if (removal.status === 'not-connected') return { status: 'ok', removed: 0 };
    return { status: 'error', message: `${removal.message} De schakelaar staat uit, maar de al verstuurde trainingen staan nog in intervals.icu.` };
  } catch {
    return { status: 'error', message: 'De instelling is niet opgeslagen.' };
  }
}

/**
 * After unlinking the key is gone, so nothing can be sent or removed. The list of what was sent stays, so that linking
 * again doubles nothing.
 */
export function pauseWatchWorkouts(): Promise<void> {
  return inRow(async () => {
    await putState({ ...(await getWatchWorkoutState()), enabled: false });
  });
}

/**
 * The coming trainings leave the agenda first, while the connection and the books still exist, because the reset wipes
 * both. Best effort: when it fails the reset goes ahead anyway.
 */
export async function resetAllDataAndAgenda(options: WorkoutOptions = {}): Promise<void> {
  try {
    await removeWatchWorkouts(options);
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
