import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { IllnessEpisode } from '../../models/illness';
import { deriveSessionStatus, isPausedFor } from './sessionStatus';
import { addDays, todayISO } from '../../utils/dates';

// Without a limit an empty planner would make the walk back run forever, because every day it meets is neutral. No
// real program is this long.
const MAX_LOOKBACK_DAYS = 1000;

// Without these every planned session counts.
export interface StreakContext {
  templateById?: ReadonlyMap<string, Pick<SessionTemplate, 'type'>>;
  programStart?: string;
  illnessEpisodes?: IllnessEpisode[];
  // What does not count as a training: what ASCEND itself took out of the plan, as in Week.
  leftOut?: (id: string) => boolean;
}

// Consecutive days of discipline up to today, or yesterday while today is not finished yet. A day with everything done
// adds one; a skipped or missed session ends the streak. Neutral, as in the count of Week: a day without a session, a
// rest day, a day you were ill and logged nothing, a session dropped by a leave or by ASCEND itself, and days before
// the program.
export function computeCurrentStreak(plannedSessions: PlannedSession[], logs: SessionLog[], context: StreakContext = {}): number {
  const { templateById, programStart, illnessEpisodes, leftOut } = context;
  const today = todayISO();
  const isRest = (s: PlannedSession) => templateById?.get(s.templateId)?.type === 'recovery';
  // What you did on a sick day counts as done.
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const neutral = (s: PlannedSession) =>
    (programStart !== undefined && s.scheduledDate < programStart) ||
    // Only illness is checked here. Holidays, treks, no gym and the taper come in through `leftOut`, the same count as
    // Week.
    (illnessEpisodes !== undefined && !logged.has(s.id) && isPausedFor(s, { illness: illnessEpisodes }, today)) ||
    (s.status === 'skipped' && s.leave?.role === 'dropped') ||
    (leftOut?.(s.id) ?? false);
  const statusOf = (s: PlannedSession) => deriveSessionStatus(s, logs, isRest(s)).status;

  const byDate = new Map<string, PlannedSession[]>();
  for (const s of plannedSessions) {
    if (neutral(s)) continue;
    const list = byDate.get(s.scheduledDate);
    if (list) list.push(s);
    else byDate.set(s.scheduledDate, [s]);
  }

  let cursor = today;
  const todaysSessions = byDate.get(today) ?? [];
  const todayUnresolved = todaysSessions.some((s) => statusOf(s) === 'today');
  if (todayUnresolved) cursor = addDays(today, -1);

  let streak = 0;
  for (let i = 0; i < MAX_LOOKBACK_DAYS; i++) {
    // A rest day without a log is neutral; one with a walk logged counts as done.
    const daySessions = (byDate.get(cursor) ?? []).filter((s) => statusOf(s) !== 'rest');
    if (daySessions.length > 0) {
      const statuses = daySessions.map(statusOf);
      if (statuses.some((st) => st === 'skipped' || st === 'missed')) break;
      if (!statuses.every((st) => st === 'completed')) break;
      streak++;
    }
    cursor = addDays(cursor, -1);
  }

  return streak;
}
