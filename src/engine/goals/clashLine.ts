// Goals close together in at most two sentences, for the question on the screen of a goal: how little time there is,
// and all that "Volg het voorstel" does. The sum behind it is the message of each conflict (goalConflicts.ts). Pure.

import type { GoalPriority } from '../../models/goals';
import { runGoalText } from '../../text/runGoal';
import type { GoalConflict } from './goalConflicts';
import { PRIORITY_NAME } from './goalLabels';

export interface ClashGoal { name: string; priority: GoalPriority }

export function clashLine(conflicts: readonly GoalConflict[], goalOf: (goalId: string) => ClashGoal): string {
  const text = runGoalText.clash;
  const [first] = conflicts;
  if (!first) return '';
  // One goal can give way twice: the last one holds, as when the proposal is followed (goalConflicts.ts#applyResolution).
  const does = new Map<string, { to?: GoalPriority; taper?: number }>();
  for (const { goalId, resolution } of conflicts) {
    if (resolution.kind === 'lower_label') does.set(goalId, { to: resolution.to, taper: resolution.taperDays });
    else if (resolution.kind === 'shorten_taper') does.set(goalId, { ...does.get(goalId), taper: resolution.taperDays });
  }
  const gap = conflicts.length > 1 ? text.several : first.gapDays === 0 ? text.sameDay(first.neededDays) : text.gap(first.gapDays, first.neededDays);
  if (does.size > 0) {
    const parts = [...does].map(([id, { to, taper }]) => (to ? text.lower(goalOf(id).name, PRIORITY_NAME[to], taper) : text.taper(goalOf(id).name, taper ?? 0)));
    return `${gap} ${text.proposal(parts.join(text.and))}`;
  }
  const { name, priority } = goalOf(first.goalId);
  return `${gap} ${priority === 'verkenning' ? text.asTraining(name) : text.noFit}`;
}
