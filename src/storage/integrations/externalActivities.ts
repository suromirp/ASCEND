// The local state of the watch connection (intervals.icu): the key, the activities of the last fetch, the older ones to
// match typed-in trainings with, and what the user switched or declined. None of it is part of the export: the key is a
// secret and the rest is a cache plus remembered choices. buildBackupEnvelope names what it exports one by one and
// never reads these keys.

import { MetaRepo, SessionLogsRepo } from '../core/database';
import { migrateWatchLeads } from '../core/migrations';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import { upsertAutoLogged, withAutoShown, withAutoStatus, type AutoLogged, type AutoLoggedStatus } from '../../engine/core/autoTick';
import { clearWellness, pruneWellness, syncWellness } from './wellness';
import { filterActivityDetails, nothingWanted, normalizeWatchUse, wellnessWanted, type WatchUse } from '../../engine/integrations/watchUse';
import { historyStart } from '../../engine/integrations/watchAlign';
import { applySourceCorrections } from './sourceCorrection';
import { addDays, todayISO } from '../../utils/dates';
import { createIntervalsIcuAdapter } from '../../integrations/intervals/adapter';
import { intervalsErrorMessage, normalizeConnection, type IntervalsConnection } from '../../integrations/intervals/connection';
import type { FetchOptions } from '../../integrations/intervals/request';

const CONNECTION_KEY = 'intervalsIcuConnection';
const STATE_KEY = 'watchActivities';

// How far back one fetch looks, and how often it asks at most.
const FETCH_DAYS = 7;
export const MIN_FETCH_INTERVAL_MINUTES = 15;

export interface WatchActivityState {
  /** The last successful fetch; the pause counts from here. */
  fetchedAt?: string;
  /** What the last attempt said when it failed; the next success clears it. */
  lastError?: string;
  activities: ExternalActivity[];
  /** The externalIds of "Niet opslaan": never asked again. */
  dismissed: string[];
  /** "Vanzelf afvinken". */
  autoTick: boolean;
  /** Trainings that ASCEND ticked off by itself, and whether "Hoe ging het?" is still open. */
  autoLogged: AutoLogged[];
  /** Which kinds of watch data ASCEND uses. */
  use: WatchUse;
  /**
   * "Je horloge is leidend": older activities, only to match typed-in trainings with and never offered as new ones.
   * `historyFrom` is the first day the fetch looked at.
   */
  history: ExternalActivity[];
  historyFetchedAt?: string;
  historyFrom?: string;
  /**
   * A typed-in training of the last 7 days takes over the numbers of the watch by itself, once the first proposal has
   * been answered.
   */
  watchLeads: boolean;
  /** The first proposal was answered, or there was nothing to propose. Until then nothing happens by itself. */
  alignResolved: boolean;
  /** The externalIds that were refused or taken back: not proposed again and not done by itself. */
  alignDeclined: string[];
  /** "Correcties uit intervals.icu overnemen": a log tied to an activity follows a correction made there. */
  takeCorrections: boolean;
  /** The note of "Oudere lopen ophalen" for its sheet; the runs themselves are SessionLogs. Can be absent. */
  oldRuns?: OldRunsNote;
}

export interface OldRunsNote {
  at: string;
  from: string;
  added: number;
  /**
   * The logs added this time, with a print of what the user can change on them (engine/integrations/oldRunsImport.ts
   * #oldRunEditPrint). "Ongedaan maken" removes only these, and only while they are loose and unedited.
   */
  logs: { id: string; print: string }[];
}

const readOldRunsNote = (raw: unknown): OldRunsNote | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.at !== 'string' || typeof r.from !== 'string' || typeof r.added !== 'number' || !Number.isFinite(r.added)) return undefined;
  const logs = Array.isArray(r.logs)
    ? r.logs.filter((l): l is { id: string; print: string } => !!l && typeof l === 'object' && typeof (l as { id?: unknown }).id === 'string' && typeof (l as { print?: unknown }).print === 'string')
    : [];
  return { at: r.at, from: r.from, added: r.added, logs };
};

export async function getConnection(): Promise<IntervalsConnection | null> {
  return (await MetaRepo.get<IntervalsConnection | null>(CONNECTION_KEY)) ?? null;
}

export async function saveConnection(raw: { athleteId: string; apiKey: string }): Promise<IntervalsConnection> {
  const connection = normalizeConnection(raw);
  await MetaRepo.set(CONNECTION_KEY, connection);
  return connection;
}

/**
 * The key goes, and so does everything fetched with it. What was declined, the switch and the notes of what was ticked
 * off stay, in case the same watch is linked again.
 */
export async function clearConnection(): Promise<void> {
  const state = await getWatchState();
  await MetaRepo.set(CONNECTION_KEY, null);
  await MetaRepo.set(STATE_KEY, {
    ...state,
    activities: [],
    history: [],
    historyFetchedAt: undefined,
    historyFrom: undefined,
    alignResolved: false,
    fetchedAt: undefined,
    lastError: undefined,
  } satisfies WatchActivityState);
  await clearWellness();
  notifyWatchChange();
}

/** Enough to recognise the key, not enough to use it. */
export function maskKey(apiKey: string): string {
  return apiKey.length <= 4 ? '••••' : `••••${apiKey.slice(-4)}`;
}

export async function getWatchState(): Promise<WatchActivityState> {
  const stored = await MetaRepo.get<Partial<WatchActivityState>>(STATE_KEY);
  return {
    fetchedAt: stored?.fetchedAt,
    lastError: stored?.lastError,
    activities: Array.isArray(stored?.activities) ? stored.activities : [],
    dismissed: Array.isArray(stored?.dismissed) ? stored.dismissed : [],
    autoTick: stored?.autoTick !== false,
    autoLogged: Array.isArray(stored?.autoLogged) ? stored.autoLogged : [],
    use: normalizeWatchUse(stored?.use),
    history: Array.isArray(stored?.history) ? stored.history : [],
    historyFetchedAt: stored?.historyFetchedAt,
    historyFrom: stored?.historyFrom,
    watchLeads: migrateWatchLeads(stored),
    alignResolved: stored?.alignResolved === true,
    alignDeclined: Array.isArray(stored?.alignDeclined) ? stored.alignDeclined : [],
    takeCorrections: stored?.takeCorrections !== false,
    oldRuns: readOldRunsNote(stored?.oldRuns),
  };
}

async function putWatchState(state: WatchActivityState): Promise<void> {
  await MetaRepo.set(STATE_KEY, state);
  notifyWatchChange();
}

export async function dismissActivity(externalId: string): Promise<void> {
  const state = await getWatchState();
  if (state.dismissed.includes(externalId)) return;
  await putWatchState({ ...state, dismissed: [...state.dismissed, externalId] });
}

export async function recordOldRuns(note: OldRunsNote): Promise<void> {
  const state = await getWatchState();
  await putWatchState({ ...state, oldRuns: note });
}

export async function setAutoTick(on: boolean): Promise<void> {
  const state = await getWatchState();
  await putWatchState({ ...state, autoTick: on });
}

export async function setWatchLeads(on: boolean): Promise<void> {
  const state = await getWatchState();
  await putWatchState({ ...state, watchLeads: on });
}

export async function setTakeCorrections(on: boolean): Promise<void> {
  const state = await getWatchState();
  await putWatchState({ ...state, takeCorrections: on });
}

/** "Liever niet" on the proposal, or a training that was put back. Either one answers the first
 * proposal of the watch; a file that was put back (`answered` false) does not, or the numbers of the watch would be taken
 * over without Akkoord. */
export async function declineAlignment(externalIds: string[], answered = true): Promise<void> {
  const state = await getWatchState();
  const declined = [...new Set([...state.alignDeclined, ...externalIds])];
  await putWatchState({ ...state, alignDeclined: declined, alignResolved: state.alignResolved || answered });
}

/** "Akkoord" on the first proposal, or nothing was left to propose. */
export async function resolveAlignment(): Promise<void> {
  const state = await getWatchState();
  if (state.alignResolved) return;
  await putWatchState({ ...state, alignResolved: true });
}

/** Shows what was refused or put back again as a proposal. */
export async function forgetDeclinedAlignments(): Promise<void> {
  const state = await getWatchState();
  await putWatchState({ ...state, alignDeclined: [] });
}

/**
 * What goes off leaves the phone at once, so that nothing keeps using it. What comes on is fetched by the next sync,
 * and the caller asks for one right away.
 */
export async function setWatchUse(patch: Partial<WatchUse>): Promise<WatchUse> {
  const state = await getWatchState();
  const use = normalizeWatchUse({ ...state.use, ...patch });
  await putWatchState({
    ...state,
    use,
    activities: use.activities ? filterActivityDetails(state.activities, use) : [],
    history: use.activities ? filterActivityDetails(state.history, use) : [],
    historyFetchedAt: use.activities ? state.historyFetchedAt : undefined,
    fetchedAt: use.activities && !state.use.activities ? undefined : state.fetchedAt,
  });
  await pruneWellness(use);
  notifyWatchChange();
  return use;
}

// One write of the notes at a time: the screen marks a training as shown while the next one is still being ticked off.
let noteQueue: Promise<unknown> = Promise.resolve();
function writeNotes(change: (list: AutoLogged[]) => AutoLogged[]): Promise<void> {
  const next = noteQueue.then(async () => {
    const state = await getWatchState();
    await putWatchState({ ...state, autoLogged: change(state.autoLogged) });
  });
  noteQueue = next.catch(() => undefined);
  return next;
}

/**
 * Without a log for this activity there is no note and so no question: a failed tick-off stays an ordinary proposal.
 */
export async function recordAutoTicked(externalId: string, now: Date = new Date()): Promise<boolean> {
  const log = (await SessionLogsRepo.getAll()).find((l) => l.externalId === externalId);
  if (!log) return false;
  await writeNotes((list) => upsertAutoLogged(list, { externalId, logId: log.id, at: now.toISOString(), status: 'asking' }));
  return true;
}

export async function setAutoLoggedStatus(externalId: string, status: AutoLoggedStatus): Promise<void> {
  await writeNotes((list) => withAutoStatus(list, externalId, status));
}

/** The screen after this training was on show. */
export async function markAutoShown(externalId: string): Promise<void> {
  // The sync and the switches write the whole watch state outside this queue, so a note can very rarely be lost in
  // between; the screen then comes once more.
  await writeNotes((list) => withAutoShown(list, externalId));
}

// The fetch runs in the background at boot, and the card on Vandaag has to notice when it finishes.
const listeners = new Set<() => void>();
export function onWatchChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function notifyWatchChange(): void {
  listeners.forEach((l) => l());
}

export function isFetchDue(fetchedAt: string | undefined, now: Date, minMinutes = MIN_FETCH_INTERVAL_MINUTES): boolean {
  if (!fetchedAt) return true;
  const last = Date.parse(fetchedAt);
  if (!Number.isFinite(last)) return true;
  return now.getTime() - last >= minMinutes * 60_000;
}

export type SyncResult =
  | { status: 'not-connected' }
  | { status: 'too-soon' }
  // Every kind of watch data is off: nothing to fetch.
  | { status: 'off' }
  | { status: 'ok'; count: number; wellness?: { days: number; today: boolean } }
  | { status: 'error'; message: string };

export interface SyncOptions extends FetchOptions {
  // Skips the pause, for "Verbinding testen".
  force?: boolean;
  // These values instead of the stored connection, for a test before saving.
  connection?: IntervalsConnection;
  now?: Date;
}

export type HistoryResult =
  | { status: 'not-connected' | 'off' | 'nothing' | 'done' }
  | { status: 'ok'; count: number; from: string }
  | { status: 'error'; message: string };

/**
 * Fetches the past once, to match typed-in trainings with: from the oldest one typed in by hand, at most 120 days back.
 * `force` does it again. The result is kept apart from the recent activities, so that an old unlogged activity never
 * turns into a proposal. Never throws.
 */
export async function syncWatchHistory(options: SyncOptions = {}): Promise<HistoryResult> {
  const now = options.now ?? new Date();
  try {
    const connection = options.connection ?? (await getConnection());
    if (!connection) return { status: 'not-connected' };
    const state = await getWatchState();
    if (!state.use.activities) return { status: 'off' };
    if (state.historyFetchedAt && !options.force) return { status: 'done' };
    const today = todayISO();
    const from = historyStart(await SessionLogsRepo.getAll(), today);
    if (!from) return { status: 'nothing' };
    const adapter = createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });
    const history = filterActivityDetails(await adapter.fetchExternalActivities!({ from, to: addDays(today, 1) }), state.use);
    await putWatchState({ ...(await getWatchState()), history, historyFetchedAt: now.toISOString(), historyFrom: from });
    return { status: 'ok', count: history.length, from };
  } catch (err) {
    return { status: 'error', message: intervalsErrorMessage(err) };
  }
}

// Never throws: a failure becomes a message and the app goes on. One round at a time: a second call gets the running
// round instead of a parallel one.
let inflight: Promise<SyncResult> | undefined;
// When a round last started, also when it failed. A failed round does not move `fetchedAt`, and the morning refetch
// must still wait after it.
let lastAttemptAt: string | undefined;
export const lastWatchAttemptAt = (): string | undefined => lastAttemptAt;

export function syncWatchActivities(options: SyncOptions = {}): Promise<SyncResult> {
  if (inflight) return inflight;
  lastAttemptAt = (options.now ?? new Date()).toISOString();
  inflight = runWatchSync(options).finally(() => {
    inflight = undefined;
  });
  return inflight;
}

async function runWatchSync(options: SyncOptions = {}): Promise<SyncResult> {
  const now = options.now ?? new Date();
  let connection: IntervalsConnection | null;
  let use: WatchUse;
  try {
    connection = options.connection ?? (await getConnection());
    if (!connection) return { status: 'not-connected' };
    const state = await getWatchState();
    use = state.use;
    // Everything is off, so nothing is fetched in the background. Only "Verbinding testen" still asks one small
    // question, to check the key.
    if (nothingWanted(use) && !options.force) return { status: 'off' };
    if (!options.force && !isFetchDue(state.fetchedAt, now)) return { status: 'too-soon' };
  } catch {
    return { status: 'error', message: 'De opgeslagen koppeling is niet te lezen.' };
  }

  try {
    const today = todayISO();
    const adapter = createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });
    let activities: ExternalActivity[] = [];
    if (use.activities) {
      activities = filterActivityDetails(await adapter.fetchExternalActivities!({ from: addDays(today, -FETCH_DAYS), to: addDays(today, 1) }), use);
    } else if (options.force) {
      // Trainings are off: this only checks that the key works, and the answer is thrown away.
      await adapter.fetchExternalActivities!({ from: today, to: addDays(today, 1) });
    }
    const state = await getWatchState();
    await putWatchState({ ...state, activities, fetchedAt: now.toISOString(), lastError: undefined });
    // Works from the activities just fetched, without an extra request, and never decides whether this fetch succeeded.
    if (use.activities && activities.length > 0) {
      try {
        await applySourceCorrections(activities, state.takeCorrections, now);
      } catch {
        // The logs stay as they were; the next fetch looks again.
      }
    }
    // Sleep, resting heart rate and HRV never decide whether this fetch succeeded.
    const wellness = wellnessWanted(use) ? await syncWellness(connection, { fetchImpl: options.fetchImpl, today, use }) : undefined;
    // A failure here is not a failure of this fetch: the next one tries again.
    if (use.activities) await syncWatchHistory({ connection, fetchImpl: options.fetchImpl, now });
    if (wellness?.status === 'ok') notifyWatchChange();
    return { status: 'ok', count: activities.length, wellness: wellness?.status === 'ok' ? { days: wellness.days, today: wellness.today } : undefined };
  } catch (err) {
    const message = intervalsErrorMessage(err);
    try {
      const state = await getWatchState();
      await putWatchState({ ...state, lastError: message });
    } catch {
      // Storage fails on top of the fetch: the message still reaches the caller.
    }
    return { status: 'error', message };
  }
}
