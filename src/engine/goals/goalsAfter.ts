import type { TrainingGoal } from '../../models/goals';

/** The changed goals in their place and the new ones at the end, so a clash of two goals is about the one you add. */
export function goalsAfter(stored: readonly TrainingGoal[], changed: readonly TrainingGoal[] | undefined): TrainingGoal[] {
  return [...new Map([...stored, ...(changed ?? [])].map((g) => [g.id, g])).values()];
}

/**
 * The same goals as storage returns them once the change is stored, in the order of their ids. The planning reads races in
 * the order of the list, so a proposal that uses another order shows another plan than "Akkoord" makes.
 */
export function goalsAsStored(stored: readonly TrainingGoal[], changed: readonly TrainingGoal[] | undefined): TrainingGoal[] {
  return goalsAfter(stored, changed).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
