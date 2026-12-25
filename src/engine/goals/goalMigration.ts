// Pure, so that storage/goals/goalMigration.ts and the import of an old backup
// (storage/integrations/backupNormalize.ts) use the same transforms. Without that, restoring an old export would
// silently lose the goal data. Takes plain parameters, because engine never imports from storage.

import type { Objective, MilestoneProgress } from '../../models/objectives';
import type { TrainingGoal, GoalRequirement, GoalMilestone, GoalMilestoneProgress } from '../../models/goals';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { makeId } from '../../utils/id';
import { RACE_NAMES } from './goalDraft';

/**
 * Old milestone id to stable id. The order follows data/defaultProgram.ts#buildObjective. A stable id never changes,
 * also not when the place or the requirement of its milestone does: stored GoalMilestoneProgress rows point at it,
 * and storage/goals/goalMilestoneSync.ts depends on that.
 */
export const LEGACY_MILESTONE_ID_MAP: Record<string, string> = {
  obj_gr5_m1: 'ms_gr5_easy_run_40min',
  obj_gr5_m2: 'ms_gr5_bergconditie_60min',
  obj_gr5_m3: 'ms_gr5_wandeling_15km',
  obj_gr5_m4: 'ms_gr5_twee_dagen',
  obj_gr5_m5: 'ms_gr5_dplus_300',
  obj_gr5_m6: 'ms_gr5_pack_licht_8kg',
  obj_gr5_m7: 'ms_gr5_dplus_500',
  obj_gr5_m8: 'ms_gr5_dplus_750',
  obj_gr5_m9: 'ms_gr5_dplus_1000_descent',
  obj_gr5_m10: 'ms_gr5_15km_1000dplus',
  obj_gr5_m11: 'ms_gr5_rugzaksessie',
  obj_gr5_m12: 'ms_gr5_weekend_simulatie',
  obj_gr5_m13: 'ms_gr5_klaar',
};

export interface MigratedGr5Data {
  goal: TrainingGoal;
  milestones: GoalMilestone[];
  progress: GoalMilestoneProgress[];
}

export function migrateGr5ObjectiveData(objective: Objective, legacyProgress: MilestoneProgress[]): MigratedGr5Data {
  const now = new Date().toISOString();
  // Without the discipline the endurance demand would never match any evidence, because a log always gives a key with
  // a discipline, and the goal would silently ask nothing.
  const requirements: TrainingGoal['requirements'] = objective.targetDistanceKm
    ? [{ id: makeId('req'), kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: objective.targetDistanceKm, unit: 'km' }, discipline: 'hiking' }]
    : [];

  const legacyGoal: TrainingGoal = objective.targetDate
    ? { id: objective.id, name: objective.name, requirements, createdAt: now, updatedAt: now, status: 'active', targetDate: objective.targetDate }
    : { id: objective.id, name: objective.name, requirements, createdAt: now, updatedAt: now, status: 'paused' };
  // The same conversion that every older stored goal gets, so that a second shape never exists.
  const goal = convertLegacyRouteGoal(legacyGoal) ?? legacyGoal;

  const milestones: GoalMilestone[] = objective.milestones.map((m) => ({
    id: LEGACY_MILESTONE_ID_MAP[m.id] ?? m.id,
    goalId: objective.id,
    order: m.order,
    title: m.title,
    requirement: m.requirement,
  }));

  const progress: GoalMilestoneProgress[] = legacyProgress
    .filter((p) => p.objectiveId === objective.id)
    .map((p) => ({
      id: p.id,
      goalId: p.objectiveId,
      milestoneId: LEGACY_MILESTONE_ID_MAP[p.milestoneId] ?? p.milestoneId,
      clearedDate: p.clearedDate,
      sourceSessionLogId: p.sourceSessionLogId,
      note: p.note,
    }));

  return { goal, milestones, progress };
}

const RACE_DISTANCE_KM: Record<'half' | 'full', number> = { half: 21.1, full: 42.2 };

export function buildMarathonGoal(
  marathonRaceType: 'half' | 'full' | undefined,
  marathonTargetDate: string | undefined,
  marathonTargetTimeMinutes: number | undefined,
): TrainingGoal | null {
  if (!marathonRaceType) return null;

  const now = new Date().toISOString();
  const requirements: TrainingGoal['requirements'] = [
    { id: makeId('req'), kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: RACE_DISTANCE_KM[marathonRaceType], unit: 'km' }, discipline: 'running' },
  ];
  if (marathonTargetTimeMinutes !== undefined) {
    requirements.push({ id: makeId('req'), kind: 'targetTime', scope: 'SINGLE_EVENT', target: { amount: marathonTargetTimeMinutes, unit: 'min' }, discipline: 'running' });
  }

  // The name follows the distance; `marathonSlot` is what keeps the goal recognisable.
  const name = marathonRaceType === 'half' ? RACE_NAMES.half : RACE_NAMES.marathon;
  return marathonTargetDate
    ? { id: makeId('goal'), name, marathonSlot: true, requirements, createdAt: now, updatedAt: now, status: 'active', targetDate: marathonTargetDate }
    : { id: makeId('goal'), name, marathonSlot: true, requirements, createdAt: now, updatedAt: now, status: 'paused' };
}

/**
 * The split of the default week as a real strategy, so that nobody sees an empty block for what they already do.
 * tpl_lower_b is left out, because it is not in the default week.
 */
export function buildDefaultStrengthProgramStrategy(asOf: string): StrengthProgramStrategy {
  const now = new Date().toISOString();
  return {
    id: makeId('strength'),
    // Sets and reps are kept in ASCEND unless you say that you log them in MacroFactor.
    source: 'manual',
    startDate: asOf,
    sessionsPerWeek: 3,
    splitType: 'upper_lower',
    sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'],
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}

// Goals stored before `execution` existed carry route totals without a word about days, which would compare a whole
// route with one training. A goal counts as a multi-day trip when it asks for days in a row, or when its totals are
// far beyond a single day. It gets an empty day count: ASCEND never guesses the number of days but asks for it.
// Returns null when there is nothing to convert, so running it again changes nothing.
const LEGACY_MULTI_DAY_HIKING_KM = 100;
const LEGACY_MULTI_DAY_ELEVATION_M = 5000;

export function convertLegacyRouteGoal(goal: TrainingGoal): TrainingGoal | null {
  if (goal.execution !== undefined) return null;
  const reqs = goal.requirements;
  if (reqs.some((r) => r.kind === 'eventDays')) return null;
  const isTotal = (r: GoalRequirement) => r.scope === 'TOTAL_EVENT' && r.target !== undefined;
  const distance = reqs.find((r) => r.kind === 'distance' && isTotal(r));
  const gain = reqs.find((r) => r.kind === 'elevationGain' && isTotal(r));
  const consecutive = reqs.find((r) => r.kind === 'consecutiveDays')?.target?.amount ?? 0;

  const multiDay =
    consecutive > 1 ||
    (distance?.discipline === 'hiking' && (distance.target?.amount ?? 0) >= LEGACY_MULTI_DAY_HIKING_KM) ||
    (gain?.target?.amount ?? 0) >= LEGACY_MULTI_DAY_ELEVATION_M;
  if (!multiDay || (!distance && !gain)) return null;

  const discipline = distance?.discipline || 'hiking';
  return {
    ...goal,
    execution: 'stages',
    requirements: [...reqs, { id: makeId('req'), kind: 'eventDays', scope: 'TOTAL_EVENT', discipline }],
  };
}
