// When a ticked work set stays below the range at the asked reps in reserve, this proposes a lighter weight for the
// sets still open. Nothing changes without a tap on "Lichter". It reckons as the model does: the strength of the set
// you did, less fatigue per later set, and the heaviest weight of the gym that still reaches the lower end. A weight
// that lands far above the range is never proposed: rather no proposal than a set of 21 reps.

import type { Exercise } from '../../../models/exercise';
import { exerciseOf, forgeWrites, workAims, type WorkoutExercise, type WorkoutRow } from './forgeWorkout/workoutRow';
import { MAX_ROW_REPS } from './forgeWorkout/tickRow';
import { hasStack } from '../exercises/machineWeights';
import { REPS_ROOM } from '../program/prescriptionCheck';
import { DEFAULT_RIR } from '../program/strengthModel/sessionAnalysis';
import { estimateSet, expectedReps, heaviestReaching } from '../program/strengthModel/setEstimate';
import { FATIGUE_PER_SET, fatigueFactor } from '../program/strengthModel/setFatigue';
import { formatWeight } from '../program/strengthModel/prescription';
import type { GymProfile } from '../program/strengthSettings/gymProfile';
import type { StackWeights, WorkSetsMode } from '../program/strengthSettings/strengthChoices';
import { formatNumberNL } from '../../../utils/number';
import { gymCandidates, loadFromExternal, type Candidate } from '../program/strengthWeights';

export interface AdjustContext {
  bodyKg?: number;
  profile: GymProfile;
  workSets: WorkSetsMode;
  // A set with more reps to failure than this does not count for the estimate.
  maxToFailure?: number;
  // The weights you used before on this exercise, for cables and machines.
  usedKg?: number[];
  // The setting "Gewichten van toestellen".
  stackWeights?: StackWeights;
  // `WorkoutExercise.fatiguePerSet` wins over this one.
  fatiguePerSet?: number;
}

interface AdjustItem {
  rowId: string;
  weightKg: number;
}

export interface Adjustment {
  fromRowId: string;
  items: AdjustItem[];
}

/** An assumed RIR is the target itself, so then the reps alone decide. */
export function tooHeavy(row: WorkoutRow): boolean {
  // A set with a band says nothing about the weight.
  if (row.kind !== 'work' || !row.done || row.rir === undefined || row.band !== undefined) return false;
  const t = row.target;
  if (t.timedSec !== undefined || t.rir === undefined || !row.reps || row.reps <= 0) return false;
  return row.reps + row.rir < t.repsLow + t.rir;
}

/**
 * The one place that builds the weights for the open sets after a ticked set. It includes the weight you really used,
 * also when the machine does not know it yet.
 */
export function rowCandidates(ex: WorkoutExercise, ctx: Pick<AdjustContext, 'profile' | 'bodyKg' | 'usedKg' | 'stackWeights'>, lastExternalKg: number, doneKg: number | undefined): Candidate[] | undefined {
  return gymCandidates(exerciseOf(ex), ctx.profile, { bodyKg: ctx.bodyKg, lastExternalKg, usedKg: [...(ex.usedKg ?? []), ...(ctx.usedKg ?? []), ...(doneKg !== undefined ? [doneKg] : [])], stackWeights: ctx.stackWeights, dumbbellTotal: ex.dumbbellTotal });
}

// The shared reckoning after a ticked set that was too heavy, so that "Lichter", the line that no weight fits and the
// line about a too large step always agree. Undefined when the set was not too heavy or the strength cannot be
// estimated.
interface RowState {
  index: number;
  exercise: Exercise | undefined;
  candidates: Candidate[];
  workIds: string[];
  // The strength left for a work set, less fatigue per set; with equal sets there is no fatigue.
  strengthAt: (r: WorkoutRow) => number;
}

function rowState(ex: WorkoutExercise, rowId: string, ctx: AdjustContext): RowState | undefined {
  const index = ex.rows.findIndex((r) => r.id === rowId);
  const row = ex.rows[index];
  if (!row || !tooHeavy(row) || row.weightKg === undefined) return undefined;
  const exercise = exerciseOf(ex);
  const est = estimateSet({ reps: row.reps!, weightKg: row.weightKg, rir: row.rir, kind: 'work', ...(row.band ? { band: row.band } : {}) }, { exercise, bodyKg: ctx.bodyKg, maxToFailure: ctx.maxToFailure, dumbbellTotal: ex.dumbbellTotal });
  if (!est) return undefined;
  const candidates = rowCandidates(ex, ctx, row.weightKg, row.weightKg);
  if (!candidates) return undefined;
  const fatigue = ex.fatiguePerSet ?? ctx.fatiguePerSet ?? FATIGUE_PER_SET;
  const workIds = ex.rows.filter((r) => r.kind === 'work').map((r) => r.id);
  const fromWork = workIds.indexOf(rowId);
  const aims = workAims(ex);
  const strengthAt = (r: WorkoutRow) => (ctx.workSets === 'equal' ? est.strengthKg : est.strengthKg * fatigueFactor(aims, fromWork, workIds.indexOf(r.id), fatigue, ex.fatigueAfterHard));
  return { index, exercise, candidates, workIds, strengthAt };
}

export function suggestLighter(ex: WorkoutExercise, rowId: string, ctx: AdjustContext): Adjustment | undefined {
  if (ex.timed) return undefined;
  const st = rowState(ex, rowId, ctx);
  if (!st) return undefined;
  const items: AdjustItem[] = [];
  for (const r of ex.rows.slice(st.index + 1)) {
    if (r.kind !== 'work' || r.done || r.edited || r.weightKg === undefined) continue;
    const rir = r.target.rir ?? DEFAULT_RIR;
    const now = loadFromExternal(st.exercise, r.weightKg, ctx.bodyKg, ex.dumbbellTotal);
    if (now === undefined) continue;
    const c = lighterPick(st.strengthAt(r), st.candidates, r.target, rir, now);
    if (c) items.push({ rowId: r.id, weightKg: c.externalKg });
  }
  return items.length > 0 ? { fromRowId: rowId, items } : undefined;
}

// How many reps above the lower end a lighter weight may ask for an open target.
export const OPEN_ROOM = 5;

export function lighterPick(strength: number, candidates: Candidate[], target: WorkoutRow['target'], rir: number, nowLoad: number): Candidate | undefined {
  const pick = heaviestReaching(candidates, strength, rir, target.repsLow);
  if (pick < 0) return undefined;
  const c = candidates[pick];
  if (c.loadKg >= nowLoad - 1e-9) return undefined;
  if (!target.failure && !target.open && expectedReps(strength, c.loadKg, rir) > target.repsHigh + REPS_ROOM) return undefined;
  // An open target ("11+") or a set to failure has no upper end, but a much lighter weight for 20 reps or more is not
  // a good set, and the estimate no longer holds there.
  if ((target.failure || target.open) && expectedReps(strength, c.loadKg, rir) > target.repsLow + OPEN_ROOM) return undefined;
  return c;
}

export interface NoFit {
  fromRowId: string;
  repsLow: number;
  repsHigh: number;
  // The lightest weight ASCEND knows of this machine, and what it is expected to give in the first set that does not
  // reach the range.
  lightestKg: number;
  expectedReps: number;
  // The first open set that does not fit. The line names it and goes away once you change that set yourself.
  rowId?: string;
  setNo?: number;
  weightKg?: number;
}

/**
 * After a set that was too heavy, on a cable or machine with a stack: for an open set even the lightest known weight
 * does not reach the lower end of the range. ASCEND cannot tell whether lighter weights exist, so the line asks you
 * to fill them in.
 */
export function suggestOwnWeights(ex: WorkoutExercise, rowId: string, ctx: AdjustContext): NoFit | undefined {
  if (ex.timed) return undefined;
  if (!hasStack(exerciseOf(ex))) return undefined;
  const st = rowState(ex, rowId, ctx);
  if (!st) return undefined;
  const lightest = st.candidates[0].loadKg;
  const lightestKg = st.candidates[0].externalKg;
  for (const r of ex.rows.slice(st.index + 1)) {
    if (r.kind !== 'work' || r.done || r.edited || r.weightKg === undefined) continue;
    const rir = r.target.rir ?? DEFAULT_RIR;
    const reps = expectedReps(st.strengthAt(r), lightest, rir);
    if (reps < r.target.repsLow) return { fromRowId: rowId, repsLow: r.target.repsLow, repsHigh: r.target.repsHigh, lightestKg, expectedReps: Math.max(0, reps), rowId: r.id, setNo: st.workIds.indexOf(r.id) + 1, weightKg: r.weightKg };
  }
  return undefined;
}

export function noFitText(fit: NoFit, hasList = false): string {
  const reps = fit.repsLow === fit.repsHigh ? `${fit.repsLow}` : `${fit.repsLow} tot ${fit.repsHigh}`;
  const tail = `${hasList ? 'aanpassen' : 'invullen'}?`;
  if (fit.setNo !== undefined) return `Set ${fit.setNo}: geen gewicht van dit toestel past bij ${reps} herhalingen. Gewichten van dit toestel ${tail}`;
  return `Geen gewicht van dit toestel past bij ${reps} herhalingen. Gewichten van dit toestel ${tail}`;
}

/**
 * False once you changed, ticked or removed the set. A line without a set comes from an old draft and stays until the
 * exercise is done.
 */
export function fitStillOpen(ex: WorkoutExercise, fit: { rowId?: string; weightKg?: number }): boolean {
  if (fit.rowId === undefined) return true;
  const r = ex.rows.find((x) => x.id === fit.rowId);
  return !!r && !r.done && !r.edited && (fit.weightKg === undefined || r.weightKg === fit.weightKg);
}

function withSet(text: string, setNo: number | undefined): string {
  return setNo === undefined ? text : `Set ${setNo}: ${text.charAt(0).toLowerCase()}${text.slice(1)}`;
}

/** The quiet line, without buttons, when nothing fits even after you filled in the weights. */
export function stillHeavyTip(fit: NoFit): string {
  const kg = formatNumberNL(fit.lightestKg, 2);
  if (fit.expectedReps <= 0) return withSet(`Ook ${kg} kg is nog te zwaar voor deze set.`, fit.setNo);
  return withSet(`Ook ${kg} kg is nog te zwaar, naar verwachting ${fit.expectedReps} ${fit.expectedReps === 1 ? 'herhaling' : 'herhalingen'}.`, fit.setNo);
}

export interface TooBigStep {
  fromRowId: string;
  // The next lighter weight that reaches the lower end, and what it is expected to give: far above the range.
  stepKg: number;
  expectedReps: number;
  rowId?: string;
  setNo?: number;
  weightKg?: number;
}

/**
 * For after you filled in the weights: `suggestLighter` proposes nothing because the next lighter weight lands far
 * above the range, while the lightest weight does reach the lower end. Only the first open set where this happens
 * counts.
 */
export function suggestTooBigStep(ex: WorkoutExercise, rowId: string, ctx: AdjustContext): TooBigStep | undefined {
  if (ex.timed) return undefined;
  if (suggestLighter(ex, rowId, ctx)) return undefined;
  const st = rowState(ex, rowId, ctx);
  if (!st) return undefined;
  for (const r of ex.rows.slice(st.index + 1)) {
    if (r.kind !== 'work' || r.done || r.edited || r.weightKg === undefined || r.target.failure) continue;
    const strength = st.strengthAt(r);
    const rir = r.target.rir ?? DEFAULT_RIR;
    const now = loadFromExternal(st.exercise, r.weightKg, ctx.bodyKg, ex.dumbbellTotal);
    if (now === undefined) continue;
    const pick = heaviestReaching(st.candidates, strength, rir, r.target.repsLow);
    if (pick < 0) continue;
    const c = st.candidates[pick];
    if (c.loadKg >= now - 1e-9) continue;
    const reps = expectedReps(strength, c.loadKg, rir);
    if (reps > r.target.repsHigh + REPS_ROOM) return { fromRowId: rowId, stepKg: c.externalKg, expectedReps: reps, rowId: r.id, setNo: st.workIds.indexOf(r.id) + 1, weightKg: r.weightKg };
  }
  return undefined;
}

export function tooBigStepTip(step: TooBigStep): string {
  const kg = formatNumberNL(step.stepKg, 2);
  // Far above every range the conversion is least certain, so the number would say nothing.
  if (step.expectedReps > 30) return withSet(`${kg} kg is een te grote stap: veel te veel herhalingen.`, step.setNo);
  return withSet(`${kg} kg is een te grote stap: naar verwachting ${step.expectedReps} ${step.expectedReps === 1 ? 'herhaling' : 'herhalingen'}.`, step.setNo);
}

export function adjustText(adj: Adjustment, exercise: Exercise | undefined): string {
  const assisted = exercise?.resistance === 'assisted_bodyweight';
  const plain = (kg: number) => (assisted ? formatWeight(exercise, kg) : formatNumberNL(kg, 2));
  const weights = [...new Set(adj.items.map((i) => plain(i.weightKg)))];
  const joined = weights.length === 1 ? weights[0] : `${weights.slice(0, -1).join(', ')} en ${weights[weights.length - 1]}`;
  const list = assisted ? joined : `${joined} kg`;
  return `Die set was zwaarder dan bedoeld. ${adj.items.length === 1 ? 'Volgende set' : 'Volgende sets'} ${list}?`;
}

/**
 * Only touches rows that are open and untouched. The weight is marked as Forge's (`forgeKg`): tick the set as it
 * stands and it is confirmed at that weight, as a measurement and not as a lower limit.
 */
export function applyLighter(ex: WorkoutExercise, adj: Adjustment): WorkoutExercise {
  const byId = new Map(adj.items.map((i) => [i.rowId, i.weightKg]));
  return {
    ...ex,
    rows: ex.rows.map((r) => {
      const kg = byId.get(r.id);
      if (kg === undefined || r.done || r.edited) return r;
      // An open set ("7+") has no upper end, so a typed number above it stays.
      const reps = r.reps === undefined || r.target.failure ? r.reps : r.target.open ? Math.min(MAX_ROW_REPS, Math.max(r.target.repsLow, r.reps)) : Math.min(MAX_ROW_REPS, Math.max(r.target.repsLow, Math.min(r.target.repsHigh, r.reps)));
      // Reps that had to move into the range are what Forge now asks.
      return forgeWrites(r, { weightKg: kg, forgeKg: kg, ...(reps !== undefined ? { reps } : {}), ...(reps !== r.reps && r.forgeReps !== undefined ? { forgeReps: reps } : {}) });
    }),
  };
}

/** What is left of a proposal after some rows were ticked or changed. */
export function stillOpen(ex: WorkoutExercise, adj: Adjustment): Adjustment | undefined {
  const items = adj.items.filter((i) => {
    const r = ex.rows.find((x) => x.id === i.rowId);
    return !!r && !r.done && !r.edited && r.weightKg !== i.weightKg;
  });
  return items.length > 0 ? { ...adj, items } : undefined;
}

/**
 * What to show under the exercise after you filled in the weights of a machine: a new proposal, or a quiet line, or
 * nothing.
 */
export type RefitResult = { lighter: Adjustment } | { tip: { text: string; rowId?: string; weightKg?: number } };
export function refitAfterFill(ex: WorkoutExercise, fit: NoFit, ctx: AdjustContext): RefitResult | undefined {
  const again = suggestLighter(ex, fit.fromRowId, ctx);
  if (again) return { lighter: again };
  const still = suggestOwnWeights(ex, fit.fromRowId, ctx);
  if (still) return { tip: { text: stillHeavyTip(still), rowId: still.rowId, weightKg: still.weightKg } };
  const big = suggestTooBigStep(ex, fit.fromRowId, ctx);
  if (big) return { tip: { text: tooBigStepTip(big), rowId: big.rowId, weightKg: big.weightKg } };
  return undefined;
}
