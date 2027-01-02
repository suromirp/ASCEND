// Which weeks had a training skipped by the proposal for your week (engine/week/lighterWeek.ts), or went back to
// what matters most in older plans. Read from the accepted proposal and from the rows, so nothing extra is stored: undo ends it, and so does Week opnieuw plannen, which puts the lapsed rows back.

import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession } from '../../models/training';
import { committedWeekStartDates, committedWeeksOf, type CommittedWeeks } from '../planning/planningHorizon';
import { mondayOfWeek } from '../../utils/dates';
import { isWeekReplan } from './weekReplanMark';

interface Lapse { floor: PlanChangeProposal; removed: ReadonlySet<string | undefined>; still: PlannedSession[] }

const acceptedOf = (planChangeLog: readonly PlanChangeProposal[]) => planChangeLog.filter((p) => p.resolution === 'accepted' && !p.revertsProposalId);

// A row counts only with the lock of that proposal: one that came back and was skipped later has another reason.
function lapses(planChangeLog: readonly PlanChangeProposal[], sessions: readonly PlannedSession[]): Lapse[] {
  const reverted = new Set(planChangeLog.map((p) => p.revertsProposalId).filter(Boolean));
  return acceptedOf(planChangeLog).filter((p) => p.trigger === 'week_floor' && !reverted.has(p.id)).map((floor) => {
    const removed = new Set(floor.changes.filter((c) => c.action === 'remove').map((c) => c.plannedSessionId));
    return { floor, removed, still: sessions.filter((s) => removed.has(s.id) && s.status === 'skipped' && s.lock?.proposalId === floor.id) };
  });
}

/** Every training the user let lapse that way and that still is out of the plan, also after the week was planned again. */
export function lapsedByFloor(planChangeLog: readonly PlanChangeProposal[], sessions: readonly PlannedSession[]): PlannedSession[] {
  return lapses(planChangeLog, sessions).flatMap((l) => l.still);
}

/**
 * The same trainings, only while the week still holds what matters most. Once an accepted Week opnieuw plannen put back
 * or replaced one of them, the week is an ordinary one, also when another lapsed on a day that was already past.
 */
export function floorLapsed(planChangeLog: readonly PlanChangeProposal[], sessions: readonly PlannedSession[]): PlannedSession[] {
  const at = (p: PlanChangeProposal) => p.resolvedAt ?? p.createdAt;
  return lapses(planChangeLog, sessions).flatMap(({ floor, removed, still }) => {
    const out = new Set(still.map((s) => s.id));
    // Undo of that proposal is not in the log, but it gives every row its lock back.
    const replanned = acceptedOf(planChangeLog).some((p) => isWeekReplan(p) && at(p) >= at(floor)
      && p.changes.some((c) => !!c.plannedSessionId && removed.has(c.plannedSessionId) && !out.has(c.plannedSessionId)));
    return replanned ? [] : still;
  });
}

/** The Mondays of those weeks. */
export function floorWeeks(planChangeLog: readonly PlanChangeProposal[], sessions: readonly PlannedSession[]): ReadonlySet<string> {
  return new Set(floorLapsed(planChangeLog, sessions).map((s) => mondayOfWeek(s.scheduledDate)));
}

/** Which of this week and the next are still open for more training. */
export function openWeeks(floors: ReadonlySet<string>, today: string): CommittedWeeks {
  return committedWeeksOf(committedWeekStartDates(today).filter((w) => !floors.has(w)), today);
}

/** Whatever asks for more training stays silent in such a week. */
export function isFloorWeek(date: string, planChangeLog: readonly PlanChangeProposal[], sessions: readonly PlannedSession[]): boolean {
  return floorWeeks(planChangeLog, sessions).has(mondayOfWeek(date));
}
