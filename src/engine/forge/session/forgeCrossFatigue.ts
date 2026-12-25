// Fatigue between exercises: hard work sets for the same muscles earlier in the training. Your history already holds
// that fatigue for your usual order, so only the difference with what you normally did counts. More hard sets before
// it than normal makes the first set a little lighter, never heavier. All of it is a reading; the log never changes.

import type { Exercise } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import type { SetLog } from '../../../models/sessionMeasures';
import { median } from '../../../utils/stats';
import { formatNumberNL } from '../../../utils/number';
import { confirmedAssumed, confirmedRir, leftTargetAnswers } from './assumedSets';
import { REPS_ROOM } from '../program/prescriptionCheck';
import { exerciseKey } from '../program/strengthHistory';
import { analyseSessions, DEFAULT_RIR, type SessionInput } from '../program/strengthModel/sessionAnalysis';
import { estimateSet, expectedReps, type LoadContext } from '../program/strengthModel/setEstimate';
import type { Candidate } from '../program/strengthWeights';
import { isWorkSet } from './workSets';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { hasMuscles, muscleShare } from './muscleShare';
import { tiredByPartner } from './supersetFatigue';

// The numbers below are guesses, not measured. `prescriptionCheck.ts` compares prescription and result and can test
// them.

// A hard set has at most this many reps left (0 is to failure).
const CROSS_HARD_MAX_RIR = 3;
/** The loss per hard set above normal, as a start value until your own trainings teach it. */
export const CROSS_PER_SET = 0.02;
/** The upper limit for the learned loss per set; the lower limit is 0. */
export const CROSS_PER_SET_MAX = 0.05;
/** The most that is taken off your strength in total. */
export const CROSS_MAX_TOTAL = 0.1;
// Learning needs this many trainings with a measured first set, with at least two different numbers of sets before
// it.
const CROSS_LEARN_MIN = 6;
// Pulls the learned value to the start value while there is little data: (n x measured + k x 2%) / (n + k).
const CROSS_SHRINK = 8;
// Normal is the median of the last trainings with a known number, at most the window and at least the minimum.
const CROSS_NORMAL_WINDOW = 6;
const CROSS_NORMAL_MIN = 3;
// Forge only adjusts from this many hard sets above normal.
const CROSS_MIN_EXTRA = 1;

/**
 * The hard work sets of one exercise in a log. A set counts by the RIR you chose, or by the target when it was
 * confirmed (only with `confirmOn`) or when you changed it and left the target (`leftOn`). Undefined when one work
 * set cannot be known: no RIR, or assumed and not confirmed. It is never guessed.
 */
export function hardSetsLogged(sets: SetLog[], confirmOn: boolean, leftOn = false): number | undefined {
  let n = 0;
  for (const [i, s] of sets.entries()) {
    // A hold (seconds) is not a hard set and counts as 0.
    if (!isWorkSet(s) || !(s.reps > 0) || s.seconds !== undefined) continue;
    if (typeof s.rir !== 'number' || !Number.isFinite(s.rir)) return undefined;
    if (!s.rirAssumed || (leftOn && leftTargetAnswers(s))) {
      if (s.rir <= CROSS_HARD_MAX_RIR) n++;
      continue;
    }
    if (!confirmOn || !confirmedAssumed(s, sets.slice(i + 1).find(isWorkSet), {})) return undefined;
    if (confirmedRir(s, undefined) <= CROSS_HARD_MAX_RIR) n++;
  }
  return n;
}

export function hardPlanned(rows: readonly { kind: string; target: { rir?: number; failure?: boolean; timedSec?: number } }[]): number {
  return rows.filter((r) => r.kind === 'work' && r.target.timedSec === undefined && (!!r.target.failure || (r.target.rir ?? DEFAULT_RIR) <= CROSS_HARD_MAX_RIR)).length;
}

/**
 * Today and normal must count hard sets in the same way. The prescription says how many sets there are, not how hard
 * you really do them. If you always logged RIR 4 here or often removed a set, today counts what you logged the last
 * times (the median), at most the number of the prescription. Without a known history the prescription counts.
 */
export function expectedHard(planned: number, logged: readonly (number | undefined)[]): number {
  const known = logged.filter((c): c is number => typeof c === 'number' && Number.isFinite(c)).slice(-CROSS_NORMAL_WINDOW);
  return known.length === 0 ? planned : Math.min(planned, median(known));
}

export interface EarlierWork {
  exercise?: Exercise;
  // Undefined when it cannot be known, see `hardSetsLogged`.
  hard: number | undefined;
}

/**
 * The hard work sets earlier in the training for the muscles of this exercise. Undefined without muscle data, or when
 * an earlier exercise on the same muscles has an unknown number.
 */
export function setsBefore(exercise: Exercise | undefined, earlier: readonly EarlierWork[]): number | undefined {
  if (!hasMuscles(exercise)) return undefined;
  let n = 0;
  for (const e of earlier) {
    const share = muscleShare(e.exercise, exercise);
    if (share === 0) continue;
    if (e.hard === undefined) return undefined;
    n += share * e.hard;
  }
  return n;
}

/**
 * Per log id and per exercise key: the hard sets before it, in the order of the log. An exercise that is in a log
 * twice counts at its first place.
 */
export type CrossHistory = Map<string, Map<string, number | undefined>>;

export function crossHistory(logs: readonly SessionLog[], confirmOn: boolean, leftOn = false): CrossHistory {
  const out: CrossHistory = new Map();
  for (const log of logs) {
    const effective = effectiveStrengthData(log);
    const data = Array.isArray(effective) ? effective : [];
    if (data.length === 0) continue;
    const earlier: EarlierWork[] = [];
    const per = new Map<string, number | undefined>();
    for (const entry of data) {
      const sets = Array.isArray(entry?.sets) ? entry.sets : [];
      if (!sets.some(isWorkSet)) continue;
      const { key, exercise } = exerciseKey(entry.exerciseId, entry.exerciseName);
      // In a superset for the same muscles only a part of the sets in front came before the first set, so it is unknown.
      if (!per.has(key)) per.set(key, sets.some((x) => tiredByPartner(log, exercise, x)) ? undefined : setsBefore(exercise, earlier));
      earlier.push({ exercise, hard: hardSetsLogged(sets, confirmOn, leftOn) });
    }
    out.set(log.id, per);
  }
  return out;
}

/** The median of the last trainings with a known number; undefined when there are too few. */
export function normalBefore(counts: readonly (number | undefined)[]): number | undefined {
  const known = counts.filter((c): c is number => typeof c === 'number' && Number.isFinite(c)).slice(-CROSS_NORMAL_WINDOW);
  return known.length >= CROSS_NORMAL_MIN ? median(known) : undefined;
}

export interface CrossPoint {
  // The hard sets before it in that training.
  before: number;
  // How far the first work set came out below the smoothed strength before that training (0.04 is 4%).
  drop: number;
}

/**
 * One point per training with a known number before it, from the first work set, and only with a RIR you chose
 * yourself. A training on tired legs is left out, because that difference comes from something else.
 */
export function crossPoints(sessions: readonly (SessionInput & { before?: number })[], ctx: LoadContext): CrossPoint[] {
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  const plain: LoadContext = { ...ctx, confirm: undefined };
  const points = analyseSessions(sorted, plain);
  const out: CrossPoint[] = [];
  let smoothed: number | undefined;
  for (const [i, s] of sorted.entries()) {
    const first = s.sets.find(isWorkSet);
    if (s.before !== undefined && smoothed !== undefined && first && !first.rirAssumed && !s.legsTired && !s.partnerTired) {
      const e = estimateSet(first, plain);
      if (e && e.weight >= 1) out.push({ before: s.before, drop: 1 - e.strengthKg / smoothed });
    }
    if (points[i]?.smoothed !== undefined) smoothed = points[i].smoothed;
  }
  return out;
}

export interface LearnedCross {
  perSet: number;
  trainings: number;
}

/**
 * What one more hard set before it costs: the slope of the drop against the number of sets, so that a fixed offset
 * falls away.
 */
export function learnCross(points: readonly CrossPoint[]): LearnedCross {
  const n = points.length;
  const xs = points.map((p) => p.before);
  if (n < CROSS_LEARN_MIN || new Set(xs).size < 2) return { perSet: CROSS_PER_SET, trainings: n };
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = points.reduce((a, p) => a + p.drop, 0) / n;
  let cov = 0;
  let varX = 0;
  for (const p of points) {
    cov += (p.before - mx) * (p.drop - my);
    varX += (p.before - mx) ** 2;
  }
  const slope = cov / varX;
  const shrunk = (n * slope + CROSS_SHRINK * CROSS_PER_SET) / (n + CROSS_SHRINK);
  return { perSet: Math.min(CROSS_PER_SET_MAX, Math.max(0, shrunk)), trainings: n };
}

export interface CrossFatigue {
  today: number;
  normal: number;
  // Today minus normal, always above 0.
  extra: number;
  perSet: number;
  // The share of your strength that is left, between 0.9 and 1.
  factor: number;
}

/**
 * Only the difference with normal counts, only downward, and only from one whole hard set more, so that a half set or
 * a median between two trainings does nothing. Undefined means no adjustment.
 */
export function crossFatigue(today: number | undefined, normal: number | undefined, perSet: number): CrossFatigue | undefined {
  if (today === undefined || normal === undefined || !(perSet > 0)) return undefined;
  const extra = today - normal;
  if (!(extra >= CROSS_MIN_EXTRA - 1e-9)) return undefined;
  return { today, normal, extra, perSet, factor: 1 - Math.min(CROSS_MAX_TOTAL, extra * perSet) };
}

export interface FirstSet {
  weightKg: number;
  reps: number;
  target: { repsLow: number; repsHigh: number; rir?: number; failure?: boolean; open?: boolean; timedSec?: number };
}

/**
 * The first work set at a little less strength. If this weight still reaches the lower end, only the reps go down.
 * Otherwise it takes the heaviest lighter weight that reaches the lower end without going far above the range, and if
 * none fits, the lower end at this weight. Never heavier, and never more reps at the same weight. Nothing for a set
 * to failure, an open target or a hold.
 */
export function adjustFirstSet(set: FirstSet, strengthKg: number, factor: number, loadOf: (kg: number) => number | undefined, candidates: readonly Candidate[] | undefined): { weightKg: number; reps: number } | undefined {
  const t = set.target;
  if (t.failure || t.open || t.timedSec !== undefined || !(factor < 1)) return undefined;
  const rir = t.rir ?? DEFAULT_RIR;
  const load = loadOf(set.weightKg);
  if (load === undefined || !(load > 0)) return undefined;
  const strength = strengthKg * factor;
  const here = expectedReps(strength, load, rir);
  if (here >= t.repsLow) {
    const reps = Math.max(t.repsLow, Math.min(set.reps, here));
    return reps < set.reps ? { weightKg: set.weightKg, reps } : undefined;
  }
  const list = candidates ?? [];
  for (let j = list.length - 1; j >= 0; j--) {
    const c = list[j];
    if (c.loadKg >= load - 1e-9) continue;
    const reps = expectedReps(strength, c.loadKg, rir);
    if (reps < t.repsLow) continue;
    if (reps > t.repsHigh + REPS_ROOM) break;
    return { weightKg: c.externalKg, reps: Math.min(t.repsHigh, reps) };
  }
  return set.reps > t.repsLow ? { weightKg: set.weightKg, reps: t.repsLow } : undefined;
}

// A half counts too ("1,5"), because a helper muscle counts for half a set.
export function crossLine(c: CrossFatigue, change: { lighter: boolean; fewerReps: number }): string {
  const n = Math.round(c.extra * 2) / 2;
  const count = `${formatNumberNL(n, 1)} ${n <= 1 ? 'harde set' : 'harde sets'} meer`;
  const what = change.lighter ? 'iets lichter' : change.fewerReps === 1 ? 'een herhaling minder' : `${change.fewerReps} herhalingen minder`;
  return `${count} voor dezelfde spieren ervoor dan normaal, dus je eerste set ${what}.`;
}
