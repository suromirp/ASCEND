import { mergedGuestIds } from '../history/sessionMerge';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, daysBetween, formatDateNL, todayISO } from '../../utils/dates';

// The signals that say whether you are ready for more training now: recovery, consistency and how recent sessions
// felt. What you have been building lately is a different question, answered in capacity.ts.
export interface ReadinessBreakdown {
  recovery: number;
  consistency: number;
  subjectiveSignal: number;
  overall: number;
  /**
   * How many sessions consistency is based on. 0 means that nothing was due yet, which the UI shows without a score.
   */
  consistencyBasis: number;
}

const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

// Simple rules of thumb, kept in this file so that a better calculation can replace them.
export function computeReadiness(
  logs: SessionLog[],
  plannedSessions: PlannedSession[],
  windowDays = 28,
  asOf: string = todayISO(),
  // The first week of the program. Nothing before it counts, otherwise sessions from before a restart read as missed.
  programStart?: string,
  // Days that never count as missed, for example while you are ill.
  excludeDate?: (date: string) => boolean,
  extra: ReadinessExtras = {},
): ReadinessBreakdown {
  const windowStart = addDays(asOf, -windowDays);
  const since = programStart && programStart > windowStart ? programStart : windowStart;
  const recentLogs = logs.filter((l) => l.completedDate >= since && l.completedDate <= asOf);

  // Consistency is the share of due sessions with a log. Today's session only counts once it is done, never as a miss
  // while the day still runs.
  const loggedPlannedIds = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  // A rest day is never due. A session that was dropped after it was missed still counts as missed: dropping it
  // tidies the plan and does not rewrite what happened.
  const droppedAfterMiss = extra.droppedAfterMissIds ?? new Set<string>();
  // A session merged into another is not due: neither missed nor extra. Its volume is in the log of the session it
  // was merged into.
  const merged = mergedGuestIds(plannedSessions, loggedPlannedIds, asOf);
  const due = plannedSessions.filter(
    (p) => (p.status !== 'skipped' || droppedAfterMiss.has(p.id)) && !extra.isRest?.(p) && !merged.has(p.id)
      && p.scheduledDate >= since && (p.scheduledDate < asOf || (p.scheduledDate === asOf && loggedPlannedIds.has(p.id)))
      && (loggedPlannedIds.has(p.id) || !excludeDate?.(p.scheduledDate)),
  );
  const consistency = due.length === 0
    ? 0
    : clampPct((due.filter((p) => loggedPlannedIds.has(p.id)).length / due.length) * 100);

  // Rest days taken against at least one a week. A day without training counts as rest, logged or not.
  const effectiveDays = Math.max(1, daysBetween(since, asOf));
  const recoveryTarget = Math.max(1, Math.round(effectiveDays / 7));
  const trainingDays = new Set(recentLogs.filter((l) => l.type !== 'recovery' && l.completedDate < asOf).map((l) => l.completedDate));
  const restDays = Math.max(0, effectiveDays - trainingDays.size);
  const recovery = clampPct((restDays / recoveryTarget) * 100);

  // The share of recent sessions that did not feel worse than normal. Missing answers are never read as a bad sign.
  const subjectiveLogs = recentLogs.filter((l) => l.subjectiveFeel !== undefined);
  const subjectiveSignal = subjectiveLogs.length === 0
    ? 100
    : clampPct((subjectiveLogs.filter((l) => l.subjectiveFeel !== 'worse').length / subjectiveLogs.length) * 100);

  // Nothing due yet, after a fresh start, is no score and not 0%.
  const overall = due.length === 0
    ? clampPct((recovery + subjectiveSignal) / 2)
    : clampPct((recovery + consistency + subjectiveSignal) / 3);

  return { recovery, consistency, subjectiveSignal, overall, consistencyBasis: due.length };
}

export interface ReadinessExtras {
  isRest?: (p: PlannedSession) => boolean;
  droppedAfterMissIds?: Set<string>;
}

export interface TrendPoint {
  label: string;
  value: number;
}

/** The overall figure of the same 28 days, one point per week. */
export function computeReadinessTrend(logs: SessionLog[], plannedSessions: PlannedSession[], weeks = 8, programStart?: string, extra: ReadinessExtras = {}): TrendPoint[] {
  const points: TrendPoint[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const asOf = addDays(todayISO(), -7 * i);
    // Weeks before the program existed have no score.
    if (programStart && asOf < programStart) continue;
    points.push({ label: formatDateNL(asOf), value: computeReadiness(logs, plannedSessions, 28, asOf, programStart, undefined, extra).overall });
  }
  return points;
}
