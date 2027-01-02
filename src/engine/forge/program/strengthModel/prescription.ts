import type { LegsTired } from '../legsTired';
import type { Exercise } from '../../../../models/exercise';
import type { WarmKind } from '../../session/warmup';
import { formatNumberNL } from '../../../../utils/number';
import { kgLabel } from '../../../../utils/kg';
import type { ResolvedStrengthSettings } from '../strengthSettings/strengthSettingsShape';
import type { SessionInput, RepRange } from './sessionAnalysis';
import type { WarmupSet } from './warmupSets';

export interface PlannedSet {
  /** As it is logged (help on an assisted machine is negative). */
  weightKg: number;
  repsLow: number;
  repsHigh: number;
  rir: number;
}

export type PrescriptionKind = 'tired' | 'two_under' | 'widened' | 'coarse_heavier' | 'capped' | 'pause' | 'used_top' | 'used_bottom' | 'up' | 'down' | 'same';

export interface Prescription {
  sets: PlannedSet[];
  warmups: WarmupSet[];
  kind: PrescriptionKind;
  /** One short sentence, plain words. */
  reason: string;
  // The reason names the reps of the first set (`targetReps`).
  repsNamed?: boolean;
  widened: boolean;
  /**
   * The share of strength each earlier working set costs the next: learned from this exercise, or the fixed 3%
   * (setting "Vermoeidheid per set").
   */
  fatiguePerSet: number;
  /** The extra share after a hard top set before a back-off set (`fatigueFactor`), learned or 6%. */
  fatigueAfterHard: number;
  /** The smoothed strength this is based on. */
  strengthKg: number;
  /** The range before any widening, and the reps in reserve. */
  range: RepRange;
  /** The reps the first set aims for when the weight stays the same: last time plus one. */
  targetReps: number;
  /** One step of the weights at the first set, to say "hooguit één stap verschil". */
  stepKg: number;
  /** The weight of the last training that this one was compared to. */
  lastWeightKg: number;
  /** A sentence to show before the reason, when the last weight was not one the gym can make. */
  notice?: string;
  /** The weights are the total of two dumbbells (the exercise is logged that way). */
  dumbbellTotal?: boolean;
  /**
   * "Forge rekent mee": last time the top of the range was reached with the reps in reserve asked, so the weight went
   * up by the smallest step there is. This is what it went up from and what you did then, for the line "2,5 kg erbij"
   * and for Terugzetten.
   */
  raised?: { fromKg: number; stepKg: number; reps: number; rir?: number };
}

export interface PrescribeInput {
  exercise?: Exercise;
  sessions: SessionInput[];
  /** The day the training is meant for (the week limit looks back from here). */
  date: string;
  bodyKg?: number;
  settings: ResolvedStrengthSettings;
  /** The legs are tired right now; the sentence says from what ("een bergtocht gisteren"). */
  tired?: LegsTired;
  /**
   * How much warm-up this exercise needs, given what was done before it in the same training (warmup.ts). Alone it is
   * the full build-up.
   */
  warm?: WarmKind;
  /**
   * The rep range and the reps in reserve of the plan (the template or the program). They win over what is derived
   * from the history, which is only the fallback. After a swap only `rir` is given: the range of the other exercise
   * is not its own.
   */
  plan?: { low?: number; high?: number; rir?: number };
  /**
   * A last weight the gym profile cannot make: do not refuse, take the nearest weight it can make and say so
   * (`notice`).
   */
  nearestOnMismatch?: boolean;
  /**
   * The day of the last strength training with any exercise before `date`. A pause for this exercise is only a break
   * from training when nothing was trained in between.
   */
  lastStrengthDate?: string;
  /**
   * A gentler return after more than ten days without strength training, which you agreed to (reentryForgeLighter):
   * the proposal starts with the same 5% less strength as after a long pause.
   */
  reentry?: boolean;
  /** Your own drop per set over all exercises (`setFatigue.ts#ownFatigue`), the start of what this exercise learns. */
  fatigueStart?: number;
}

const nl = (n: number) => formatNumberNL(n, 2);

/** With `dumbbellTotal` the weight is the total of two dumbbells and says so: "60 kg (2 x 30)". */
export function formatWeight(exercise: Exercise | undefined, weightKg: number, dumbbellTotal = false): string {
  if (exercise?.resistance === 'assisted_bodyweight') return weightKg === 0 ? 'geen hulp' : `hulp ${kgLabel(Math.abs(weightKg), 2)}`;
  if (weightKg === 0 && (exercise?.resistance === 'bodyweight' || exercise?.resistance === 'pack_or_vest')) return 'eigen gewicht';
  if (dumbbellTotal && exercise?.resistance === 'dumbbell' && !exercise.oneDumbbell && weightKg > 0) return `${kgLabel(weightKg, 2)} (2 x ${nl(weightKg / 2)})`;
  return kgLabel(weightKg, 2);
}

export function describePlannedSet(exercise: Exercise | undefined, set: PlannedSet, dumbbellTotal = false): string {
  const reps = set.repsLow === set.repsHigh ? `${set.repsLow}` : `${set.repsLow} tot ${set.repsHigh}`;
  return `${formatWeight(exercise, set.weightKg, dumbbellTotal)} x ${reps}, ${set.rir === 0 ? 'tot het uiterste' : `${set.rir} over`}`;
}

/**
 * The line of a step that "Forge rekent mee" made: "2,5 kg erbij, je haalde vorige keer 11 met 2 over." Without a RIR
 * you filled in it says only the reps.
 */
export function raisedText(raised: NonNullable<Prescription['raised']>, assisted = false): string {
  const step = kgLabel(raised.stepKg, 2);
  return `${assisted ? `${step} minder hulp` : `${step} erbij`}, je haalde vorige keer ${raised.reps}${raised.rir !== undefined ? ` met ${raised.rir} over` : ''}.`;
}
