import type { SessionLog, SessionType } from '../../../models/training';
import type { MilestoneRequirement, MilestoneStatus, MilestoneActivityType } from '../../../models/objectives';
import type { GoalMilestone, GoalMilestoneProgress } from '../../../models/goals';
import { addDays } from '../../../utils/dates';

function matchesActivityType(logType: SessionType, activityType: MilestoneActivityType | MilestoneActivityType[]): boolean {
  return Array.isArray(activityType) ? activityType.includes(logType as MilestoneActivityType) : logType === activityType;
}

/**
 * Whether one log on its own satisfies a requirement. A 'manual' one never does: it needs a tap of the user on the
 * screen Ascend.
 */
export function logSatisfiesRequirement(log: SessionLog, requirement: MilestoneRequirement): boolean {
  switch (requirement.kind) {
    case 'duration':
      return matchesActivityType(log.type, requirement.activityType) && log.durationMinutes >= requirement.minMinutes;
    case 'elevation': {
      const gain = log.outdoorData?.elevationGainM ?? log.cardioData?.elevationGainM ?? 0;
      const loss = log.outdoorData?.elevationLossM ?? 0;
      return (
        (requirement.minMeters === undefined || gain >= requirement.minMeters) &&
        (requirement.minLossMeters === undefined || loss >= requirement.minLossMeters)
      );
    }
    case 'distance':
      return (log.outdoorData?.distanceKm ?? log.cardioData?.distanceKm ?? 0) >= requirement.minKm;
    case 'distanceAndElevation':
      return (
        (log.outdoorData?.distanceKm ?? 0) >= requirement.minKm &&
        (log.outdoorData?.elevationGainM ?? 0) >= requirement.minMeters &&
        (requirement.minLossMeters === undefined || (log.outdoorData?.elevationLossM ?? 0) >= requirement.minLossMeters)
      );
    case 'backpack':
      return (
        (log.outdoorData?.backpackWeightKg ?? 0) >= requirement.minWeightKg &&
        (requirement.minKm === undefined || (log.outdoorData?.distanceKm ?? 0) >= requirement.minKm)
      );
    case 'consecutiveDays':
      // Evaluated over all logs together, in hasConsecutiveTrainingDays.
      return false;
    case 'manual':
      return false;
  }
}

function hasConsecutiveTrainingDays(logs: SessionLog[], days: number): boolean {
  const dates = Array.from(new Set(logs.filter((l) => l.type !== 'recovery').map((l) => l.completedDate))).sort();
  let streak = 1;
  for (let i = 1; i < dates.length; i++) {
    if (addDays(dates[i - 1], 1) === dates[i]) {
      streak++;
      if (streak >= days) return true;
    } else {
      streak = 1;
    }
  }
  return days <= 1 && dates.length > 0;
}

// A milestone counts only when the session went as planned, without pain and with an effort in the expected range,
// and not on the numbers alone. The fields of the log stand in for that: the minimum variant is not the session as
// planned, feeling worse stands for pain, and an RPE of 9 or more for an effort that was too high.
function logQualifiesForMilestone(log: SessionLog, requirement: MilestoneRequirement): boolean {
  if (!logSatisfiesRequirement(log, requirement)) return false;
  if (log.variant === 'minimum') return false;
  if (log.subjectiveFeel === 'worse') return false;
  if (log.rpe !== undefined && log.rpe >= 9) return false;
  return true;
}

/** One log that qualifies is enough; consecutive days are read over all logs. */
export function requirementAutoSatisfied(requirement: MilestoneRequirement, logs: SessionLog[]): boolean {
  if (requirement.kind === 'consecutiveDays') return hasConsecutiveTrainingDays(logs, requirement.days);
  if (requirement.kind === 'manual') return false;
  return logs.some((log) => logQualifiesForMilestone(log, requirement));
}

export interface MilestoneView {
  definition: GoalMilestone;
  status: MilestoneStatus;
  clearedDate?: string;
}

export interface GoalProgress {
  goalId: string;
  goalName: string;
  milestones: MilestoneView[];
  completedCount: number;
  totalCount: number;
  readinessPct: number;
  currentMilestone?: MilestoneView;
}

/**
 * Every milestone of a goal with its status, from the stored progress rows (never changed) and from what the logs
 * already satisfy, so an imported log also reaches a milestone without a tap of the user.
 */
export function computeGoalProgress(
  goalId: string,
  goalName: string,
  milestones: GoalMilestone[],
  progressRows: GoalMilestoneProgress[],
  logs: SessionLog[],
): GoalProgress {
  const clearedByRow = new Map(progressRows.filter((p) => p.goalId === goalId).map((p) => [p.milestoneId, p]));

  const views: MilestoneView[] = [...milestones]
    .sort((a, b) => a.order - b.order)
    .map((definition) => {
      const row = clearedByRow.get(definition.id);
      const cleared = !!row || requirementAutoSatisfied(definition.requirement, logs);
      return { definition, status: cleared ? ('completed' as const) : ('future' as const), clearedDate: row?.clearedDate };
    });

  // A milestone you reached stays reached, also when an earlier one is still open. The first open one is current, the
  // next open one upcoming.
  const open = views.map((m, i) => (m.status === 'completed' ? -1 : i)).filter((i) => i !== -1);
  if (open.length > 0) views[open[0]] = { ...views[open[0]], status: 'current' };
  if (open.length > 1) views[open[1]] = { ...views[open[1]], status: 'upcoming' };

  const completedCount = views.filter((m) => m.status === 'completed').length;
  const totalCount = views.length;

  return {
    goalId,
    goalName,
    milestones: views,
    completedCount,
    totalCount,
    readinessPct: totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100),
    currentMilestone: views.find((m) => m.status === 'current'),
  };
}
