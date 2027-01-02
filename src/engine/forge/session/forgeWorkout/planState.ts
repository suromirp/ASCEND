import type { Exercise } from '../../../../models/exercise';
import type { Program } from '../../../../models/program';
import type { SessionLog, SessionTemplate } from '../../../../models/training';
import type { SoreSource } from '../../../body/legSoreness';
import type { LegEaseHow } from '../../../settings/legEaseSettings';
import { exerciseHistories, exerciseKey, fatigueStartOf, legsTiredAt, onOneBasis, type ExerciseHistory } from '../../program/strengthHistory';
import type { LegsTired } from '../../program/legsTired';
import { dumbbellTotalFor } from '../../program/strengthModel/readBasis';
import type { DoneBefore } from '../../program/strengthModel/warmupSets';
import { isCompound, newWarmState, noteWorked, type WarmState } from '../warmup';
import type { ResolvedStrengthSettings } from '../../program/strengthSettings/strengthSettingsShape';
import { CROSS_PER_SET, crossFatigue, expectedHard, hardSetsLogged, crossHistory, crossPoints, hardPlanned, learnCross, normalBefore, setsBefore, type CrossFatigue, type CrossHistory, type EarlierWork } from '../forgeCrossFatigue';
import { readSessionsLeftAsOwn } from '../assumedSets';
import type { LightPlan } from '../../program/lightWeek';
import type { Budget } from '../../muscles/muscleBudget';
import { effectiveStrengthData } from '../../exercises/exerciseCorrection';
import { loadMusclesOf } from '../../../../data/loadMuscles';
import { exerciseOf, type WorkoutRow, type WorkoutExercise } from './workoutRow';

export interface PlanContext {
  logs: SessionLog[];
  templates: SessionTemplate[];
  program?: Program | null;
  bodyKg?: number;
  settings: ResolvedStrengthSettings;
  // The day of the training.
  date: string;
  // The real day, when this training is done before the day it is planned. Only for the words.
  today?: string;
  // The setting "Kracht meerekenen". Off: the template only.
  modelOn: boolean;
  // Soreness you reported makes your legs tired too.
  sore?: SoreSource;
  // The short version you chose for this training (`shortVersion.ts`): how many work sets stay per slot.
  short?: Readonly<Record<string, number>>;
  // You chose "Lichter" for this training: more reserve and a set less for what loads the legs. `because` goes into
  // the line below.
  ease?: { how: LegEaseHow; because: string };
  // The saved weeks of a calmer restart you accepted. After a long time without strength training the proposal starts
  // lighter.
  reentryWeeks?: unknown;
  // Your own factor for the leg index, never below 1.
  legFactor?: number;
  // A light week: per exercise a share of the work sets, the same weight, and more reps in reserve.
  light?: LightPlan;
  // The build-up of a new block: per muscle the share of the full volume this week. Each exercise gets the share of
  // its main muscle, at least 1 set.
  ramp?: Budget;
  // Per prescription id how many sets the limit per training leaves during the build-up. Without it only the share
  // per muscle holds.
  rampSets?: Record<string, number>;
}

export interface PlanState {
  histories: Map<string, ExerciseHistory>;
  // Your own drop per set over all exercises, where a new exercise starts.
  fatigueStart?: number;
  tiredNow?: LegsTired;
  // What is warm in this training so far.
  warm: WarmState;
  // The compound exercises before this one and their heaviest work weight, for the warm-up of a top set.
  done: { exercise: Exercise; weightKg: number }[];
  // Fatigue between exercises: the hard work sets of the exercises before this one, and per log how many normally
  // came before. Absent without the setting or the model.
  before?: EarlierWork[];
  cross?: CrossHistory;
}

// The heaviest work weight earlier in this training on a shared main muscle, in the same pattern and in another one.
// This is for the warm-up, so it reads the fixed load division of `loadMuscles.ts` and not the growth weights.
export function doneBefore(state: PlanState, exercise: Exercise): DoneBefore | undefined {
  const mine = loadMusclesOf(exercise);
  const shared = state.done.filter((d) => {
    const theirs = loadMusclesOf(d.exercise);
    return theirs.primary.some((m) => mine.primary.includes(m) || mine.secondary.includes(m)) || mine.primary.some((m) => theirs.primary.includes(m));
  });
  if (shared.length === 0) return undefined;
  const same = shared.filter((d) => d.exercise.pattern === exercise.pattern).map((d) => d.weightKg);
  const other = shared.filter((d) => d.exercise.pattern !== exercise.pattern).map((d) => d.weightKg);
  return { ...(same.length > 0 ? { samePatternKg: Math.max(...same) } : {}), ...(other.length > 0 ? { otherPatternKg: Math.max(...other) } : {}) };
}

export function noteDone(state: PlanState, exercise: Exercise | undefined, rows: WorkoutRow[]): void {
  if (!exercise || !isCompound(exercise)) return;
  const kg = Math.max(0, ...rows.filter((r) => r.kind === 'work').map((r) => r.weightKg ?? r.target.weightKg ?? 0));
  if (kg > 0) state.done.push({ exercise, weightKg: kg });
}

export function planState(ctx: PlanContext): PlanState {
  const strengthLogs = ctx.logs.filter((l) => (effectiveStrengthData(l)?.length ?? 0) > 0);
  const deps = { logs: ctx.logs, templates: ctx.templates, program: ctx.program, bodyKg: ctx.bodyKg, ...(ctx.sore ? { sore: ctx.sore } : {}), ...(ctx.legFactor !== undefined ? { factor: ctx.legFactor } : {}), ...(ctx.today ? { today: ctx.today } : {}) };
  const histories = new Map(exerciseHistories(strengthLogs, ctx.templates, deps).map((h) => [h.key, onOneBasis(h, ctx.settings)]));
  const crossOn = ctx.modelOn && ctx.settings.crossFatigue;
  const fatigueStart = ctx.modelOn ? fatigueStartOf(histories.values(), ctx.settings, ctx.bodyKg, ctx.date) : undefined;
  return { histories, ...(fatigueStart !== undefined ? { fatigueStart } : {}), tiredNow: legsTiredAt(ctx.date, undefined, deps), warm: newWarmState(), done: [], ...(crossOn ? { before: [], cross: crossHistory(strengthLogs, ctx.settings.assumedCounts, ctx.settings.leftCounts) } : {}) };
}

/** The state for an exercise that is swapped: only the exercises before its place count as warm. */
export function planStateBefore(ctx: PlanContext, workout: WorkoutExercise[], slot: string): PlanState {
  const state = planState(ctx);
  for (const ex of workout) {
    if (ex.slot === slot) break;
    // The same rule as `planExercise`: a timed exercise and a hold return early there and do not count.
    if (!ex.timed && !ex.hold) {
      noteWorked(state.warm, exerciseOf(ex), ex.rows.some((r) => r.kind === 'warmup'), { name: ex.name, slot: ex.slot });
      noteDone(state, exerciseOf(ex), ex.rows);
      state.before?.push({ exercise: exerciseOf(ex), hard: expectedHard(hardPlanned(ex.rows), loggedHard(state.histories.get(exerciseKey(ex.exerciseId, ex.name).key), ctx)) });
    }
  }
  return state;
}

// The hard sets you logged at this exercise per training, newest last.
export function loggedHard(history: ExerciseHistory | undefined, ctx: PlanContext): (number | undefined)[] {
  return (history?.sessions ?? []).filter((s) => s.date < ctx.date).map((s) => hardSetsLogged(s.sets, ctx.settings.assumedCounts, ctx.settings.leftCounts));
}

// The hard sets before this exercise today against what normally came before it. Undefined adjusts nothing: off, too
// little data, or not more than normal.
export function crossFor(exercise: Exercise | undefined, key: string, history: ExerciseHistory, ctx: PlanContext, state: PlanState): CrossFatigue | undefined {
  if (!state.before || !state.cross) return undefined;
  const today = setsBefore(exercise, state.before);
  if (today === undefined) return undefined;
  const earlier = history.sessions.filter((s) => s.date < ctx.date).map((s) => ({ ...s, before: state.cross!.get(s.logId)?.get(key) }));
  const normal = normalBefore(earlier.map((s) => s.before));
  if (normal === undefined || today <= normal) return undefined;
  const dumbbellTotal = dumbbellTotalFor({ exercise, sessions: history.sessions, date: ctx.date, settings: ctx.settings });
  const perSet = ctx.settings.fatigue === 'learned' ? learnCross(crossPoints(readSessionsLeftAsOwn(earlier, ctx.settings.leftCounts), { exercise, bodyKg: ctx.bodyKg, maxToFailure: ctx.settings.estimateUpTo, dumbbellTotal })).perSet : CROSS_PER_SET;
  return crossFatigue(today, normal, perSet);
}
