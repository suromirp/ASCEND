// The pack weight, the rest days and the soft start of a long trek, in one place, so that the goal screen, the
// explanation and the proposal give the same numbers. An existing goal never changes silently: tentPackProposal only
// gives a proposal.

import type { GoalMilestone, GoalMilestoneProgress, GoalRequirement, TrainingGoal } from '../../models/goals';
import type { MilestoneRequirement } from '../../models/objectives';
import type { SessionLog } from '../../models/training';
import { makeId } from '../../utils/id';
import { requirementAutoSatisfied } from '../forge/program/progression';
import { mainGoal } from './mainGoal';
import { kgLabel } from '../../utils/kg';

export const HUT_PACK_KG = 12;
export const TENT_PACK_KG = 14;

/** One text for the goal screen and the edit screen. */
export const PACK_WEIGHT_EXPLANATION =
  'Met tent, slaapzak, matje en eten voor twee tot vier dagen vertrek je met ongeveer 12,5 tot 14,5 kg. Tussen hutten, zonder tent en kookspullen, blijft het rond 12 kg.';

export function packWeightOf(requirements: GoalRequirement[]): number | undefined {
  return requirements.find((r) => r.kind === 'packWeight')?.target?.amount;
}

/**
 * Empty or 0 removes the pack weight. The id of the existing requirement stays, so that nothing that points at it
 * breaks.
 */
export function withPackWeight(goal: TrainingGoal, kg: number | undefined, now = new Date().toISOString()): TrainingGoal {
  const existing = goal.requirements.find((r) => r.kind === 'packWeight');
  const others = goal.requirements.filter((r) => r.kind !== 'packWeight');
  const requirements: GoalRequirement[] = kg !== undefined && kg > 0
    ? [...others, { id: existing?.id ?? makeId('req'), kind: 'packWeight', scope: 'SINGLE_EVENT', target: { amount: kg, unit: 'kg' } }]
    : others;
  return { ...goal, requirements, updatedAt: now };
}

/**
 * The pack weight the program is laid out for (Program.packTargetKg). Undefined when the goal has none; packLadder.ts
 * then works with the default for a tent.
 */
export function programPackTarget(goals: TrainingGoal[], milestones: GoalMilestone[]): number | undefined {
  const goal = programPackGoal(goals, milestones);
  const kg = goal ? packWeightOf(goal.requirements) : undefined;
  return kg !== undefined && Number.isFinite(kg) && kg > 0 ? kg : undefined;
}

export function programPackGoal(goals: TrainingGoal[], milestones: GoalMilestone[]): TrainingGoal | undefined {
  const withLadder = new Set(milestones.map((m) => m.goalId));
  return mainGoal(goals, withLadder, 'activeFirst');
}

export interface TentPackProposal {
  /** Always the same for a goal, so that "Liever niet" keeps counting. */
  id: string;
  goalId: string;
  fromKg: number;
  toKg: number;
}

/**
 * The proposal to go from the weight for huts to the one for a tent. Only for a main goal that stands exactly on the
 * default for huts: any other number is your own choice and is left alone.
 */
export function tentPackProposal(goals: TrainingGoal[], ladderGoalIds: ReadonlySet<string>): TentPackProposal | undefined {
  const goal = mainGoal(goals, ladderGoalIds, 'live');
  if (!goal) return undefined;
  const kg = packWeightOf(goal.requirements);
  if (kg !== HUT_PACK_KG) return undefined;
  return { id: `gr5-pack-tent:${goal.id}`, goalId: goal.id, fromKg: kg, toKg: TENT_PACK_KG };
}

export const PACK_MILESTONE_ID = 'ms_gr5_rugzaksessie';
const PACK_MILESTONE_KM = 15;

/** The title and the requirement of the pack milestone for this weight. */
export function packMilestone(kg: number): { title: string; requirement: MilestoneRequirement } {
  return { title: `Volle rugzaktocht: ${kgLabel(kg)}, ${PACK_MILESTONE_KM} km`, requirement: { kind: 'backpack', minWeightKg: kg, minKm: PACK_MILESTONE_KM } };
}

/**
 * A milestone that was reached under an earlier requirement stays reached. Without a stored row it counts as reached
 * as soon as a log meets the requirement, so a heavier requirement would silently undo it. Such a milestone gets a
 * row with the date of the first log that met the old one. Rows are only added, never changed: this history is
 * append-only.
 */
export function keepClearedMilestones(
  before: GoalMilestone[],
  after: GoalMilestone[],
  progress: GoalMilestoneProgress[],
  logs: SessionLog[],
  newId: () => string = () => makeId('progress'),
): GoalMilestoneProgress[] {
  const have = new Set(progress.map((p) => `${p.goalId}|${p.milestoneId}`));
  const next = new Map(after.map((m) => [`${m.goalId}|${m.id}`, m]));
  const rows: GoalMilestoneProgress[] = [];
  for (const old of before) {
    const key = `${old.goalId}|${old.id}`;
    const fresh = next.get(key);
    if (!fresh || have.has(key)) continue;
    if (!requirementAutoSatisfied(old.requirement, logs) || requirementAutoSatisfied(fresh.requirement, logs)) continue;
    const dates = logs.filter((l) => requirementAutoSatisfied(old.requirement, [l])).map((l) => l.completedDate).sort();
    const clearedDate = dates[0] ?? [...logs].map((l) => l.completedDate).sort().pop();
    if (!clearedDate) continue;
    rows.push({ id: newId(), goalId: old.goalId, milestoneId: old.id, clearedDate, note: 'Behaald met de eis van toen. Die is later aangepast.' });
  }
  return rows;
}

export interface PackMilestoneUpdate {
  milestone: GoalMilestone;
  /** Rows that keep a milestone reached, from keepClearedMilestones. */
  keep: GoalMilestoneProgress[];
}

/**
 * Keeps the pack milestone in step with the pack weight. Undefined when there is nothing to do: the milestone does
 * not exist, you turned it into something other than a pack requirement, or it is right already.
 */
export function packMilestoneUpdate(
  milestones: GoalMilestone[],
  progress: GoalMilestoneProgress[],
  logs: SessionLog[],
  goalId: string,
  packKg: number,
  newId?: () => string,
): PackMilestoneUpdate | undefined {
  const current = milestones.find((m) => m.goalId === goalId && m.id === PACK_MILESTONE_ID);
  if (!current || current.requirement.kind !== 'backpack') return undefined;
  const wanted = packMilestone(packKg);
  if (current.requirement.minWeightKg === packKg && current.title === wanted.title) return undefined;
  const milestone: GoalMilestone = { ...current, title: wanted.title, requirement: wanted.requirement };
  return { milestone, keep: keepClearedMilestones([current], [milestone], progress.filter((p) => p.goalId === goalId), logs, newId) };
}
