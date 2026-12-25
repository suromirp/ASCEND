// Updates the milestones after a finished strength training and says which ones this log reached. It reads logs,
// settings and blocks fresh from the storage, because a copy in a closure can be behind. Milestones from old logs
// enter the list without a message.
import { afterTrainingLines, milestoneInputFrom } from '../../engine/forge/program/milestonesSheet';
import type { SessionLog } from '../../models/training';
import { todayISO } from '../../utils/dates';
import { timeLimit } from '../../utils/withTimeout';
import { SessionLogsRepo, SettingsRepo, StrengthProgramStrategiesRepo } from '../core/database';
import { recordStrengthMilestones } from './strengthMilestones';

export async function recordMilestonesAfter(log: Pick<SessionLog, 'id' | 'strengthData'>): Promise<string[]> {
  if (!log.strengthData) return [];
  const [logs, settings, strategies] = await Promise.all([SessionLogsRepo.getAll(), SettingsRepo.get(), StrengthProgramStrategiesRepo.getAll()]);
  const { added } = await recordStrengthMilestones(milestoneInputFrom({ logs, settings, strategies, today: todayISO() }));
  return afterTrainingLines(added, log.id);
}

/**
 * How long finishing a training waits for the milestones. After that it goes on without their lines; the write ends
 * in the background and the list catches up later.
 */
export const MILESTONES_AFTER_MS = 1500;

/**
 * The lines for the finish, or none when the work fails or takes longer than `ms`. Every error goes to `onError`,
 * also one after the limit, and never to the caller, so finishing a training cannot break on it.
 */
export async function milestoneLinesWithin(work: Promise<string[]>, ms: number, onError: (err: unknown) => void): Promise<string[]> {
  const { result } = timeLimit(work, ms);
  try {
    const lines = await result;
    if (lines !== 'slow') return lines;
    work.catch(onError);
    return [];
  } catch (err) {
    onError(err);
    return [];
  }
}
