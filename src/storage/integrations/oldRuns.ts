// "Oudere lopen ophalen", in steps that the user starts: look (nothing is stored), add, fetch the details per run,
// undo. Adding decides again inside the transaction, against the logs of that moment, and never touches an existing
// log. These runs are from long ago, so they clear no milestone, raise no question and are tied to no planned session.

import { getDB, SessionLogsRepo, SessionTemplatesRepo, SettingsRepo } from '../core/database';
import { getConnection, getWatchState, recordOldRuns, type OldRunsNote } from './externalActivities';
import { attachActivityDetail, wantsDetail, type AttachOptions } from '../history/activityDetail';
import { createIntervalsIcuAdapter } from '../../integrations/intervals/adapter';
import { IntervalsError, intervalsErrorMessage } from '../../integrations/intervals/connection';
import { INTERVALS_TOTAL_MS, type FetchOptions } from '../../integrations/intervals/request';
import { heartRateByDay } from '../../engine/body/heartAnchors';
import { pairWithManualLogs } from '../../engine/integrations/activityImport/activityDraft';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import type { ImportFit } from '../../engine/integrations/activityImport/proposeImport';
import { detailsWanted, filterActivityDetails } from '../../engine/integrations/watchUse';
import { isSameRun, mayUndoOldRun, oldRunDraft, oldRunEditPrint, oldRunsRange, planOldRuns, resolveOldRunsMonths, type OldRunDetailTally, type OldRunsPlan } from '../../engine/integrations/oldRunsImport';
import { judgmentOptions, pacesFromLogs } from '../../engine/running/testJudgment';
import { resolveWatchKindCheck } from '../../engine/integrations/activityFit';
import type { SessionLog } from '../../models/training';
import { addDays, todayISO } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { withTimeout } from '../../utils/withTimeout';

/** Well above the adapter's own limit, so that its own sentence comes first. */
export const LOOK_TIMEOUT_MS = INTERVALS_TOTAL_MS + 15_000;

export type OldRunsLook =
  | { status: 'not-connected' | 'off' }
  | { status: 'ok'; plan: OldRunsPlan }
  | { status: 'error'; message: string };

export interface LookOptions extends FetchOptions {
  months?: number;
  today?: string;
}

/** Never throws: an error becomes a sentence. */
export async function lookForOldRuns(options: LookOptions = {}): Promise<OldRunsLook> {
  try {
    const connection = await getConnection();
    if (!connection) return { status: 'not-connected' };
    const state = await getWatchState();
    if (!state.use.activities) return { status: 'off' };
    const settings = await SettingsRepo.get();
    const today = options.today ?? todayISO();
    const { from, to } = oldRunsRange(today, resolveOldRunsMonths(options.months ?? settings.oldRunsMonths));
    const adapter = createIntervalsIcuAdapter(connection, { fetchImpl: options.fetchImpl });
    const range = { from, to: addDays(to, 1) };
    // Without a count from the adapter the sentence with the reasons leaves out the number of the source.
    const counted = adapter.fetchExternalActivitiesCounted
      ? await adapter.fetchExternalActivitiesCounted(range)
      : { activities: await adapter.fetchExternalActivities!(range), dropped: undefined };
    const activities = filterActivityDetails(counted.activities, state.use);
    const [logs, templates] = await Promise.all([SessionLogsRepo.getAll(), SessionTemplatesRepo.getAll()]);
    // The same check as components/integrations/WatchActivityCard.tsx: walking pace falls away and a hard loose run
    // becomes a tempo run.
    const fit: ImportFit = {
      hr: heartRateByDay(settings),
      easyPace: pacesFromLogs(logs, judgmentOptions(settings, templates)).paces?.easy,
      kindCheck: resolveWatchKindCheck(settings.watchKindCheck),
    };
    return { status: 'ok', plan: planOldRuns({ activities, logs, templates, dismissed: state.dismissed, fit, from, to, wantsDetail, sourceDropped: counted.dropped }) };
  } catch (err) {
    return { status: 'error', message: intervalsErrorMessage(err) };
  }
}

export interface OldRunsAdded {
  /** The activities that have a log now, for the details. */
  added: ExternalActivity[];
  /** What was there already at the moment of writing. */
  skipped: number;
}

/** All or nothing: when writing fails the transaction aborts and nothing is left half done. */
export async function addOldRuns(plan: Pick<OldRunsPlan, 'add' | 'from'>, now: Date = new Date()): Promise<OldRunsAdded> {
  // "Niet opslaan" is stored outside this transaction, so it is read right before it.
  const dismissed = new Set((await getWatchState()).dismissed);
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  const logs: SessionLog[] = await tx.store.getAll();
  const paired = new Set(pairWithManualLogs(plan.add.map((x) => x.activity), logs).map((p) => p.activity.externalId));
  const added: ExternalActivity[] = [];
  const made: OldRunsNote['logs'] = [];
  let skipped = 0;
  for (const item of plan.add) {
    const id = item.activity.externalId;
    if (dismissed.has(id) || paired.has(id) || logs.some((l) => isSameRun(item.activity, l))) {
      skipped++;
      continue;
    }
    const log: SessionLog = { id: makeId('log'), ...oldRunDraft(item) };
    await tx.store.put(log);
    logs.push(log);
    added.push(item.activity);
    made.push({ id: log.id, print: oldRunEditPrint(log) });
  }
  await done;
  if (added.length > 0) {
    // Only a note for the sheet and for "Ongedaan maken"; when it fails the logs are there all the same.
    await recordOldRuns({ at: now.toISOString(), from: plan.from, added: added.length, logs: made }).catch(() => undefined);
  }
  return { added, skipped };
}

// How long one run may take before the loop goes on (series, laps, weather and height).
const DETAIL_TIMEOUT_MS = 45_000;

export interface DetailOptions extends AttachOptions {
  perLogMs?: number;
  // Called after every run, for the progress in the sheet.
  onStep?: (tally: OldRunDetailTally) => void;
  // The sheet is closed: stop.
  stopped?: () => boolean;
}

/**
 * Never throws. It can be resumed: the next "Zoeken" offers what had no turn. The logs are read once, at the end, to
 * count.
 */
export async function fetchOldRunDetails(activities: readonly ExternalActivity[], options: DetailOptions = {}): Promise<OldRunDetailTally> {
  const { perLogMs = DETAIL_TIMEOUT_MS, onStep, stopped, ...attach } = options;
  const tally: OldRunDetailTally = { done: 0, total: activities.length, withSeries: 0, withStrap: 0, failed: 0 };
  try {
    if (!detailsWanted((await getWatchState()).use)) return { ...tally, off: true };
  } catch {
    // Not readable: attachActivityDetail looks for itself too.
  }
  let rate = false;
  const onError = (err: unknown) => {
    if (err instanceof IntervalsError && err.kind === 'rate') rate = true;
  };
  for (const activity of activities) {
    if (stopped?.()) {
      tally.stopped = 'closed';
      break;
    }
    let result: string;
    try {
      result = await withTimeout(attachActivityDetail(activity, { skipSensor: true, ...attach, onError }), perLogMs);
    } catch {
      result = 'failed';
    }
    if (rate) {
      // The source asks to wait: this run and the rest get their turn at the next "Zoeken".
      tally.stopped = 'rate';
      break;
    }
    if (result === 'failed') tally.failed++;
    tally.done++;
    onStep?.({ ...tally });
  }
  try {
    const ids = new Set(activities.map((a) => a.externalId));
    for (const log of await SessionLogsRepo.getAll()) {
      if (!log.externalId || !ids.has(log.externalId) || !log.detail) continue;
      tally.withSeries++;
      if (log.detail.quality?.chestStrapSeen === true) tally.withStrap++;
    }
  } catch {
    // Not readable: the runs are there, only the count is missing.
  }
  return tally;
}

export interface OldRunsUndo {
  removed: number;
  /** Tied to a training or changed by the user: those stay. */
  kept: number;
}

/**
 * Removes only the logs of the last time that are still loose and unedited, with their series, in one transaction. It
 * works once: what stayed is an ordinary log from then on.
 */
export async function undoOldRuns(): Promise<OldRunsUndo> {
  const note = (await getWatchState()).oldRuns;
  if (!note || note.logs.length === 0) return { removed: 0, kept: 0 };
  const db = await getDB();
  const tx = db.transaction(['sessionLogs', 'activityStreams'], 'readwrite');
  const done = tx.done;
  done.catch(() => undefined);
  const logs = tx.objectStore('sessionLogs');
  let kept = 0;
  let removed = 0;
  for (const entry of note.logs) {
    const log = (await logs.get(entry.id)) as SessionLog | undefined;
    if (!log) continue;
    if (!mayUndoOldRun(log, entry.print)) {
      kept++;
      continue;
    }
    await logs.delete(entry.id);
    await tx.objectStore('activityStreams').delete(entry.id);
    removed++;
  }
  await done;
  await recordOldRuns({ ...note, added: note.added - removed, logs: [] }).catch(() => undefined);
  return { removed, kept };
}
