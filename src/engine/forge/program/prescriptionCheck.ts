// "Raak": whether a proposal for a strength exercise was a good one for that day, the same test whoever made it. The
// strength of that day (the best work set, reps plus RIR) says how many reps to failure a load would have given. It
// is a hit when that number minus the RIR target lies in the range, with 1 rep of room. The deviation is in reps from
// the middle of the range: positive is too light, negative too heavy.

import type { ExercisePrescription, SessionLog } from '../../../models/training';

export type CheckOrigin = 'macrofactor' | 'forge';

export interface RepTarget {
  low: number;
  high: number;
  rir: number;
}

/**
 * How much room a hit has: the reps at the target RIR may lie this far outside the range, on both sides and for every
 * kind of check.
 */
export const REPS_ROOM = 1;

/**
 * Where a strength log came from, by who made its sets: MacroFactor (read in, or a log whose sets MacroFactor
 * replaced) or Forge itself (a log by hand in the app, also after MacroFactor took over only the duration). Anything
 * else (the watch) has no reps in reserve and does not count. After `restoreManual` the log is as it was, so the
 * origin is the first one again.
 */
export function logOrigin(log: Pick<SessionLog, 'source' | 'manualMeasured'>): CheckOrigin | undefined {
  const s = log.manualMeasured?.strength;
  if (s) {
    if ('strengthData' in s) return 'macrofactor';
    const was = s.tied?.source ?? log.source;
    return was === 'manual' ? 'forge' : was === 'macrofactor' ? 'macrofactor' : undefined;
  }
  if (log.source === 'macrofactor') return 'macrofactor';
  if (log.source === 'manual') return 'forge';
  return undefined;
}

/**
 * The range and RIR the template asks for this exercise, read as on the workout screen: the first set of a program
 * that is not to failure, else the "8-10" of the template with the RIR from its RPE.
 */
export function targetOfSlot(slot: Pick<ExercisePrescription, 'reps' | 'rpe' | 'setTargets'> | undefined): Partial<RepTarget> | undefined {
  if (!slot) return undefined;
  if (slot.setTargets && slot.setTargets.length > 0) {
    const first = slot.setTargets.find((t) => !t.failure);
    return first ? { low: first.repsLow, high: first.repsHigh, rir: first.rir } : undefined;
  }
  const text = slot.reps.toLowerCase();
  if (/\d+\s*(s|sec|seconden|seconds)\b/.test(text)) return undefined;
  const range = text.match(/(\d+)\s*(?:-|\u2013|tot|to)\s*(\d+)/);
  const one = text.match(/(\d+)/);
  const bounds = range ? [Number(range[1]), Number(range[2])] : one ? [Number(one[1]), Number(one[1])] : undefined;
  if (!bounds) return undefined;
  const rir = slot.rpe !== undefined ? Math.max(0, Math.min(5, 10 - slot.rpe)) : undefined;
  return { low: Math.min(...bounds), high: Math.max(...bounds), ...(rir !== undefined ? { rir } : {}) };
}

/**
 * Which work set of the training the target belongs to: the first set of the slot that is not to failure. Without
 * targets per set it is the first work set.
 */
export function targetIndexOf(slot: Pick<ExercisePrescription, 'setTargets'> | undefined): number {
  const targets = slot?.setTargets;
  if (!targets || targets.length === 0) return 0;
  const i = targets.findIndex((t) => !t.failure);
  return i < 0 ? 0 : i;
}

const middle = (t: RepTarget) => (t.low + t.high) / 2;

export interface SideCheck {
  hit: boolean;
  /** Reps from the middle of the range: positive too light, negative too heavy. */
  deviation: number;
}

function judge(repsAtTarget: number, target: RepTarget): SideCheck {
  return {
    hit: repsAtTarget >= target.low - REPS_ROOM - 1e-9 && repsAtTarget <= target.high + REPS_ROOM + 1e-9,
    deviation: repsAtTarget - middle(target),
  };
}

/**
 * A load against the strength of that day (kg): the reps to failure at that load are 30 times (strength over load
 * minus 1), the Epley the model uses. The one test for what you did and for what ASCEND proposed, so the same weight
 * gets the same verdict on both sides.
 */
export function checkProposal(strengthKg: number, loadKg: number, target: RepTarget, epleyDivisor = 30): SideCheck | undefined {
  if (!(strengthKg > 0) || !(loadKg > 0)) return undefined;
  return judge(epleyDivisor * (strengthKg / loadKg - 1) - target.rir, target);
}

/**
 * A set that was really made in Forge to a proposal: its own reps plus RIR are the measurement, without an estimate.
 */
export function checkDone(set: { reps: number; rir?: number }, target: RepTarget): SideCheck | undefined {
  if (set.rir === undefined || set.reps <= 0) return undefined;
  return judge(set.reps + set.rir - target.rir, target);
}

// A proposal is close when it lies within this share of the load that was used. Further away the test leans on the
// Epley conversion to another weight, its least certain part, so the close rows get a number of their own.
const NEAR_SHARE = 0.05;

export const isNear = (proposedLoadKg: number, doneLoadKg: number): boolean => doneLoadKg > 0 && Math.abs(proposedLoadKg - doneLoadKg) <= NEAR_SHARE * doneLoadKg + 1e-9;

export interface RowCheck {
  origin: CheckOrigin;
  target: RepTarget;
  /**
   * The target your side was tested against, only when it differs from `target` (without a spotter: the plan asked 0
   * in reserve, ASCEND prescribed 1). Absent: the same target for both.
   */
  didTarget?: RepTarget;
  /** What you did. */
  did: SideCheck;
  /** The proposal of ASCEND. `measured`: what happened in Forge itself, not an estimate. */
  ascend: SideCheck & { measured: boolean };
  /** The proposal lay within 5% of the load you used (`isNear`). Absent: not close, or unknown. */
  near?: boolean;
}

/**
 * `measured`: a training made in Forge that followed the proposal, so `done` is the measurement itself. Otherwise the
 * proposal is an estimate and needs a side of its own.
 */
export function checkRow(origin: CheckOrigin, target: RepTarget, done: SideCheck | undefined, proposal: SideCheck | undefined, measured = false, near = false): RowCheck | undefined {
  if (!done) return undefined;
  if (measured) return { origin, target, did: done, ascend: { ...done, measured: true }, ...(near ? { near: true } : {}) };
  if (!proposal) return undefined;
  return { origin, target, did: done, ascend: { ...proposal, measured: false }, ...(near ? { near: true } : {}) };
}

export interface Tally {
  hit: number;
  total: number;
  /** Average deviation in reps, undefined without rows. */
  meanDeviation?: number;
}

export interface CheckTotals {
  /** MacroFactor: what you did, and ASCEND afterwards for the same rows. */
  macrofactor: { did: Tally; ascend: Tally };
  /**
   * Forge: the proposals of ASCEND, measured; and the trainings made in Forge with another weight than proposed,
   * where both sides are estimates.
   */
  forge: { ascend: Tally; other: { did: Tally; ascend: Tally } };
  /**
   * Only the rows where the proposal lay within 5% of the load used and that are an estimate. A row measured in Forge
   * has no conversion to another weight, so it is not part of this.
   */
  near: { did: Tally; ascend: Tally };
}

function tally(sides: SideCheck[]): Tally {
  const hit = sides.filter((s) => s.hit).length;
  const mean = sides.length > 0 ? sides.reduce((n, s) => n + s.deviation, 0) / sides.length : undefined;
  return { hit, total: sides.length, ...(mean !== undefined ? { meanDeviation: Math.round(mean * 10) / 10 } : {}) };
}

export function totalsOf(rows: { date: string; check?: RowCheck }[], from?: string): CheckTotals {
  const checks = rows.filter((r) => r.check && (!from || r.date >= from)).map((r) => r.check!);
  const mf = checks.filter((c) => c.origin === 'macrofactor');
  const fg = checks.filter((c) => c.origin === 'forge' && c.ascend.measured);
  const other = checks.filter((c) => c.origin === 'forge' && !c.ascend.measured);
  const near = checks.filter((c) => c.near && !c.ascend.measured);
  return {
    near: { did: tally(near.map((c) => c.did)), ascend: tally(near.map((c) => c.ascend)) },
    macrofactor: { did: tally(mf.map((c) => c.did)), ascend: tally(mf.map((c) => c.ascend)) },
    forge: { ascend: tally(fg.map((c) => c.ascend)), other: { did: tally(other.map((c) => c.did)), ascend: tally(other.map((c) => c.ascend)) } },
  };
}

export interface CheckSummary {
  /** Everything there is, and the part since the start date. */
  all: CheckTotals;
  since: CheckTotals;
  from: string;
}

export function summariseChecks(rows: { date: string; check?: RowCheck }[], from: string): CheckSummary {
  return { all: totalsOf(rows), since: totalsOf(rows, from), from };
}

export const percent = (t: Tally): number | undefined => (t.total > 0 ? Math.round((100 * t.hit) / t.total) : undefined);
