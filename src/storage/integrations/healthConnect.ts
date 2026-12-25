// Health Connect on this device. A round never makes or changes a log and never changes the planning: a training
// becomes a log only through "Opslaan" or "Vanzelf afvinken". A round fetches everything first and then writes it in
// one transaction, or writes nothing. Mornings get the id "health-connect:<date>", so that switching off finds exactly
// those; weighings go into AppSettings.weightEntries. Only the mornings and the weight go into a backup.

import { getDB, MetaRepo, RecoveryMetricsRepo, SettingsRepo } from '../core/database';
import { migrateHealthConnectState } from '../core/migrations';
import { planRetire, resolveMorningBackup } from '../../engine/integrations/morningBackup';
import { KEEP_DAYS } from '../../engine/integrations/wellnessRange';
import { filterRecovery } from '../../engine/integrations/watchUse';
import { getWatchState } from './externalActivities';
import { tidyDoubleMorningsQuietly } from './wellness';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { BodyMetric, RecoveryMetric, WeightEntry } from '../../models/metrics';
import type { AppSettings } from '../settings/databaseSettings';
import { HEALTH_ACTIVITY_DAYS, HEALTH_MORNING_DAYS } from '../../engine/integrations/healthConnectRound';
import { mergeHealthWeights, weightEntryFromBody } from '../../engine/integrations/healthConnectWeight';
import {
  HEALTH_CONNECT_ADAPTER_ID,
  HealthConnectError,
  createHealthConnectAdapter,
  healthConnectErrorOf,
  healthConnectPort,
  type HealthConnectPort,
} from '../../integrations/healthConnect';
import type { HealthConnectErrorKind, HealthEnableResult, HealthKind, HealthRoundFound, HealthSyncResult } from '../../models/healthConnect';
import { addDays, toISODate } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';

export type { HealthEnableResult, HealthSyncResult } from '../../models/healthConnect';

export const HEALTH_CONNECT_KEY = 'healthConnect';
// The meta key of the settings (storage/settings/databaseSettings.ts#SettingsRepo).
const SETTINGS_KEY = 'settings';
const PREFIX = `${HEALTH_CONNECT_ADAPTER_ID}:`;

// How far back a round looks. Without an extra permission Health Connect gives at most thirty days.
const HC_ACTIVITY_DAYS = HEALTH_ACTIVITY_DAYS;
const HC_MORNING_DAYS = HEALTH_MORNING_DAYS;
/**
 * When the app opens, at most once per 15 minutes, as with intervals.icu: a workout ticks off soon after it, also when the
 * app was open just before. After an error it rests for half an hour.
 */
export const HC_FETCH_MINUTES = 15;
export const HC_RETRY_MINUTES = 30;
// A whole round ends within this; after it the outcome is an error and nothing is written.
const HC_ROUND_MS = 30_000;
const HC_GRANT_CHECK_MS = 5_000;

export interface HealthConnectState {
  enabled: boolean;
  /** What Android allowed the last time. */
  granted: HealthKind[];
  /** The last round that succeeded, and the last attempt, also when it failed. */
  fetchedAt?: string;
  attemptAt?: string;
  lastError?: { kind: HealthConnectErrorKind; message: string };
  /** The trainings of the last round, not a log yet. */
  activities: ExternalActivity[];
  /** What the last successful round gave per kind; an older state does not have it. */
  lastRound?: HealthRoundFound;
}

export async function getHealthConnectState(): Promise<HealthConnectState> {
  return migrateHealthConnectState(await MetaRepo.get(HEALTH_CONNECT_KEY));
}

async function putState(state: HealthConnectState): Promise<void> {
  await MetaRepo.set(HEALTH_CONNECT_KEY, state);
  notifyHealthConnectChange();
}

// The card on Vandaag and the settings read again.
const listeners = new Set<() => void>();
export function onHealthConnectChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function notifyHealthConnectChange(): void {
  listeners.forEach((l) => l());
}

// A round changed the weight: the app reads the settings again (state/AppDataProvider.tsx), so that the user's own
// entry never writes an old list back.
const weightListeners = new Set<() => void>();
export function onHealthWeightChange(listener: () => void): () => void {
  weightListeners.add(listener);
  return () => {
    weightListeners.delete(listener);
  };
}
function notifyHealthWeightChange(): void {
  weightListeners.forEach((l) => l());
}

export interface HealthSyncOptions {
  force?: boolean;
  now?: Date;
  port?: HealthConnectPort;
  // For tests: a shorter limit.
  roundMs?: number;
}

function isHealthFetchDue(state: Pick<HealthConnectState, 'fetchedAt' | 'attemptAt' | 'lastError'>, now: Date): boolean {
  const since = (iso: string | undefined) => (iso && Number.isFinite(Date.parse(iso)) ? now.getTime() - Date.parse(iso) : Infinity);
  if (state.lastError && since(state.attemptAt) < HC_RETRY_MINUTES * 60_000) return false;
  return since(state.fetchedAt) >= HC_FETCH_MINUTES * 60_000;
}

// Weight can become allowed after a successful round, when the user allows it in Health Connect itself. An ordinary
// round then does not wait its turn. This only asks Android for the permissions, which is cheap and has a time
// limit.
async function weightMayBeWaiting(state: HealthConnectState, port: HealthConnectPort): Promise<boolean> {
  if (state.lastRound?.weight !== 'denied') return false;
  if (state.lastError || (await SettingsRepo.get()).weightFromHealthConnect === false) return false;
  try {
    return (await withTimeout(port.granted(), HC_GRANT_CHECK_MS)).includes('weight');
  } catch {
    return false;
  }
}

/**
 * Everything in one transaction: the new mornings, what is older than the limit (with "Ochtendgetallen in back-up" on,
 * its backup fields stay) and the state. `next` gets the state as read inside the transaction. When it returns
 * undefined, for example because Health Connect was switched off meanwhile, nothing is written and the outcome is
 * false. `weights` gets the weighings as read in the same transaction and returns the new list, or undefined for no
 * change, so that a round never writes over a weight entered meanwhile.
 */
export async function commitHealthRound(
  next: (current: HealthConnectState) => HealthConnectState | undefined,
  put: readonly RecoveryMetric[] = [],
  remove: readonly string[] = [],
  weights?: (current: WeightEntry[] | undefined) => WeightEntry[] | undefined,
): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction(['meta', 'recoveryMetrics'], 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  try {
    const state = next(migrateHealthConnectState(await tx.objectStore('meta').get(HEALTH_CONNECT_KEY)));
    if (!state) {
      tx.abort();
      return false;
    }
    const metrics = tx.objectStore('recoveryMetrics');
    const requests: Promise<unknown>[] = [];
    // Every request gets its own catch at once: when a later one fails, the earlier ones abort too, and that error
    // belongs to this transaction.
    const add = (request: Promise<unknown>) => {
      request.catch(() => undefined);
      requests.push(request);
    };
    for (const id of remove) add(metrics.delete(id));
    for (const m of put) add(metrics.put(m));
    add(tx.objectStore('meta').put(state, HEALTH_CONNECT_KEY));
    if (weights) {
      const stored = ((await tx.objectStore('meta').get(SETTINGS_KEY)) ?? {}) as Partial<AppSettings>;
      const list = weights(stored.weightEntries);
      if (list) add(tx.objectStore('meta').put({ ...stored, weightEntries: list }, SETTINGS_KEY));
    }
    await Promise.all(requests);
  } catch (err) {
    try {
      tx.abort();
    } catch {
      // Aborted already.
    }
    throw err;
  }
  await done;
  return true;
}

let inflight: Promise<HealthSyncResult> | undefined;

/**
 * Never throws: an error becomes an outcome with a sentence, and what was there stays. One round at a time: an ordinary
 * call during a round gets that round. With `force` one more round follows the running one, so that a new permission or
 * setting is really used.
 */
export function syncHealthConnect(options: HealthSyncOptions = {}): Promise<HealthSyncResult> {
  if (inflight && !options.force) return inflight;
  const before = inflight ?? Promise.resolve(undefined);
  const mine: Promise<HealthSyncResult> = before
    .catch(() => undefined)
    .then(() => runRound(options))
    .finally(() => {
      if (inflight === mine) inflight = undefined;
    });
  inflight = mine;
  return mine;
}

async function runRound(options: HealthSyncOptions): Promise<HealthSyncResult> {
  const now = options.now ?? new Date();
  const port = options.port ?? healthConnectPort();
  let state: HealthConnectState;
  try {
    state = await getHealthConnectState();
  } catch {
    return { status: 'error', kind: 'failed', message: 'De stand van Health Connect is niet te lezen.' };
  }
  if (!state.enabled) return { status: 'off' };
  if (!port.inApp) return { status: 'web' };
  if (!options.force && !isHealthFetchDue(state, now) && !(await weightMayBeWaiting(state, port))) return { status: 'too-soon' };

  try {
    // After the limit the round counts as failed. Fetching writes nothing, so an answer that comes later goes nowhere.
    const before = await SettingsRepo.get();
    const fetched = await withTimeout(fetchRound(port, now, before.weightFromHealthConnect !== false), options.roundMs ?? HC_ROUND_MS);
    const settings = await SettingsRepo.get();
    // The choices for sleep, resting heart rate and HRV hold here too.
    const use = (await getWatchState()).use;
    const mornings = filterRecovery(fetched.mornings, use);
    const existing = (await RecoveryMetricsRepo.getAll()).filter((m) => m.id.startsWith(PREFIX));
    const cutoff = addDays(toISODate(now), -KEEP_DAYS);
    const retire = planRetire(existing.filter((m) => m.date < cutoff), resolveMorningBackup(settings));
    // Only with "Gewicht uit Health Connect" on; checked again inside the transaction against what is stored then.
    const incoming = settings.weightFromHealthConnect === false ? [] : fetched.body.flatMap((m) => weightEntryFromBody(m) ?? []);
    let weights = 0;
    const found: HealthRoundFound = {
      activities: fetched.activities.length,
      mornings: mornings.length,
      weight: settings.weightFromHealthConnect === false ? 'off' : !fetched.granted.includes('weight') ? 'denied' : incoming.length,
    };
    const today = toISODate(now);
    // Switched off while the round ran: nothing is kept.
    const stored = await commitHealthRound(
      (latest) => (latest.enabled ? { ...latest, granted: fetched.granted, activities: fetched.activities, fetchedAt: now.toISOString(), attemptAt: now.toISOString(), lastError: undefined, lastRound: found } : undefined),
      [...retire.put, ...mornings],
      retire.remove,
      (current) => {
        const merged = mergeHealthWeights(current, incoming, today);
        weights = merged.changed;
        return merged.changed > 0 ? merged.entries : undefined;
      },
    );
    if (!stored) return { status: 'off' };
    // A morning without a source that is covered now goes away (storage/integrations/wellness.ts#tidyDoubleMornings).
    await tidyDoubleMorningsQuietly();
    notifyHealthConnectChange();
    if (weights > 0) notifyHealthWeightChange();
    return { status: 'ok', activities: fetched.activities.length, mornings: mornings.length, weights, found };
  } catch (err) {
    const e = healthConnectErrorOf(err);
    try {
      // The error line too only while it is on, read inside the transaction.
      if (await commitHealthRound((latest) => (latest.enabled ? { ...latest, attemptAt: now.toISOString(), lastError: { kind: e.kind, message: e.message } } : undefined))) notifyHealthConnectChange();
    } catch {
      // Storage fails too: the outcome still reaches the caller.
    }
    return { status: 'error', kind: e.kind, message: e.message };
  }
}

// Fetches everything in memory; only when all of it is there is something written.
async function fetchRound(port: HealthConnectPort, now: Date, withWeight: boolean): Promise<{ granted: HealthKind[]; activities: ExternalActivity[]; mornings: RecoveryMetric[]; body: BodyMetric[] }> {
  const available = await port.availability();
  if (available !== 'ready') throw new HealthConnectError(available === 'web' ? 'web' : available);
  const granted = await port.granted();
  // Everything was withdrawn, so the link no longer works. What was there stays until the user chooses.
  if (granted.length === 0) throw new HealthConnectError('denied');
  const adapter = createHealthConnectAdapter({ ...port, granted: async () => granted }, { now: () => now });
  const today = toISODate(now);
  const tomorrow = addDays(today, 1);
  const activities = await adapter.fetchExternalActivities!({ from: addDays(today, -HC_ACTIVITY_DAYS), to: tomorrow });
  const mornings = await adapter.fetchRecoveryMetrics!({ from: addDays(today, -HC_MORNING_DAYS), to: tomorrow });
  const body = withWeight ? await adapter.fetchBodyMetrics!({ from: addDays(today, -HC_MORNING_DAYS), to: tomorrow }) : [];
  return { granted, activities, mornings, body };
}

/**
 * Only here Android asks for permission. When Health Connect is not on the phone, or nothing is allowed, it stays off
 * and the outcome says why.
 */
export async function enableHealthConnect(options: { port?: HealthConnectPort; now?: Date } = {}): Promise<HealthEnableResult> {
  const port = options.port ?? healthConnectPort();
  if (!port.inApp) return { status: 'web' };
  try {
    const available = await port.availability();
    if (available !== 'ready') return { status: available };
    const granted = await port.request();
    if (granted.length === 0) return { status: 'denied' };
    const state = await getHealthConnectState();
    await putState({ ...state, enabled: true, granted, lastError: undefined, lastRound: undefined, fetchedAt: undefined, attemptAt: undefined });
    return { status: 'on', granted, sync: await syncHealthConnect({ force: true, port, now: options.now }) };
  } catch (err) {
    return { status: 'error', message: healthConnectErrorOf(err).message };
  }
}

/**
 * What came from Health Connect leaves the phone, but with "Ochtendgetallen in back-up" on the mornings keep their
 * backup fields. Logs stay, because they are history. In one transaction.
 */
export async function disableHealthConnect(): Promise<void> {
  const ours = (await RecoveryMetricsRepo.getAll()).filter((m) => m.id.startsWith(PREFIX));
  const plan = planRetire(ours, resolveMorningBackup(await SettingsRepo.get()));
  await commitHealthRound((current) => ({ ...current, enabled: false, granted: [], activities: [], fetchedAt: undefined, attemptAt: undefined, lastError: undefined, lastRound: undefined }), plan.put, plan.remove);
  notifyHealthConnectChange();
}

// Asks once more, for whoever had Health Connect on before ASCEND read the weight; Android shows only what was not
// allowed yet. After two refusals Android was observed not to ask any more: then it stays 'denied', and opening Health
// Connect is the way.
export type HealthAskResult = { status: 'ok'; found?: HealthRoundFound } | { status: 'denied' | 'web' } | { status: 'error'; message: string };
export async function askHealthConnectWeight(options: { port?: HealthConnectPort; now?: Date } = {}): Promise<HealthAskResult> {
  const port = options.port ?? healthConnectPort();
  if (!port.inApp) return { status: 'web' };
  try {
    const granted = await port.request();
    await commitHealthRound((latest) => (latest.enabled ? { ...latest, granted } : undefined));
    notifyHealthConnectChange();
    if (!granted.includes('weight')) return { status: 'denied' };
    const sync = await syncHealthConnect({ force: true, port, now: options.now });
    if (sync.status === 'error') return { status: 'error', message: sync.message };
    return { status: 'ok', ...(sync.status === 'ok' && sync.found ? { found: sync.found } : {}) };
  } catch (err) {
    return { status: 'error', message: healthConnectErrorOf(err).message };
  }
}

/** The screen of Health Connect itself, for whoever no longer gets the question of Android. */
export async function openHealthConnectSettings(port: HealthConnectPort = healthConnectPort()): Promise<boolean> {
  try {
    await port.openSettings();
    return true;
  } catch {
    return false;
  }
}
