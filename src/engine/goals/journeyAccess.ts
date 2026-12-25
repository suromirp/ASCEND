// The trek screens (Reisplanner, Paklijst, Etappes and Alleen onderweg) belong to a trek in huts or with a tent.
// Without such a goal there is no entrance and no search result, and a direct address falls back.

import type { GoalKindId, TrainingGoal } from '../../models/goals';
import { goalKindOf } from './goalLabels';
import { listedGoals } from './goalList';

export const isTrekKind = (kind: GoalKindId): boolean => kind === 'trek_hut' || kind === 'trek_tent';

/**
 * A main goal without a kind counts as a trek in huts; another goal without a kind has none. This is not
 * usesMilestoneReadiness (goalReadinessFor.ts), which chooses the calculation and says nothing about the trek
 * screens.
 */
export function effectiveGoalKind(goal: TrainingGoal, isMain: boolean): GoalKindId | undefined {
  return goalKindOf(goal) ?? (isMain ? 'trek_hut' : undefined);
}

// A paused trek stands still, so it does not count.
function liveTreks(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): TrainingGoal[] {
  return listedGoals(goals, ladderGoalIds, today)
    .filter(({ goal, isMain }) => {
      const kind = effectiveGoalKind(goal, isMain);
      return !!kind && isTrekKind(kind) && goal.status !== 'paused';
    })
    .map(({ goal }) => goal);
}

/** programAnchorDate is the date of any main goal and so proves no trek; this does. */
export function hasTrekGoal(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): boolean {
  return liveTreks(goals, ladderGoalIds, today).length > 0;
}

/** The active treks, the first to leave first. One that is underway counts too. */
export function activeTreks(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): (TrainingGoal & { status: 'active' })[] {
  return liveTreks(goals, ladderGoalIds, today)
    .flatMap((g) => (g.status === 'active' ? [g] : []))
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
}

/** The next active trek that still lies ahead, also when it is not your main goal. */
export function departingTrek(goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): (TrainingGoal & { status: 'active' }) | undefined {
  return activeTreks(goals, ladderGoalIds, today).find((g) => g.targetDate > today);
}

export const trekDepartureDate = (goals: readonly TrainingGoal[], ladderGoalIds: ReadonlySet<string>, today: string): string | undefined => departingTrek(goals, ladderGoalIds, today)?.targetDate;

// Settings that are only a link to a trek screen.
const JOURNEY_LINK_IDS: ReadonlySet<string> = new Set(['reisplanner', 'paklijst', 'kennisbank']);

export function isJourneyLink(settingId: string): boolean {
  return JOURNEY_LINK_IDS.has(settingId);
}

export function visibleInSearch<T extends { id: string }>(items: readonly T[], trekGoal: boolean): T[] {
  return trekGoal ? [...items] : items.filter((i) => !isJourneyLink(i.id));
}

export const NO_TREK_LINE = 'Dit scherm hoort bij een tocht. Zodra je een tocht als doel hebt, vind je het bij je doel op Ascend.';
