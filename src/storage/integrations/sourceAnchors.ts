// The round that adjusts your heart rate numbers at every opening and after a test: the maximum and the threshold from your
// own runs, the resting heart rate from your mornings, each only on Automatisch. The linked source is read, and counts only
// as a start for the maximum. Never throws: a source that does not answer leaves what was there.

import type { SourceHeartAnchors } from '../../models/sourceAnchors';
import type { DataSourceAdapter } from '../../integrations/types';
import { createIntervalsIcuAdapter } from '../../integrations/intervals/adapter';
import type { FetchOptions } from '../../integrations/intervals/request';
import type { IntervalsConnection } from '../../integrations/intervals/connection';
import { maxFollowsSource, restFromMornings, restPatch, restToAuto, sourceMaxPatch, type MorningRest } from '../../engine/integrations/sourceAnchors';
import { flatOutMax, measuredMaxHr, ownMaxPatch } from '../../engine/body/ownMaxHr';
import { heartIsAuto, heartModePatch, type AutoField } from '../../engine/body/heartMode';
import { thresholdPatch, thresholdRunIds, type ThresholdArgs } from '../../engine/body/thresholdFromRuns';
import { judgmentOptions } from '../../engine/running/testJudgment';
import { filterRecovery } from '../../engine/integrations/watchUse';
import { todayISO } from '../../utils/dates';
import { DEFAULT_SETTINGS, MetaRepo, RecoveryMetricsRepo, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo } from '../core/database';
import type { AppSettings } from '../settings/databaseSettings';
import { getConnection, getWatchState, isFetchDue, MIN_FETCH_INTERVAL_MINUTES } from './externalActivities';
import { streamsForLogs } from './testStreams';

const KEY = 'sourceHeartAnchors';

const num = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : undefined);
const str = (s: unknown): string | undefined => (typeof s === 'string' && s ? s : undefined);

export function cleanSourceAnchors(raw: unknown): SourceHeartAnchors | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const source = str(r.source);
  if (!source) return undefined;
  return { source, lthr: num(r.lthr), maxHr: num(r.maxHr), readAt: str(r.readAt), triedAt: str(r.triedAt), ...(r.failed === true ? { failed: true } : {}) };
}

export async function getSourceAnchors(): Promise<SourceHeartAnchors | undefined> {
  return cleanSourceAnchors(await MetaRepo.get<unknown>(KEY));
}

async function put(value: SourceHeartAnchors | undefined): Promise<void> {
  if (value) await MetaRepo.set(KEY, value);
  else await MetaRepo.delete(KEY);
}

/** What is switched off does not count. */
export async function readMorningRest(today: string = todayISO()): Promise<MorningRest> {
  try {
    const [metrics, state] = await Promise.all([RecoveryMetricsRepo.getAll(), getWatchState()]);
    return restFromMornings(filterRecovery(metrics, state.use), today);
  } catch {
    return { days: 0 };
  }
}

export interface SourceAnchorOptions extends FetchOptions {
  connection?: IntervalsConnection | null;
  adapter?: DataSourceAdapter;
  now?: Date;
  today?: string;
  // Skips the pause of a quarter of an hour.
  force?: boolean;
  // The number that was just put on Automatisch: what you typed or put back before no longer holds.
  anew?: AutoField;
}

export interface SourceAnchorResult {
  // A number in the settings changed: the app reads again.
  changed: boolean;
  // The threshold or the maximum was adjusted: the workouts on the watch follow.
  zonesChanged: boolean;
}

let running: Promise<SourceAnchorResult> | undefined;

/** One round at a time; a second call gets the outcome of the running one. */
export function syncSourceAnchors(options: SourceAnchorOptions = {}): Promise<SourceAnchorResult> {
  if (!running) {
    running = run(options).finally(() => {
      running = undefined;
    });
  }
  return running;
}

/**
 * Reads, decides and writes in one transaction. The patch is built from what is stored at that moment, never from a
 * copy taken before the network call, so that a number typed meanwhile stays, with its line in the history. `make` must
 * be synchronous. A write that fails changes nothing and gives false.
 */
export async function patchSettings(make: (settings: AppSettings) => Partial<AppSettings> | undefined): Promise<boolean> {
  let changed = false;
  try {
    await MetaRepo.update<Partial<AppSettings>>('settings', (stored) => {
      changed = false;
      const patch = make({ ...DEFAULT_SETTINGS, ...stored });
      if (!patch) return stored ?? {};
      changed = true;
      return { ...DEFAULT_SETTINGS, ...stored, ...patch };
    });
  } catch {
    return false;
  }
  return changed;
}

interface OwnRuns extends Pick<ThresholdArgs, 'logs' | 'options' | 'streams'> {
  // The series of a test or race could not be read in time: the threshold waits for a next round.
  complete: boolean;
}

async function readOwnRuns(settings: AppSettings, today: string): Promise<OwnRuns> {
  const [logs, templates] = await Promise.all([SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll()]);
  const options = judgmentOptions(settings, templates);
  const ids = new Set(thresholdRunIds(logs, options, today));
  const { map, complete } = await streamsForLogs(logs.filter((l) => ids.has(l.id)));
  return { logs, options, streams: map, complete };
}

async function readSource(options: SourceAnchorOptions, now: Date): Promise<SourceHeartAnchors | undefined> {
  // What the source says, at most once per quarter of an hour.
  let stored = await getSourceAnchors();
  let read: SourceHeartAnchors | undefined;
  const connection = options.connection === undefined ? await getConnection() : options.connection;
  const adapter = options.adapter ?? createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });
  if (adapter.isConnected() && adapter.fetchHeartAnchors && (options.force || isFetchDue(stored?.triedAt, now, MIN_FETCH_INTERVAL_MINUTES))) {
    const at = now.toISOString();
    try {
      const got = await adapter.fetchHeartAnchors();
      if (got) {
        // Really read in this round; only on that may the maximum move.
        read = { source: got.source, lthr: got.lthr, maxHr: got.maxHr, readAt: at, triedAt: at };
        // A successful read without a number (the source has no setting for running) does not wipe the last known one.
        const old = stored?.source === got.source ? stored : undefined;
        stored = { ...read, lthr: got.lthr ?? old?.lthr, maxHr: got.maxHr ?? old?.maxHr };
      }
    } catch {
      stored = { ...(stored ?? { source: adapter.id }), triedAt: at, failed: true };
    }
    await put(stored);
  } else if (!adapter.isConnected() && stored) {
    await put(undefined);
  }
  return read;
}

async function run(options: SourceAnchorOptions): Promise<SourceAnchorResult> {
  const result: SourceAnchorResult = { changed: false, zonesChanged: false };
  const zones = (changed: boolean) => {
    if (changed) result.changed = result.zonesChanged = true;
  };
  try {
    const today = options.today ?? todayISO();
    const first = await SettingsRepo.get();
    // Every write reads the choice and the numbers again (patchSettings).
    if (heartIsAuto(first, 'maxHr') || heartIsAuto(first, 'lthr')) {
      const own = await readOwnRuns(first, today);
      // The maximum first, because a threshold must fit below it.
      const measured = measuredMaxHr(own.logs, today);
      const flatOut = flatOutMax(own.logs, own.options, today, { streams: own.streams, factor: first.lthrFactor, strapWorn: first.strapWorn });
      zones(await patchSettings((s) => ownMaxPatch(s, measured, today, flatOut, options.anew === 'maxHr')));
      if (!measured && maxFollowsSource(await SettingsRepo.get())) {
        const read = await readSource(options, options.now ?? new Date());
        if (read) zones(await patchSettings((s) => sourceMaxPatch(s, read, today)));
      }
      if (own.complete) zones(await patchSettings((s) => thresholdPatch({ settings: s, logs: own.logs, options: own.options, streams: own.streams, today, anew: options.anew === 'lthr' })));
    }
    if (heartIsAuto(first, 'restingHr')) {
      const rest = await readMorningRest(today);
      if (await patchSettings((s) => (options.anew === 'restingHr' ? restToAuto(s, rest, today) : undefined) ?? restPatch(s, rest, today))) result.changed = true;
    }
  } catch (err) {
    console.error('Heart rate round failed', err instanceof Error ? err.name : 'error');
  }
  return result;
}

/** Automatisch or Zelf ingesteld for one number; Automatisch looks at your runs and mornings at once. */
export async function setHeartMode(field: AutoField, auto: boolean): Promise<SourceAnchorResult> {
  if (!(await patchSettings(() => heartModePatch(field, auto)))) throw new Error('not saved');
  if (!auto) return { changed: true, zonesChanged: false };
  // A round that was already going did not see this choice.
  await running;
  const result = await syncSourceAnchors({ anew: field });
  return { ...result, changed: true };
}
