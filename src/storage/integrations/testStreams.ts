// Reads the stored series for the threshold and for "Klaar voor je test"; never writes.

import type { SessionLog } from '../../models/training';
import type { StreamSet } from '../../models/activityDetail';
import { ActivityStreamsRepo } from '../core/databaseRepos';
import { unpackStreams } from '../../engine/integrations/streamPack';
import { testTotals } from '../../engine/running/bestEffort';
import { isStaleRunDetail } from '../../engine/running/detail/buildRunDetail';
import { medianStepSec, type RunStreamFacts } from '../../engine/running/testReadiness';
import { withTimeout } from '../../utils/withTimeout';

const LIMIT_MS = 4000;

// Only series that fit the totals of the log, and only of a log that was not cut. A log without a stored series counts
// as read, because the estimate then falls back on the kilometres; one that could not be read in time does not. Without
// `complete` there must be no proposal: half a map would silently fall back on another calculation.
export interface TestStreamsRead {
  map: Map<string, StreamSet>;
  complete: boolean;
}

export async function streamsForLogs(logs: SessionLog[], timeoutMs = LIMIT_MS): Promise<TestStreamsRead> {
  const map = new Map<string, StreamSet>();
  let failed = false;
  const work = async () => {
    for (const log of logs) {
      if (log.trim) continue;
      try {
        const stored = await ActivityStreamsRepo.get(log.id);
        const { km, minutes } = testTotals(log);
        if (!stored || isStaleRunDetail(stored, km, minutes)) continue;
        const set = unpackStreams(stored);
        if (set) map.set(log.id, set);
      } catch {
        failed = true;
      }
    }
  };
  try {
    await withTimeout(work(), timeoutMs);
  } catch {
    return { map, complete: false };
  }
  return { map, complete: !failed };
}

/** The facts of the last run with a stored series. */
export async function lastRunStreamFacts(logs: SessionLog[], timeoutMs = LIMIT_MS): Promise<RunStreamFacts | undefined> {
  const work = async () => {
    const keys = new Set(await ActivityStreamsRepo.keys());
    const runs = logs
      .filter((l) => keys.has(l.id) && !!l.cardioData && !l.trim)
      .sort((a, b) => (b.completedAt ?? b.completedDate).localeCompare(a.completedAt ?? a.completedDate));
    for (const log of runs.slice(0, 3)) {
      const stored = await ActivityStreamsRepo.get(log.id);
      const set = stored ? unpackStreams(stored) : undefined;
      if (!stored || !set) continue;
      const balance = set.heartSensor !== 'wrist' && (set.stanceBalanceLeftPct?.some((v) => v !== null) ?? false);
      return {
        logId: log.id,
        date: log.completedDate,
        strapSeen: log.detail?.quality.chestStrapSeen === true || balance,
        stepSec: medianStepSec(set.timeSec),
        rr: (stored.rrMs?.byteLength ?? 0) > 0,
      };
    }
    return undefined;
  };
  try {
    return await withTimeout(work(), timeoutMs);
  } catch {
    return undefined;
  }
}
