// When a ticked work set went better than asked, this proposes a heavier weight for the open work sets you did not
// change. It reckons like "Lichter" (`forgeAdjust.ts`): the strength of the set you did, less fatigue per later set,
// and the heaviest weight of the gym that still reaches the lower end of the range. Above the limit of the estimate
// ("Schatten tot") the set counts as exactly that limit, which is a lower bound, so the text says "minstens".

import type { Exercise } from '../../../models/exercise';
import { underBar } from './barCheck';
import { rowCandidates, type AdjustContext } from './forgeAdjust';
import { clampReps, directionOf, reckonAfterTick, rirAim, rirForStrength, wentOtherwise, type ReckonContext } from './forgeReckon';
import { exerciseOf, forgeWrites, workAims, type WorkoutExercise } from './forgeWorkout/workoutRow';
import { MAX_ROW_KG, updateRow } from './forgeWorkout/tickRow';
import { estimateSetAtLeast, expectedReps, heaviestReaching } from '../program/strengthModel/setEstimate';
import { FATIGUE_PER_SET, fatigueFactor } from '../program/strengthModel/setFatigue';
import { formatWeight } from '../program/strengthModel/prescription';
import { loadFromExternal } from '../program/strengthWeights';
import { formatNumberNL } from '../../../utils/number';
import { r2 } from '../../../utils/round';

interface HeavierItem {
  rowId: string;
  weightKg: number;
  // What you are expected to get with it, within the range.
  reps: number;
}

export interface Heavier {
  fromRowId: string;
  items: HeavierItem[];
  // The set was above the limit of the estimate, so this limit was used and the outcome is a lower bound.
  atLeast?: number;
}

export function suggestHeavier(ex: WorkoutExercise, rowId: string, ctx: AdjustContext): Heavier | undefined {
  if (ex.timed || ex.hold) return undefined;
  const index = ex.rows.findIndex((r) => r.id === rowId);
  const row = ex.rows[index];
  if (!row || !wentOtherwise(row) || directionOf(row) <= 0 || row.weightKg === undefined) return undefined;
  // A set below the empty bar is a typing error, not a measurement.
  if (underBar(ex, row.id, ctx.profile) !== undefined) return undefined;
  const rir = rirForStrength(ex, row);
  if (rir === undefined) return undefined;
  const exercise = exerciseOf(ex);
  const est = estimateSetAtLeast({ reps: row.reps!, weightKg: row.weightKg, rir, kind: 'work' }, { exercise, bodyKg: ctx.bodyKg, maxToFailure: ctx.maxToFailure, dumbbellTotal: ex.dumbbellTotal });
  if (!est) return undefined;
  const fatigue = ex.fatiguePerSet ?? ctx.fatiguePerSet ?? FATIGUE_PER_SET;
  const ids = ex.rows.filter((r) => r.kind === 'work').map((r) => r.id);
  const from = ids.indexOf(rowId);
  const aims = workAims(ex);
  const items: HeavierItem[] = [];
  for (const r of ex.rows.slice(index + 1)) {
    if (r.kind !== 'work' || r.done || r.edited || r.weightKg === undefined || r.target.timedSec !== undefined || r.band !== undefined) continue;
    const now = loadFromExternal(exercise, r.weightKg, ctx.bodyKg, ex.dumbbellTotal);
    if (now === undefined || now <= 0) continue;
    const strength = ctx.workSets === 'equal' ? est.strengthKg : est.strengthKg * fatigueFactor(aims, from, ids.indexOf(r.id), fatigue, ex.fatigueAfterHard);
    const candidates = rowCandidates(ex, ctx, r.weightKg, row.weightKg);
    if (!candidates) continue;
    const aim = rirAim(r.target);
    const c = candidates[heaviestReaching(candidates, strength, aim, r.target.repsLow)];
    // Only heavier than what is there now; without a heavier weight there is no proposal for this set.
    if (!c || c.loadKg <= now + 1e-9) continue;
    const expected = expectedReps(strength, c.loadKg, aim);
    const reps = clampReps(r.target.failure || r.target.open ? expected : Math.min(r.target.repsHigh, expected));
    items.push({ rowId: r.id, weightKg: Math.min(MAX_ROW_KG, r2(c.externalKg)), reps });
  }
  if (items.length === 0) return undefined;
  return { fromRowId: rowId, items, ...(est.capped ? { atLeast: est.cap } : {}) };
}

export function heavierText(h: Heavier, exercise: Exercise | undefined): string {
  const assisted = exercise?.resistance === 'assisted_bodyweight';
  const plain = (kg: number) => (assisted ? formatWeight(exercise, kg) : formatNumberNL(kg, 2));
  const weights = [...new Set(h.items.map((i) => plain(i.weightKg)))];
  const joined = weights.length === 1 ? weights[0] : `${weights.slice(0, -1).join(', ')} en ${weights[weights.length - 1]}`;
  const list = assisted ? joined : `${joined} kg`;
  const why = h.atLeast !== undefined ? `Die set ging veel beter dan gevraagd: minstens ${h.atLeast} herhalingen tot falen.` : 'Die set ging beter dan gevraagd.';
  return `${why} ${h.items.length === 1 ? 'Volgende set' : 'Volgende sets'} ${list}?`;
}

/**
 * Only touches rows that are open and untouched. Weight and reps are marked as Forge's (`forgeKg`, `forgeReps`): tick
 * the set as it stands and it is confirmed.
 */
export function applyHeavier(ex: WorkoutExercise, h: Heavier): WorkoutExercise {
  const byId = new Map(h.items.map((i) => [i.rowId, i]));
  return {
    ...ex,
    rows: ex.rows.map((r) => {
      const i = byId.get(r.id);
      if (!i || r.done || r.edited) return r;
      return forgeWrites(r, { weightKg: i.weightKg, forgeKg: i.weightKg, reps: i.reps, forgeReps: i.reps });
    }),
  };
}

/** What is left of a proposal after some rows were ticked or changed. */
export function heavierStillOpen(ex: WorkoutExercise, h: Heavier): Heavier | undefined {
  const items = h.items.filter((i) => {
    const r = ex.rows.find((x) => x.id === i.rowId);
    return !!r && !r.done && !r.edited && r.weightKg !== i.weightKg;
  });
  return items.length > 0 ? { ...h, items } : undefined;
}

// With "Zelf zetten" Forge applies the same proposal at once, without a tap; only who decides differs. When a heavier
// set fails (below the lower end of the range) the rest goes back to the weight before it. This only touches weights
// within a running training, never the plan.

interface RowState {
  weightKg?: number;
  reps?: number;
  forgeKg?: number;
  forgeReps?: number;
  planReps?: number;
}

interface RaisedRow {
  rowId: string;
  // The row before Forge touched it for the first time: shown struck through, and "Ongedaan maken" puts it back.
  first: RowState;
  // The row before the last step up: the rest goes back to this when a heavier set fails.
  prev: RowState;
  // The weight Forge set. When the row holds another weight it no longer belongs to this step.
  toKg: number;
}

/** What Forge made heavier in this exercise by itself, and why. Lives only on the screen, like the proposal. */
export interface Raised {
  rows: RaisedRow[];
  // The set that went better: its number, what you did and what was asked. For the reason on a tap on the mark.
  because: { rowId: string; set: number; weightKg: number; reps: number; rir?: number; repsLow: number; repsHigh: number; atLeast?: number };
}

const stateOf = (r: RowState): RowState => ({ weightKg: r.weightKg, reps: r.reps, forgeKg: r.forgeKg, forgeReps: r.forgeReps, planReps: r.planReps });

// The row still stands as Forge set it.
function untouched(ex: WorkoutExercise, rr: RaisedRow) {
  const r = ex.rows.find((x) => x.id === rr.rowId);
  return !!r && !r.done && !r.edited && r.weightKg === rr.toKg;
}

/**
 * Applies the proposal at once. `busy` holds sets that are under way (the field is open, or the rest is over): those
 * stay as they are.
 */
export function raiseHeavier(ex: WorkoutExercise, rowId: string, ctx: AdjustContext, before: Raised | undefined, busy: readonly string[] = []): { exercise: WorkoutExercise; raised: Raised } | undefined {
  const h = suggestHeavier(ex, rowId, ctx);
  if (!h) return undefined;
  const items = h.items.filter((i) => !busy.includes(i.rowId));
  if (items.length === 0) return undefined;
  const exercise = applyHeavier(ex, { ...h, items });
  const kept = (before?.rows ?? []).filter((rr) => !items.some((i) => i.rowId === rr.rowId));
  const rows: RaisedRow[] = items.map((i) => {
    const r = ex.rows.find((x) => x.id === i.rowId)!;
    const old = before?.rows.find((rr) => rr.rowId === i.rowId);
    const first = old && r.weightKg === old.toKg ? old.first : stateOf(r);
    return { rowId: i.rowId, first, prev: stateOf(r), toKg: i.weightKg };
  });
  const row = ex.rows.find((r) => r.id === rowId)!;
  const set = ex.rows.filter((r) => r.kind === 'work').findIndex((r) => r.id === rowId) + 1;
  return {
    exercise,
    raised: {
      rows: [...kept, ...rows],
      because: { rowId, set, weightKg: row.weightKg!, reps: row.reps!, rir: row.rir, repsLow: row.target.repsLow, repsHigh: row.target.repsHigh, ...(h.atLeast !== undefined ? { atLeast: h.atLeast } : {}) },
    },
  };
}

function restore(ex: WorkoutExercise, rows: RaisedRow[], pick: (rr: RaisedRow) => RowState): WorkoutExercise {
  const byId = new Map(rows.filter((rr) => untouched(ex, rr)).map((rr) => [rr.rowId, pick(rr)]));
  if (byId.size === 0) return ex;
  return { ...ex, rows: ex.rows.map((r) => (byId.has(r.id) ? { ...r, ...byId.get(r.id)! } : r)) };
}

/**
 * Takes back the step that followed `rowId`, for example when "Hoeveel over?" gives less in reserve than was assumed.
 * Sets that are busy or that you touched stay. Undefined when the step did not come from `rowId`.
 */
export function unraiseStep(ex: WorkoutExercise, raised: Raised, rowId: string, busy: readonly string[] = []): { exercise: WorkoutExercise; raised?: Raised } | undefined {
  if (raised.because.rowId !== rowId) return undefined;
  const open = raised.rows.filter((rr) => untouched(ex, rr) && !busy.includes(rr.rowId));
  if (open.length === 0) return undefined;
  const exercise = restore(ex, open, (rr) => rr.prev);
  const rows = raised.rows
    .map((rr) => (open.includes(rr) ? { ...rr, toKg: rr.prev.weightKg!, prev: rr.first } : rr))
    .filter((rr) => rr.toKg !== undefined && rr.first.weightKg !== rr.toKg);
  return { exercise, ...(rows.length > 0 ? { raised: { ...raised, rows } } : {}) };
}

export function undoRaised(ex: WorkoutExercise, raised: Raised): WorkoutExercise {
  return restore(ex, raised.rows, (rr) => rr.first);
}

/**
 * For a ticked heavier set that missed the lower end: the rest goes back to the weight before it. Undefined when that
 * set did not fail.
 */
export function fallBack(ex: WorkoutExercise, raised: Raised, rowId: string, exercise: Exercise | undefined): { exercise: WorkoutExercise; raised?: Raised; text: string } | undefined {
  const mine = raised.rows.find((rr) => rr.rowId === rowId);
  const row = ex.rows.find((r) => r.id === rowId);
  if (!mine || !row || !row.done || row.band !== undefined || row.weightKg !== mine.toKg || row.reps === undefined || row.reps >= row.target.repsLow) return undefined;
  const open = raised.rows.filter((rr) => untouched(ex, rr));
  if (open.length === 0) return undefined;
  const back = restore(ex, open, (rr) => rr.prev);
  // A set that went back keeps its mark while it is above its first weight. When another one fails, the rest goes to
  // that first weight.
  const rest = raised.rows
    .map((rr) => (open.includes(rr) ? { ...rr, toKg: rr.prev.weightKg!, prev: rr.first } : rr))
    .filter((rr) => rr.toKg !== undefined && rr.first.weightKg !== rr.toKg);
  const kgs = [...new Set(open.map((rr) => rr.prev.weightKg))];
  const plain = (v: number) => (exercise?.resistance === 'assisted_bodyweight' ? formatWeight(exercise, v) : `${formatNumberNL(v, 2)} kg`);
  const text = kgs.length === 1 && kgs[0] !== undefined ? `Te zwaar. De rest weer op ${plain(kgs[0])}.` : 'Te zwaar. De rest weer op het vorige gewicht.';
  return { exercise: back, ...(rest.length > 0 ? { raised: { ...raised, rows: rest } } : {}), text };
}

/** The old weight of a row that Forge made heavier, as long as the row stands that way, also after ticking. */
export function raisedFrom(ex: WorkoutExercise, raised: Raised | undefined, rowId: string): number | undefined {
  const rr = raised?.rows.find((x) => x.rowId === rowId);
  const r = ex.rows.find((x) => x.id === rowId);
  if (!rr || !r || r.edited || r.weightKg !== rr.toKg || rr.first.weightKg === undefined || rr.first.weightKg === rr.toKg) return undefined;
  return rr.first.weightKg;
}

export function raisedShown(ex: WorkoutExercise, raised: Raised | undefined): boolean {
  return !!raised && raised.rows.some((rr) => raisedFrom(ex, raised, rr.rowId) !== undefined);
}

/** Whether "Ongedaan maken" can still change something: only open sets you did not touch. */
export function raisedUndoable(ex: WorkoutExercise, raised: Raised | undefined): boolean {
  return !!raised && raised.rows.some((rr) => untouched(ex, rr) && rr.first.weightKg !== rr.toKg);
}

export function raisedReason(raised: Raised): string {
  const b = raised.because;
  const range = b.repsLow === b.repsHigh ? `${b.repsLow}` : `${b.repsLow} tot ${b.repsHigh}`;
  const over = b.rir !== undefined ? ` met ${b.rir} over` : '';
  const least = b.atLeast !== undefined ? ` Dat is minstens ${b.atLeast} tot falen.` : '';
  return `Set ${b.set}: ${b.reps}${over}, gevraagd ${range}.${least}`;
}

// Everything Forge does with the open sets after a tick on `rowId`, in a fixed order. First: when a heavier set
// missed the lower end, the rest goes back to the weight before it and nothing else happens, because reckoning along
// as well would make the rows differ from the message. Otherwise Forge reckons along, and with "Zelf zetten" it then
// goes heavier if the set went better.
export interface Settled {
  exercise: WorkoutExercise;
  // What is left of the raised rows, only when `raisedChanged` is true; undefined then means none.
  raised?: Raised;
  raisedChanged: boolean;
  reckoned: boolean;
  raisedNow: boolean;
  // The message after going back.
  fellText?: string;
}
export function settleAfterTick(ex: WorkoutExercise, rowId: string, opts: { reckon: ReckonContext; adjust: AdjustContext; raised?: Raised; self: boolean; busy?: readonly string[] }): Settled {
  const done = !!ex.rows.find((r) => r.id === rowId)?.done;
  const fb = done && opts.raised ? fallBack(ex, opts.raised, rowId, exerciseOf(ex)) : undefined;
  if (fb) return { exercise: fb.exercise, raised: fb.raised, raisedChanged: true, reckoned: false, raisedNow: false, fellText: fb.text };
  const reckoned = ex.hold ? ex : reckonAfterTick(ex, rowId, opts.reckon);
  const up = done && opts.self && !ex.hold ? raiseHeavier(reckoned, rowId, opts.adjust, opts.raised, opts.busy) : undefined;
  if (up) return { exercise: up.exercise, raised: up.raised, raisedChanged: true, reckoned: reckoned !== ex, raisedNow: true };
  return { exercise: reckoned, raisedChanged: false, reckoned: reckoned !== ex, raisedNow: false };
}

// Whether `rowId` was a heavier set of Forge that missed the lower end, in which case the rest already went back.
function fellOn(ex: WorkoutExercise, raised: Raised | undefined, rowId: string): boolean {
  const rr = raised?.rows.find((x) => x.rowId === rowId);
  const row = ex.rows.find((r) => r.id === rowId);
  return !!rr && !!row && row.done && row.band === undefined && row.weightKg === rr.toKg && row.reps !== undefined && row.reps < row.target.repsLow;
}

/**
 * After your choice at "Hoeveel over?", in the same fixed order. For a failed heavier set the rest already went back,
 * so Forge does not reckon again: that would make the next set lighter once more and the message would no longer
 * match the rows. Otherwise a step based on the assumed RIR is taken back first, and then Forge reckons with your
 * RIR.
 */
export function settleAfterRir(ex: WorkoutExercise, rowId: string, rir: number, opts: { reckon: ReckonContext; adjust: AdjustContext; raised?: Raised; self: boolean; busy?: readonly string[] }): Settled & { mine: WorkoutExercise; undone: boolean } {
  if (fellOn(ex, opts.raised, rowId)) {
    const mine = updateRow(ex, rowId, { rir });
    return { exercise: mine, mine, raisedChanged: false, reckoned: false, raisedNow: false, undone: false };
  }
  const back = opts.raised ? unraiseStep(ex, opts.raised, rowId, opts.busy) : undefined;
  const prior = back ? back.raised : opts.raised;
  const mine = updateRow(back?.exercise ?? ex, rowId, { rir });
  const after = reckonAfterTick(mine, rowId, opts.reckon);
  const up = opts.self && !after.hold && after.rows.find((r) => r.id === rowId)?.done ? raiseHeavier(after, rowId, opts.adjust, prior, opts.busy) : undefined;
  if (up) return { exercise: up.exercise, mine, raised: up.raised, raisedChanged: true, reckoned: after !== mine, raisedNow: true, undone: !!back };
  return { exercise: after, mine, ...(back ? { raised: back.raised, raisedChanged: true } : { raisedChanged: false }), reckoned: after !== mine, raisedNow: false, undone: !!back };
}
