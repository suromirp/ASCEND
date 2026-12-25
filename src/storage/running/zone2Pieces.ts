// Puts the stable pieces on the log (`SessionLog.zone2Pieces`): derived and append-only like `runDetail`, added
// once in one transaction, only when absent or for other totals. Via fetching the series
// (history/activityDetail.ts) and, for older runs, from the stored series in the background.

import type { SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import type { Zone2Pieces } from '../../models/zone2Pieces';
import { buildZone2Pieces, isStaleZone2Pieces, readZone2Pieces } from '../../engine/running/zone2Pieces';
import { unpackStreams } from '../../engine/integrations/streamPack';
import { isStaleRunDetail, runDetailFingerprint } from '../../engine/running/detail/buildRunDetail';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';
import { logSport } from '../../engine/history/sports';
import { testTotals } from '../../engine/running/racePrediction';
import { ActivityStreamsRepo, getDB, SessionLogsRepo } from '../core/database';

// An outdoor run without a usable field for its current totals.
function wantsZone2Pieces(log: SessionLog): boolean {
  if (logSport(log) !== 'running' || log.trim) return false;
  const block = log.cardioData ?? log.outdoorData;
  if (block?.environment === 'treadmill') return false;
  const { km, minutes } = testTotals(log);
  if (km <= 0 || minutes <= 0) return false;
  // A series that gave nothing for these totals is not computed again at every opening.
  if (log.zone2PiecesTried === runDetailFingerprint(km, minutes)) return false;
  const cur = readZone2Pieces(log.zone2Pieces);
  return !cur || isStaleZone2Pieces(cur, km, minutes);
}

// The fingerprint of the totals of a log whose computing failed; a correction at the source tries again.
async function markTried(logId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  if (current && wantsZone2Pieces(current)) {
    const { km, minutes } = testTotals(current);
    await tx.store.put({ ...current, zone2PiecesTried: runDetailFingerprint(km, minutes) });
  }
  await tx.done;
}

// Only when there are none yet for these totals.
async function attachZone2Pieces(logId: string, pieces: Zone2Pieces): Promise<boolean> {
  const db = await getDB();
  const tx = db.transaction('sessionLogs', 'readwrite');
  const current = await tx.store.get(logId);
  if (!current || !wantsZone2Pieces(current)) {
    await tx.done;
    return false;
  }
  const { km, minutes } = testTotals(current);
  if (isStaleZone2Pieces(pieces, km, minutes)) {
    await tx.done;
    return false;
  }
  await tx.store.put({ ...current, zone2Pieces: pieces });
  await tx.done;
  return true;
}

/** While fetching: the series is there anyway. Never throws. */
export async function attachZone2PiecesFromStreams(log: SessionLog, streams: StreamSet): Promise<boolean> {
  try {
    if (!wantsZone2Pieces(log)) return false;
    const { km, minutes } = testTotals(log);
    return await attachZone2Pieces(log.id, buildZone2Pieces(streams, km, minutes));
  } catch {
    return false;
  }
}

/** Limits of the background step at opening: only the window aerobicTrend reads (12 weeks), newest first,
 * capped runs and time; the rest follows next time. */
export const ZONE2_BACKFILL = { weeks: 12, maxLogs: 20, budgetMs: 3000 } as const;

export interface EnsureZone2Options {
  today?: string;
  maxLogs?: number;
  budgetMs?: number;
  // The clock, for tests.
  now?: () => number;
}

const yieldToApp = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** Older runs with a stored series, one by one, with a pause for the app. Never throws; says if anything
 * was added. */
export async function ensureZone2Pieces(options: EnsureZone2Options = {}): Promise<boolean> {
  let added = false;
  const now = options.now ?? (() => Date.now());
  const start = now();
  const maxLogs = options.maxLogs ?? ZONE2_BACKFILL.maxLogs;
  const budgetMs = options.budgetMs ?? ZONE2_BACKFILL.budgetMs;
  try {
    const today = options.today ?? todayISO();
    const since = addDays(mondayOfWeek(today), -7 * (ZONE2_BACKFILL.weeks - 1));
    const keys = new Set(await ActivityStreamsRepo.keys());
    const logs = (await SessionLogsRepo.getAll())
      .filter((l) => keys.has(l.id) && l.completedDate >= since && l.completedDate <= today && wantsZone2Pieces(l))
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
        if (!set) {
          await markTried(log.id);
          continue;
        }
        if (await attachZone2Pieces(log.id, buildZone2Pieces(set, km, minutes))) added = true;
      } catch {
        try {
          await markTried(log.id);
        } catch {
          // The next one.
        }
      }
    }
  } catch {
    // Never let an error out.
  }
  return added;
}
