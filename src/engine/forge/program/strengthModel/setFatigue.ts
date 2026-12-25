import { isWorkSet } from '../../session/workSets';
import { median } from '../../../../utils/stats';
import { DEFAULT_RIR, type SessionInput } from './sessionAnalysis';
import { estimateSet, type LoadContext } from './setEstimate';

/**
 * Fatigue within a training: every earlier working set costs the next one this share of the strength. With 3% the
 * model gives 47.5, 45, 42.5 and 42.5 kg for four sets of 11 to 13 reps with 2 in reserve, a usual descending series.
 * It is a choice of this file and uncertain; with "Leren per oefening" it is only the starting value.
 */
export const FATIGUE_PER_SET = 0.03;
// Learned per exercise: the median drop in estimated strength from one working set to the next, pulled toward the 3%
// while there are few pairs, (n x measured + k x 3%) / (n + k), and kept between 1% and 12%.
const FATIGUE_SHRINK_PAIRS = 8;
// For your own drop over all exercises: about three trainings of pairs before it weighs as much as the 3%.
const OWN_SHRINK_PAIRS = 24;
export const FATIGUE_MIN = 0.01;
export const FATIGUE_MAX = 0.12;
/**
 * After a hard top set (0 or 1 in reserve, or to failure) followed by a set that asks more reserve, the next set
 * loses this much more on top of the drop per set. The loss of reps is larger after sets to failure and with heavy
 * loads (Willardson and colleagues, moderate evidence); the 6% is a choice of this file. Per exercise it is learned
 * from your own sets (`learnAfterHard`).
 */
export const HARD_SET_EXTRA = 0.06;
export const HARD_SET_MAX_RIR = 1;
const HARD_EXTRA_MAX = 0.15;

export interface LearnedFatigue {
  /** The share of strength lost from one working set to the next. */
  perSet: number;
  /** How many pairs of sets it is made of. */
  pairs: number;
}

// The pairs of measured working sets of a training, in order: the drop in estimated strength from one to the next,
// and whether the first was a hard top set before a back-off set. Sets without an estimate, warm-up sets and sets far
// from failure (half weight, too uncertain) end a pair. With equal working sets only pairs at the same weight count,
// because the sets are then really the same task; with falling sets all pairs do.
function setPairs(sessions: SessionInput[], ctx: LoadContext, equalSets: boolean): { drop: number; afterHard: boolean }[] {
  const out: { drop: number; afterHard: boolean }[] = [];
  for (const session of sessions) {
    let prev: { strengthKg: number; weightKg: number; rir: number } | undefined;
    for (const set of session.sets) {
      // A warm-up set breaks a pair, and so does a set whose RIR was not filled in (rirAssumed): its RIR is the
      // target and its reps may be the prediction itself, so counting it would learn the guess of the model back.
      // So does a set of a superset, because the other exercise and another rest came in between.
      if (!isWorkSet(set) || set.rirAssumed || set.superset !== undefined) {
        prev = undefined;
        continue;
      }
      const e = estimateSet(set, ctx);
      const current = e && e.weight >= 1 ? { strengthKg: e.strengthKg, weightKg: set.weightKg ?? 0, rir: set.rir! } : undefined;
      if (prev && current && (!equalSets || prev.weightKg === current.weightKg)) {
        out.push({ drop: 1 - current.strengthKg / prev.strengthKg, afterHard: isHardPair({ rir: prev.rir }, { rir: current.rir }) });
      }
      prev = current;
    }
  }
  return out;
}

// A pair after a hard top set has a larger drop of its own (`learnAfterHard`) and does not count here.
const dropsOf = (sessions: SessionInput[], ctx: LoadContext, equalSets: boolean): number[] => setPairs(sessions, ctx, equalSets).filter((p) => !p.afterHard).map((p) => p.drop);

const pulled = (drops: number[], start: number, startPairs: number): number =>
  Math.min(FATIGUE_MAX, Math.max(FATIGUE_MIN, (drops.length * median(drops) + startPairs * start) / (drops.length + startPairs)));

/** `start` is where an exercise with few pairs begins: your own drop over all exercises (`ownFatigue`), else the 3%. */
export function learnFatigue(sessions: SessionInput[], ctx: LoadContext, equalSets: boolean, start = FATIGUE_PER_SET): LearnedFatigue {
  const drops = dropsOf(sessions, ctx, equalSets);
  return { perSet: drops.length === 0 ? start : pulled(drops, start, FATIGUE_SHRINK_PAIRS), pairs: drops.length };
}

/**
 * Your own drop per set over all exercises together, pulled toward the 3% while there is little to go by. Lifters
 * differ more from each other than one lifter's exercises do, so this is a better start for an exercise with few
 * pairs than the same number for everybody.
 */
export function ownFatigue(exercises: readonly { sessions: SessionInput[]; ctx: LoadContext }[], equalSets: boolean): LearnedFatigue {
  const drops = exercises.flatMap((e) => dropsOf(e.sessions, e.ctx, equalSets));
  return { perSet: drops.length === 0 ? FATIGUE_PER_SET : pulled(drops, FATIGUE_PER_SET, OWN_SHRINK_PAIRS), pairs: drops.length };
}

/** What a set asks: the reps in reserve, or to failure (0 in reserve). */
export interface SetAim {
  rir?: number;
  failure?: boolean;
}

const aimRir = (a: SetAim | undefined): number => (a?.failure ? 0 : (a?.rir ?? DEFAULT_RIR));

/**
 * A hard top set before a back-off set: 0 or 1 in reserve (or to failure), and the next set asks more reserve. Sets
 * that all ask the same are no top set.
 */
export function isHardPair(a: SetAim | undefined, b: SetAim | undefined): boolean {
  if (!a || !b) return false;
  return aimRir(a) <= HARD_SET_MAX_RIR && aimRir(b) > aimRir(a);
}

/**
 * The share of the strength that is left at work set `to`, counted from work set `from`: every earlier set costs
 * `perSet`, and the step from a hard top set to a back-off set `afterHard` more.
 */
export function fatigueFactor(aims: (SetAim | undefined)[], from: number, to: number, perSet: number, afterHard = HARD_SET_EXTRA): number {
  let f = 1;
  for (let j = from; j < to; j++) f *= Math.max(0, 1 - perSet - (isHardPair(aims[j], aims[j + 1]) ? afterHard : 0));
  return f;
}

export interface LearnedAfterHard {
  /** The extra share lost after a hard top set, on top of the drop per set. */
  extra: number;
  pairs: number;
}

/**
 * The extra drop after a hard top set, from your own sets: the median drop from top set to back-off set minus the
 * drop per set, pulled toward the 6% while there are few pairs, between 0 and 15%. Only sets with a RIR you filled in
 * count (never rirAssumed), as in `learnFatigue`.
 */
export function learnAfterHard(sessions: SessionInput[], ctx: LoadContext, equalSets: boolean, perSet: number): LearnedAfterHard {
  const extras = setPairs(sessions, ctx, equalSets).filter((p) => p.afterHard).map((p) => p.drop - perSet);
  const n = extras.length;
  if (n === 0) return { extra: HARD_SET_EXTRA, pairs: 0 };
  const shrunk = (n * median(extras) + FATIGUE_SHRINK_PAIRS * HARD_SET_EXTRA) / (n + FATIGUE_SHRINK_PAIRS);
  return { extra: Math.min(HARD_EXTRA_MAX, Math.max(0, shrunk)), pairs: n };
}
