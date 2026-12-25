// Where you stand on a calisthenics ladder. A training is the last log of a day with work sets on it. The floor is
// `sets` sets of at least 5 reps or 10 seconds, the test is `sets` sets at the top; a set with a band or `clean: false`
// counts for neither. The current step is the heaviest one whose floor you reached in the latest training that reached
// any. Harder is proposed once the test is passed, lighter after three past trainings in a row below the floor of the
// heaviest step you tried last. Today is never a miss, but reaching that floor today cancels the proposal.

import { SKILL_FLOOR_REPS, SKILL_FLOOR_SECONDS, SKILL_LADDERS, LADDER_PLACE, skillLadderById, type SkillLadder, type SkillTest } from '../../data/skillLadders';
import { exerciseById } from '../../data/exercises';
import type { SessionLog } from '../../models/training';
import type { SetLog } from '../../models/sessionMeasures';
import { isWorkSet } from '../forge/session/workSets';
import { effectiveStrengthData } from '../forge/exercises/exerciseCorrection';

const MISSES_FOR_LIGHTER = 3;

export interface StepResult {
  /** At least one work set that counts for this step. */
  attempted: boolean;
  floorMet: boolean;
  passed: boolean;
}

export interface LadderProposal {
  kind: 'harder' | 'lighter';
  /** Counts from 1, like `Exercise.ladder.step`. */
  step: number;
  exerciseId: string;
}

export interface LadderState {
  ladderId: string;
  /** Counts from 1. Null when you reached no floor anywhere. */
  current: number | null;
  currentExerciseId: string | null;
  /** The latest training on the current step passed its test. */
  passed: boolean;
  proposal: LadderProposal | null;
  /** The day of the latest training on this ladder. */
  lastDate: string | null;
}

// Reps, or seconds for a hold. Undefined when the set does not count.
function setValue(set: SetLog, test: SkillTest): number | undefined {
  if (!set || typeof set !== 'object' || !isWorkSet(set)) return undefined;
  if (set.band !== undefined) return undefined;
  if (test.kind === 'hold') {
    return typeof set.seconds === 'number' && Number.isFinite(set.seconds) && set.seconds > 0 ? set.seconds : undefined;
  }
  if (typeof set.reps !== 'number' || !Number.isFinite(set.reps) || set.reps < 0) return undefined;
  if (test.addedKg !== undefined && !(typeof set.weightKg === 'number' && set.weightKg >= test.addedKg)) return undefined;
  return set.reps;
}

export function stepResult(sets: readonly SetLog[], test: SkillTest): StepResult {
  const floor = test.kind === 'hold' ? SKILL_FLOOR_SECONDS : SKILL_FLOOR_REPS;
  const top = test.kind === 'hold' ? test.seconds : test.reps;
  let attempted = false;
  let atFloor = 0;
  let atTop = 0;
  for (const set of sets) {
    const value = setValue(set, test);
    if (value === undefined) continue;
    attempted = true;
    if (set.clean === false) continue;
    if (value >= floor) atFloor += 1;
    if (value >= top) atTop += 1;
  }
  return { attempted, floorMet: atFloor >= test.sets, passed: atTop >= test.sets };
}

interface Training {
  date: string;
  // Per step (from 1), only the steps you tried.
  steps: Map<number, StepResult>;
}

const level = (t: Training): number | null => {
  let best: number | null = null;
  for (const [step, r] of t.steps) if (r.floorMet && (best === null || step > best)) best = step;
  return best;
};

const heaviestAttempted = (t: Training): number => Math.max(...t.steps.keys());

// Oldest first. A log with only warm-up sets, or a hold without seconds, does not count and does not push out an
// earlier log of that day.
function trainingsOn(ladder: SkillLadder, logs: readonly SessionLog[], today: string): Training[] {
  const stepOf = new Map(ladder.steps.map((s, i) => [s.exerciseId, i + 1]));
  const lastPerDay = new Map<string, { log: SessionLog; steps: Map<number, StepResult> }>();
  for (const log of logs) {
    const data = log ? effectiveStrengthData(log) : undefined;
    if (!log || typeof log.completedDate !== 'string' || log.completedDate > today || !Array.isArray(data)) continue;
    const byStep = new Map<number, SetLog[]>();
    for (const e of data) {
      const step = e ? stepOf.get(e.exerciseId) : undefined;
      if (step === undefined || !Array.isArray(e.sets)) continue;
      const up = addedStepAbove(ladder, step, e.exerciseId);
      for (const set of e.sets) {
        const at = up !== undefined && countsWithAdded(set, up.addedKg) ? up.step : step;
        byStep.set(at, [...(byStep.get(at) ?? []), set]);
      }
    }
    const steps = new Map<number, StepResult>();
    for (const [step, sets] of byStep) {
      const r = stepResult(sets, ladder.steps[step - 1].test);
      if (r.attempted) steps.set(step, r);
    }
    if (steps.size === 0) continue;
    const known = lastPerDay.get(log.completedDate);
    if (!known || later(log, known.log)) lastPerDay.set(log.completedDate, { log, steps });
  }
  const out: Training[] = [...lastPerDay.entries()].map(([date, v]) => ({ date, steps: v.steps }));
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// A set on Pull-Up or Dip with enough extra weight counts for the weighted step right above it. Only read that way,
// because an import such as "Weighted Pull-Up" is stored as `pull-up`; the log itself does not change.
function addedStepAbove(ladder: SkillLadder, step: number, exerciseId: string): { step: number; addedKg: number } | undefined {
  const next = ladder.steps[step];
  if (!next || next.test.kind !== 'reps' || next.test.addedKg === undefined) return undefined;
  if (exerciseById(exerciseId)?.resistance !== 'bodyweight') return undefined;
  return { step: step + 1, addedKg: next.test.addedKg };
}

function countsWithAdded(set: SetLog, addedKg: number): boolean {
  return !!set && typeof set === 'object' && set.band === undefined && typeof set.weightKg === 'number' && Number.isFinite(set.weightKg) && set.weightKg >= addedKg;
}

// By time, then by id, so that the order of the list does not matter.
function later(a: SessionLog, b: SessionLog): boolean {
  if (a.completedAt !== b.completedAt) return String(a.completedAt) > String(b.completedAt);
  return String(a.id) > String(b.id);
}

export function ladderState(ladder: SkillLadder, logs: readonly SessionLog[], today: string): LadderState {
  const trainings = trainingsOn(ladder, logs, today);
  const exerciseAt = (step: number | null) => (step === null ? null : ladder.steps[step - 1]?.exerciseId ?? null);
  const empty: LadderState = { ladderId: ladder.id, current: null, currentExerciseId: null, passed: false, proposal: null, lastDate: null };
  if (trainings.length === 0) return empty;

  let current: number | null = null;
  for (let i = trainings.length - 1; i >= 0 && current === null; i--) current = level(trainings[i]);
  let passed = false;
  if (current !== null) {
    for (let i = trainings.length - 1; i >= 0; i--) {
      const r = trainings[i].steps.get(current);
      if (r) {
        passed = r.passed;
        break;
      }
    }
  }

  let proposal: LadderProposal | null = null;
  if (passed && current !== null && current < ladder.steps.length) {
    proposal = { kind: 'harder', step: current + 1, exerciseId: exerciseAt(current + 1)! };
  } else {
    const past = trainings.filter((t) => t.date < today);
    const todays = trainings.find((t) => t.date === today);
    const recent = past.slice(-MISSES_FOR_LIGHTER);
    if (recent.length === MISSES_FOR_LIGHTER) {
      const step = heaviestAttempted(recent[recent.length - 1]);
      const missed = recent.every((t) => t.steps.has(step) && !t.steps.get(step)!.floorMet);
      const savedToday = todays !== undefined && (level(todays) ?? 0) >= step;
      if (missed && !savedToday && step > 1) proposal = { kind: 'lighter', step: step - 1, exerciseId: exerciseAt(step - 1)! };
    }
  }

  return { ladderId: ladder.id, current, currentExerciseId: exerciseAt(current), passed, proposal, lastDate: trainings[trainings.length - 1].date };
}

/** In the order of data/skillLadders.ts. */
export function ladderStates(logs: readonly SessionLog[], today: string, ladders: readonly SkillLadder[] = SKILL_LADDERS): LadderState[] {
  return ladders.map((l) => ladderState(l, logs, today));
}

/** Null for an exercise that is on no ladder. */
export function ladderStateFor(exerciseId: string, logs: readonly SessionLog[], today: string): LadderState | null {
  const place = LADDER_PLACE.get(exerciseId);
  const ladder = place ? skillLadderById(place.id) : undefined;
  return ladder ? ladderState(ladder, logs, today) : null;
}
