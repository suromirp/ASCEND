// ASCEND — pure Objective/AppSettings -> goal-engine transforms
//
// Kept separate from storage/goalMigration.ts (which only orchestrates
// reading/writing IndexedDB) so the exact same transform can also be used
// by storage/backupNormalize.ts to correctly restore a pre-Phase-1 backup — without
// this, restoring an old export would silently lose GR5/marathon goal data
// migrated on the original device. Pure functions, no IndexedDB — matches
// the platform-agnostic-core boundary (Technical Architecture v0.3.1
// REVISED, Platform & Deployment Architecture).
//
// Deliberately takes plain parameters rather than AppSettings (which lives
// in storage/database.ts) — engine/ never imports from storage/.

import type { Objective, MilestoneProgress } from '../models/objectives';
import type { TrainingGoal, GoalRequirement, GoalMilestone, GoalMilestoneProgress } from '../models/goals';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import { makeId } from '../utils/id';
import { RACE_NAMES } from './goalDraft';

// One-time id remap (Technical Architecture v0.3.1 REVISED, Migration
// plan) — stable semantic ids. Order matches
// data/defaultProgram.ts#buildObjective()'s milestone order exactly
// (obj_gr5_m1..m13 as of the Fase 5 parallel-axes restructure — see that
// file's own comment). Only ms_gr5_pack_licht_8kg is a genuinely new id;
// every other stable id is reused unchanged from the original 12-milestone
// ladder (even where a milestone's own position/requirement shifted), on
// purpose — storage/goalMilestoneSync.ts's resync for already-migrated
// devices depends on these ids staying stable so existing
// GoalMilestoneProgress rows keep referencing a real milestone.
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
  // discipline: 'hiking' — GR5's distance demand is a long-distance trek,
  // matching AppDataContext#updateGoal's own upsert of this same
  // requirement kind. Without it, computeDemand's endurance_duration/
  // mechanical_tolerance keys would carry discipline: undefined, which can
  // never match any real evidence (extractEvidenceFromLog only ever
  // produces a discipline-specific key) — the Gap/Feasibility/Adaptive
  // Replanner pipeline would silently never engage with this demand at all.
  const requirements: TrainingGoal['requirements'] = objective.targetDistanceKm
    ? [{ id: makeId('req'), kind: 'distance', scope: 'TOTAL_EVENT', target: { amount: objective.targetDistanceKm, unit: 'km' }, discipline: 'hiking' }]
    : [];

  const legacyGoal: TrainingGoal = objective.targetDate
    ? { id: objective.id, name: objective.name, requirements, createdAt: now, updatedAt: now, status: 'active', targetDate: objective.targetDate }
    : { id: objective.id, name: objective.name, requirements, createdAt: now, updatedAt: now, status: 'paused' };
  // A multi-day trek from the start (goal-flow redesign, Fase 1) — same
  // conversion every older stored goal gets, never a second shape.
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

  // De naam volgt de afstand; de plek blijft herkenbaar aan marathonSlot.
  const name = marathonRaceType === 'half' ? RACE_NAMES.half : RACE_NAMES.marathon;
  return marathonTargetDate
    ? { id: makeId('goal'), name, marathonSlot: true, requirements, createdAt: now, updatedAt: now, status: 'active', targetDate: marathonTargetDate }
    : { id: makeId('goal'), name, marathonSlot: true, requirements, createdAt: now, updatedAt: now, status: 'paused' };
}

// One-time default (Strength Program Strategy Addendum v0.1, Phase 8) —
// reflects the CURRENT live static split (data/defaultProgram.ts) as a
// real, ASCEND-owned StrengthProgramStrategy from day one, rather than
// leaving every user (new or already-migrated) staring at "no block set
// up yet" for a split they're already actually running. tpl_lower_b is
// deliberately excluded — its own template comment already documents it
// as retired from the weekly rotation (replaced by the weekend hiking leg
// block), so including it here would misrepresent what's actually
// scheduled.
export function buildDefaultStrengthProgramStrategy(asOf: string): StrengthProgramStrategy {
  const now = new Date().toISOString();
  return {
    id: makeId('strength'),
    // Sets and reps in ASCEND until you say you log them in MacroFactor:
    // the source is also the one-tap switch (engine/strengthProgram.ts).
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

// --- Route profile conversion (goal-flow redesign, Fase 1) -----------------

// ASCEND_HEURISTIC(LEGACY-MULTI-DAY-DETECTION): goals stored before
// TrainingGoal.execution existed carry route totals (600 km, 30.000 m D+)
// with nothing saying they span many days — which is exactly what made
// demand.ts compare a whole route against one training. A stored goal is
// read as a multi-day trip when it already asks for back-to-back days, or
// when its route totals are far beyond anything done in a single day
// (>= 100 km hiking, or >= 5.000 m D+ in total). It becomes a trip in
// stages with an EMPTY day count: ASCEND never guesses the number of days,
// it asks for it (the goal card and wizard point this out) and until then
// compares nothing per day for these values. Returns null when the goal
// doesn't need converting — idempotent, a converted goal has execution set.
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
