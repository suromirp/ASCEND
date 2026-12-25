import type { TrainingGoal } from '../../models/goals';

/** What Akkoord does on a proposal for the goal time (TARGET-TIME). Only an existing target time changes. */
export function withTargetMinutes(goal: TrainingGoal, minutes: number, now: string): TrainingGoal {
  return {
    ...goal,
    requirements: goal.requirements.map((r) => (r.kind === 'targetTime' && r.target?.unit === 'min' ? { ...r, target: { ...r.target, amount: minutes } } : r)),
    // goalDetailsOf reads the details before the requirement, so they change along.
    ...(goal.details?.targetMinutes !== undefined ? { details: { ...goal.details, targetMinutes: minutes } } : {}),
    updatedAt: now,
  };
}
