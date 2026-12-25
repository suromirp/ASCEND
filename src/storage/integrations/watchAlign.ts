// A typed-in training takes over the numbers of the watch, or gives them back. Every step reads the logs fresh at the
// moment of the write and waits for the one before it, so that a second tap cannot tie two logs to one activity; a log
// with an externalId is not touched again. A milestone the typed-in numbers cleared stays. One that only the watch
// clears is recorded afterwards, and the log remembers which rows those were, so that putting back takes exactly those
// away.

import { GoalMilestoneProgressRepo, SessionLogsRepo, SessionTemplatesRepo } from '../core/database';
import { recordClearedMilestonesDetailed } from '../goals/milestoneClearing';
import { declineAlignment } from './externalActivities';
import { alignItemFor, applyAlignment, describeAlignLine, restoreManual } from '../../engine/integrations/watchAlign';
import { FILE_SOURCE, sourcePrefix } from '../../engine/integrations/sourcePrecedence';
import { undoTrim } from '../../engine/history/trimLog';
import type { ExternalActivity } from '../../engine/integrations/activityImport/externalActivity';
import { formatDateNL } from '../../utils/dates';
import { inTurn } from '../core/turn';

export interface AlignRequest {
  logId: string;
  activity: ExternalActivity;
}

export interface AlignOutcome {
  // The logs that changed, and one line each for the notice.
  logIds: string[];
  lines: string[];
  // Milestones that the numbers of the watch cleared.
  clearedTitles: string[];
}

// All steps that replace numbers of a log share this queue (storage/core/turn.ts).
export { inTurn };

export function applyAlignments(requests: AlignRequest[], now: Date = new Date()): Promise<AlignOutcome> {
  return inTurn(async () => {
    const outcome: AlignOutcome = { logIds: [], lines: [], clearedTitles: [] };
    if (requests.length === 0) return outcome;
    const templates = await SessionTemplatesRepo.getAll();
    for (const { logId, activity } of requests) {
      const logs = await SessionLogsRepo.getAll();
      const log = logs.find((l) => l.id === logId);
      if (!log) continue;
      // The activity belongs to another log already: never twice.
      if (logs.some((l) => l.externalId === activity.externalId)) continue;
      const item = alignItemFor(log, activity);
      if (!item) continue;
      const updated = applyAlignment(log, activity, now);
      await SessionLogsRepo.put(updated);
      const cleared = await recordClearedMilestonesDetailed(updated, log);
      if (cleared.progressIds.length > 0 && updated.manualMeasured) {
        await SessionLogsRepo.put({ ...updated, manualMeasured: { ...updated.manualMeasured, clearedProgressIds: cleared.progressIds } });
      }
      if (cleared.title) outcome.clearedTitles.push(cleared.title);
      outcome.logIds.push(log.id);
      outcome.lines.push(describeAlignLine(item, templates.find((t) => t.id === log.templateId)?.name ?? 'Training', formatDateNL(log.completedDate)));
    }
    return outcome;
  });
}

/**
 * The typed-in numbers come back and the activity is not matched with this log again (declineAlignment). Returns how
 * many logs were put back.
 */
export function restoreAlignments(logIds: string[]): Promise<number> {
  return inTurn(async () => {
    const externalIds: string[] = [];
    let restored = 0;
    for (const id of logIds) {
      const log = (await SessionLogsRepo.getAll()).find((l) => l.id === id);
      if (!log?.manualMeasured) continue;
      // Only the lines this log cleared. The fixed id is the milestone's, so a line made by hand stays.
      for (const progressId of log.manualMeasured.clearedProgressIds ?? []) await GoalMilestoneProgressRepo.deleteIfFromLog(progressId, log.id);
      if (log.externalId) externalIds.push(log.externalId);
      // A cut made after the watch took over is undone first, so that the typed-in numbers come back on the uncut log.
      await SessionLogsRepo.put(restoreManual(undoTrim(log)));
      restored++;
    }
    if (externalIds.length > 0) await declineAlignment(externalIds, externalIds.some((id) => sourcePrefix(id) !== FILE_SOURCE));
    return restored;
  });
}
