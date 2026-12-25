import type { SessionLog } from '../../models/training';

/**
 * Hill intervals on the day before should not wreck the long run. Two logged long runs in a row that felt 'worse' are
 * a pattern; a single off day is no reason to change anything.
 */
export function hillIntervalsDegradingLongRun(logs: SessionLog[]): boolean {
  const longRunFeel = logs
    .filter((l) => l.templateId === 'tpl_long_run' && l.subjectiveFeel)
    .sort((a, b) => (a.completedDate < b.completedDate ? 1 : -1))
    .slice(0, 2)
    .map((l) => l.subjectiveFeel);

  return longRunFeel.length === 2 && longRunFeel.every((f) => f === 'worse');
}
