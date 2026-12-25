// Puts the seconds per heart rate on the log. Derived and append-only, like `runDetail`: added in one transaction, and
// only when the field is missing or belongs to other totals. A measured number never changes, so this is no exception
// to the rule about history.

import type { SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import type { HrTime } from '../../models/hrTime';
import { buildHrTime, isStaleHrTime, readHrTime, resolveHrGapSec } from '../../engine/history/hrTime';
import { unpackStreams } from '../../engine/integrations/streamPack';
import { isStaleRunDetail, runDetailFingerprint } from '../../engine/running/detail/buildRunDetail';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { testTotals } from '../../engine/running/racePrediction';
import { ActivityStreamsRepo, getDB, SessionLogsRepo, SettingsRepo } from '../core/database';

// When the setting cannot be read the advised value counts.
async function gapNow(): Promise<number> {
  try {
    return resolveHrGapSec(await SettingsRepo.get());
  } catch {
    return resolveHrGapSec(undefined);
  }
}

// Not for a cut log, one without a duration, or one with a usable field for its current totals and gap. Another gap
// reads the field again from the stored series.
export function wantsHrTime(log: SessionLog, maxStepSec?: number): boolean {
  if (log.trim) return false;
  const { km, minutes } = testTotals(log);
  if (!(minutes > 0)) return false;
  // Series without a heart rate for these totals are not read again at every start.
  if (log.hrTimeTried === runDetailFingerprint(km, minutes)) return false;
  const cur = readHrTime(log.hrTime);
  return !cur || isStaleHrTime(cur, km, minutes, maxStepSec);
}

// Writes the field, or the fingerprint when the series gave nothing, and only on a log that still wants it.
async function writeOnLog(logId: string, hrTime: HrTime | undefined, maxStepSec: number): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  if (!current || !wantsHrTime(current, maxStepSec)) {
    await tx.done;
    return false;
  }
  const { km, minutes } = testTotals(current);
  if (hrTime && isStaleHrTime(hrTime, km, minutes, maxStepSec)) {
    await tx.done;
    return false;
  }
  await tx.store.put(hrTime ? { ...current, hrTime } : { ...current, hrTimeTried: runDetailFingerprint(km, minutes) });
  await tx.done;
  return !!hrTime;
}

// From series that are in memory now. Never throws; returns whether a field was added.
export async function attachHrTimeFromStreams(log: SessionLog, streams: Pick<StreamSet, 'timeSec' | 'heartRate'>): Promise<boolean> {
  try {
    const gap = await gapNow();
    if (!wantsHrTime(log, gap)) return false;
    const { km, minutes } = testTotals(log);
    return await writeOnLog(log.id, buildHrTime(streams, km, minutes, new Date(), gap), gap);
  } catch {
    return false;
  }
}

// The limits of the background step at the start of the app.
const HR_TIME_BACKFILL = { weeks: 12, maxLogs: 20, budgetMs: 3000 } as const;

export interface EnsureHrTimeOptions {
  today?: string;
  maxLogs?: number;
  budgetMs?: number;
  // The clock, for tests.
  now?: () => number;
}

const yieldToApp = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// Older trainings with stored series, newest first and one by one, with a pause for the app in between. Never throws;
// returns whether anything was added.
export async function ensureHrTime(options: EnsureHrTimeOptions = {}): Promise<boolean> {
  let added = false;
  const now = options.now ?? (() => Date.now());
  const start = now();
  const maxLogs = options.maxLogs ?? HR_TIME_BACKFILL.maxLogs;
  const budgetMs = options.budgetMs ?? HR_TIME_BACKFILL.budgetMs;
  try {
    const today = options.today ?? todayISO();
    const gap = await gapNow();
    const since = addDays(mondayOfWeek(today), -7 * (HR_TIME_BACKFILL.weeks - 1));
    const keys = new Set(await ActivityStreamsRepo.keys());
    const logs = (await SessionLogsRepo.getAll())
      .filter((l) => keys.has(l.id) && l.completedDate >= since && l.completedDate <= today && wantsHrTime(l, gap))
      .sort((a, b) => b.completedDate.localeCompare(a.completedDate) || b.id.localeCompare(a.id));
    let done = 0;
    for (const log of logs) {
      if (done >= maxLogs || now() - start > budgetMs) break;
      if (done > 0) await yieldToApp();
      done++;
      try {
        const stored = await ActivityStreamsRepo.get(log.id);
        const { km, minutes } = testTotals(log);
        if (!stored || isStaleRunDetail(stored, km, minutes)) continue;
        const set = unpackStreams(stored);
        if (await writeOnLog(log.id, set ? buildHrTime(set, km, minutes, new Date(), gap) : undefined, gap)) added = true;
      } catch {
        // A failure goes on with the next one.
      }
    }
  } catch {
    // A background step never shows an error.
  }
  return added;
}
