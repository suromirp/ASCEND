// "Afvinken telt als het doel": a work set you ticked without choosing a RIR (`SetLog.rirAssumed`) is called
// confirmed when it went as asked. This is a rule for reading, also for old logs; the log itself never changes.

import type { SetLog } from '../../../models/sessionMeasures';
import { isWorkSet } from './workSets';

// The thresholds below are guesses, not measured. `prescriptionCheck.ts` compares prescription and result and can
// test them.

// When the next work set of the same exercise falls this many reps short, the set before it was probably heavier than
// the target, so it counts as assumed again.
const CONFIRM_NEXT_SHORT_REPS = 2;
/** This many reps above the top of the range is a reason for doubt. */
export const DOUBT_OVER_TOP_REPS = 2;
/** For the first trainings of an exercise Forge asks after every work set. */
export const DOUBT_FIRST_TRAININGS = 3;
// Reps above the asked number count for half as real gain.
const EXTRA_REPS_SHARE = 0.5;
/**
 * On confirmed sets the top set must reach the top of the range this many trainings in a row before the weight goes
 * up, unless all work sets reached it.
 */
export const CONFIRMED_TOP_TRAININGS = 2;

const KG_EPS = 1e-6;

export interface ConfirmContext {
  // The lower end of the range of that day: stands in for the asked number in an old log without `repsAsked`.
  rangeLow?: number;
  // The load of a set with body weight and assistance counted in, so that "not lighter than asked" also holds on an
  // assisted machine, where a higher number is lighter. Without it the weight itself counts.
  loadOf?: (set: SetLog) => number | undefined;
}

/** What Forge put in the field, or the lower end of the range for an old log. */
export function askedReps(set: SetLog, rangeLow: number | undefined): number | undefined {
  // A set with its own RIR may also carry `repsAsked`, but that field is only there to judge the prediction. Here
  // such a set is read with the range.
  return set.rirAssumed ? (set.repsAsked ?? rangeLow) : rangeLow;
}

function lighterThan(set: SetLog, kg: number, ctx: ConfirmContext): boolean {
  const asked: SetLog = { ...set, weightKg: kg };
  const done = ctx.loadOf ? ctx.loadOf(set) : set.weightKg;
  const want = ctx.loadOf ? ctx.loadOf(asked) : kg;
  if (done === undefined || want === undefined) return true;
  return done < want - KG_EPS;
}

// Compares with what Forge last put in the row (`forgeKg`, also after "Lichter"), else with the prescription. An old
// log has neither and counts as not lighter.
function lighterThanAsked(set: SetLog, ctx: ConfirmContext): boolean {
  const kg = set.forgeKg ?? set.weightKgAsked;
  return kg !== undefined && lighterThan(set, kg, ctx);
}

/**
 * Whether the weight was below the prescription itself, because Forge lowered it during the training. A confirmed set
 * then does not prove that your strength held: it counts as a measurement, not as a lower limit. An old log without a
 * prescription gives false.
 */
export function belowPrescription(set: SetLog, ctx: ConfirmContext): boolean {
  return set.weightKgAsked !== undefined && lighterThan(set, set.weightKgAsked, ctx);
}

/**
 * A work set, ticked without an own RIR, not lighter than Forge asked, with at least the asked reps, and with a next
 * work set that did not fall 2 or more reps short.
 */
export function confirmedAssumed(set: SetLog, next: SetLog | undefined, ctx: ConfirmContext): boolean {
  if (!isWorkSet(set) || !set.rirAssumed || set.rir === undefined || set.reps <= 0) return false;
  const asked = askedReps(set, ctx.rangeLow);
  if (asked === undefined || set.reps < asked) return false;
  if (lighterThanAsked(set, ctx)) return false;
  if (next) {
    const nextAsked = askedReps(next, ctx.rangeLow);
    if (nextAsked !== undefined && next.reps <= nextAsked - CONFIRM_NEXT_SHORT_REPS) return false;
  }
  return true;
}

/** For the sets of one exercise in one training, in order. */
export function confirmedFlags(sets: SetLog[], ctx: ConfirmContext): boolean[] {
  return sets.map((s, i) => confirmedAssumed(s, sets.slice(i + 1).find(isWorkSet), ctx));
}

/**
 * The RIR a confirmed set counts with. Exactly the asked reps give the target. More reps lower it by half the
 * difference, rounded up (the mildest reading) and never below 0.
 */
export function confirmedRir(set: SetLog, rangeLow: number | undefined): number {
  const rir = set.rir ?? 0;
  const asked = askedReps(set, rangeLow) ?? set.reps;
  const extra = Math.max(0, set.reps - asked);
  return Math.max(0, Math.ceil(rir - EXTRA_REPS_SHARE * extra - 1e-9));
}

/**
 * A work set that you did change while leaving the target in the RIR circle, so the target counts as your answer:
 * fewer reps than asked, or a heavier weight than Forge last put in the row. A weight that Forge itself changed is
 * not your change. A set without `repsAsked` (an old or imported log) stays assumed and is never guessed. When
 * weight, reps and RIR are all Forge's own numbers the set is a confirmation (`confirmedAssumed`): it holds your
 * strength and is no new measurement.
 */
export function leftTargetAnswers(set: SetLog): boolean {
  if (!isWorkSet(set) || !set.rirAssumed || set.rir === undefined || set.reps <= 0) return false;
  if (set.seconds !== undefined || set.repsAsked === undefined) return false;
  // More reps than asked is left to `confirmedRir`, which has its own careful reading.
  if (set.reps > set.repsAsked) return false;
  if (set.reps < set.repsAsked) return true;
  const kg = set.forgeKg ?? set.weightKgAsked;
  // Lighter than asked with the same reps blocks the step up (`lighterThanAsked`) and is not an answer.
  return kg !== undefined && set.weightKg !== undefined && set.weightKg > kg + KG_EPS;
}

/**
 * The sets as the model reads them: an answered set loses `rirAssumed` in this copy and so counts as an own RIR.
 * Nothing is stored. Returns the same list when there is nothing to change.
 */
export function readLeftAsOwn(sets: SetLog[], on: boolean): SetLog[] {
  if (!on || !sets.some(leftTargetAnswers)) return sets;
  return sets.map((s) => {
    if (!leftTargetAnswers(s)) return s;
    const { rirAssumed: _assumed, ...own } = s;
    void _assumed;
    return own;
  });
}

export function readSessionsLeftAsOwn<S extends { sets: SetLog[] }>(sessions: S[], on: boolean): S[] {
  if (!on || !sessions.some((x) => x.sets.some(leftTargetAnswers))) return sessions;
  return sessions.map((x) => (x.sets.some(leftTargetAnswers) ? { ...x, sets: readLeftAsOwn(x.sets, true) } : x));
}
