// The rules behind the input panel of the Forge workout screen (`InputDock.tsx`), which calls these functions and
// renders the result.

import { plural } from '../../../text/plural';
import type { Exercise } from '../../../models/exercise';
import { decimalSign, formatNumberNL, parseNumberNL } from '../../../utils/number';
import { MAX_ROW_KG, MAX_ROW_REPS, updateRow } from './forgeWorkout/tickRow';
import type { PlateStep } from './forgeWorkout/plateLoad';
import { forgeWrites, type RowTarget, type WorkoutExercise, type WorkoutRow } from './forgeWorkout/workoutRow';
import { isOneTotal, type GymProfile } from '../program/strengthSettings/gymProfile';
import { isLightWeight } from '../program/strengthModel/warmupSets';
import { barFor, candidatesFor, nearestIndex, stepFor } from '../program/strengthWeights';
import { isOwnRow } from './forgeRows';
import { isCalibrationRow } from './calibration';
import { dumbbellWeights } from '../exercises/gymProfileEdit';
import { learnedWeightsFor } from '../exercises/learnedWeights';
import { r2 } from '../../../utils/round';
import { kgLabel } from '../../../utils/kg';
import { gymWeightsText } from '../../../text/gymWeights';
import { addedKgOf } from '../program/forgeLadder';
import { leftAlone, warmNow } from './warmupLater';
import { partnerOf, supersetTurn } from './superset';


/**
 * The step of the plus and minus keys. Your own step for the exercise comes first; a bar and a machine with plates go
 * by the smallest pair of plates (one plate when they hang anywhere), dumbbells by your rack, a vest by 1 kg, the rest
 * by the step of the stack.
 */
export function weightStepFor(exercise: Exercise | undefined, profile: GymProfile, currentKg?: number): number {
  const own = exercise && profile.exerciseStepKg?.[exercise.id];
  if (own) return own;
  // A ladder step with added weight goes by the step of that added weight.
  const added = addedKgOf(exercise);
  if (added !== undefined) return added;
  switch (exercise?.resistance) {
    case 'machine_plates':
      return r2(Math.min(...profile.platesKg) * (isOneTotal(profile.exerciseMachine?.[exercise.id]?.at(-1)) ? 1 : 2));
    case 'barbell':
    case 'bodyweight':
      return r2(Math.min(...profile.platesKg) * 2);
    case 'dumbbell': {
      const rack = profile.dumbbells;
      return Math.abs(currentKg ?? 0) >= rack.upToKg ? rack.thenStepKg : rack.stepKg;
    }
    case 'pack_or_vest':
      return 1;
    default:
      return stepFor(exercise, profile);
  }
}

export const REPS_STEP = 1;

/** Whether this first working weight is too light for warm-up sets: the same rule as `warmupSets`. */
export function makeLight(exercise: Exercise | undefined, profile: GymProfile): (kg: number) => boolean {
  return (kg) => isLightWeight(exercise, kg, exercise?.resistance === 'barbell' ? barFor(profile, kg) : 0);
}

/**
 * Rounds to what your gym can make. What you type yourself is never rounded; a weight that is passed on to the next
 * sets always is, like the prescription. Build it once per change, because the list of weights is long.
 */
export function makeSnap(exercise: Exercise | undefined, profile: GymProfile, bodyKg?: number, around?: number, dumbbellTotal?: boolean): (kg: number) => number {
  const candidates = candidatesFor(exercise, profile, { bodyKg, lastExternalKg: around, dumbbellTotal });
  const step = weightStepFor(exercise, profile, around) || 1;
  return (kg) => (candidates ? candidates[nearestIndex(candidates, kg)].externalKg : r2(Math.round(kg / step) * step));
}

// The next stand up or down, also from a weight in between: from 20 between 14 and 23, plus goes to 23 and minus to
// 14. Above the highest stand it adds the last gap (32 after 23 gives 41), below the lowest it takes off the first
// gap. A gap is never smaller than half the step of the gym profile, the same rule as the model.
const WEIGHT_EPS = 1e-6;
export function nextLearnedWeight(learned: number[], current: number, direction: 1 | -1, fallbackStep: number): number {
  const sorted = [...learned].sort((a, b) => a - b);
  const floor = Math.max(0.25, r2(fallbackStep / 2));
  const gap = (g: number) => Math.max(floor, r2(g));
  if (sorted.length === 0) return Math.max(0, r2(current + direction * fallbackStep));
  if (current < 0) return current;
  if (direction === -1 && current <= WEIGHT_EPS) return current;
  if (direction === 1) {
    const up = sorted.find((w) => w > current + WEIGHT_EPS);
    if (up !== undefined) return up;
    const last = sorted.length > 1 ? gap(sorted[sorted.length - 1] - sorted[sorted.length - 2]) : fallbackStep;
    return r2(current + last);
  }
  const down = [...sorted].reverse().find((w) => w < current - WEIGHT_EPS);
  if (down !== undefined) return down;
  // Below the lowest stand it stops where the model stops (`stackFromLearned`): not under 0.25 kg and not under one gap.
  const first = sorted.length > 1 ? gap(sorted[1] - sorted[0]) : fallbackStep;
  const lower = r2(current - first);
  return lower < 0.25 - WEIGHT_EPS || lower < first - WEIGHT_EPS ? current : lower;
}

/**
 * The hints under "Minder" and "Meer" on a machine with stands. An undefined `currentKg` is an empty field. A key
 * that would not move gets no hint, so it never says "naar 0 kilo". Undefined when the machine has no stands.
 */
export function learnedWeightHints(exercise: Exercise | undefined, profile: GymProfile, currentKg: number | undefined, remember = true): { down?: number; up?: number } | undefined {
  const now = currentKg ?? 0;
  const up = learnedWeightJump(exercise, profile, now, 1, remember);
  const down = learnedWeightJump(exercise, profile, now, -1, remember);
  if (up === undefined || down === undefined) return undefined;
  const moves = (to: number) => Math.abs(to - now) > WEIGHT_EPS;
  const hasDown = currentKg !== undefined && currentKg > WEIGHT_EPS && moves(down) && down > WEIGHT_EPS;
  return { ...(hasDown ? { down } : {}), ...(moves(up) ? { up } : {}) };
}

/**
 * Where plus and minus go for a machine with stands; undefined when it has none, and then the step of the profile
 * rules. The keys and the label under them both use this. `remember` is the setting "Standen onthouden": when it is
 * off, stands that come from an old list or range are not used here.
 */
export function learnedWeightJump(exercise: Exercise | undefined, profile: GymProfile, currentKg: number, direction: 1 | -1, remember = true): number | undefined {
  // With a dumbbell missing or a loose one beside the series, the keys go from dumbbell to dumbbell.
  if (exercise?.resistance === 'dumbbell' && (profile.dumbbells.offKg || profile.dumbbells.extraKg)) {
    return nextLearnedWeight(dumbbellWeights(profile.dumbbells), currentKg, direction, weightStepFor(exercise, profile, currentKg));
  }
  const learned = learnedWeightsFor(profile, exercise);
  if (!learned || learned.kg.length === 0) return undefined;
  if (!remember && !learned.stored) return undefined;
  return nextLearnedWeight(learned.kg, currentKg, direction, weightStepFor(exercise, profile, currentKg));
}

export function stepNumber(value: number | undefined, direction: 1 | -1, step: number, min: number, max: number): number {
  const next = r2((value ?? 0) + direction * step);
  return Math.min(max, Math.max(min, next));
}

export const weightBounds = (exercise: Exercise | undefined) => ({ min: exercise?.resistance === 'assisted_bodyweight' ? -MAX_ROW_KG : 0, max: MAX_ROW_KG });
export const repsBounds = { min: 0, max: MAX_ROW_REPS };

/** ',' is the key for decimals; the text gets the sign of the language. */
export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | ',' | 'back';

/**
 * The text after a key. With `fresh` the number is still selected, so a digit replaces it and a back key clears it.
 */
export function pressKey(text: string, key: PadKey, opts: { decimals: number; fresh: boolean }): string {
  const base = opts.fresh ? '' : text;
  if (key === 'back') return opts.fresh ? '' : text.slice(0, -1);
  if (key === ',') {
    if (opts.decimals === 0) return base;
    if (base.includes(decimalSign())) return base;
    return `${base === '' ? '0' : base}${decimalSign()}`;
  }
  const [whole, dec] = base.split(decimalSign());
  if (dec !== undefined) return dec.length >= opts.decimals ? base : `${base}${key}`;
  if (whole.length >= 3) return base;
  return whole === '0' ? key : `${whole}${key}`;
}

export function textToNumber(text: string, decimals: number): number | undefined {
  return parseNumberNL(text, decimals).value;
}

export const numberToText = (value: number | undefined, decimals: number): string => (value === undefined ? '' : formatNumberNL(value, decimals));

/**
 * `taps` counts the taps on a field. A new tap, also on the same field, gives a new key, so the number is selected
 * again and the first digit replaces it.
 */
export const dockFieldKey = (at: FieldRef, taps: number): string => `${at.slot}:${at.rowId}:${at.field}:${taps}`;

// A tap on the dock itself or on a field of a set (`data-dock-keep`) keeps the dock open. Swiping to another exercise
// gives no tap, so the dock stays open there too.
const DOCK_KEEP_SELECTOR = '[data-dock-keep]';
export function tapClosesDock(target: { closest: (selector: string) => unknown } | null): boolean {
  if (!target) return false;
  return !target.closest(DOCK_KEEP_SELECTOR);
}

// `seconds` is for a hold, on the same number pad.
export type FieldName = 'weightKg' | 'reps' | 'seconds';
export interface FieldRef {
  slot: string;
  rowId: string;
  field: FieldName;
}

// From kg to the reps of the same set. Reps and seconds are the last field: then the pad closes and the tick box is
// free.
export const firstField = (ex: Pick<WorkoutExercise, 'hold'>): FieldName => (ex.hold ? 'seconds' : 'weightKg');

export function nextField(at: FieldRef): FieldRef | undefined {
  return at.field === 'weightKg' ? { ...at, field: 'reps' } : undefined;
}

export interface RowRef {
  slot: string;
  rowId: string;
}

/**
 * The set to do now: the first unticked one after `after`, else the first unticked one of the whole training. Holds
 * count too. In a superset the two exercises take turns (`supersetTurn`).
 */
export function activeRow(workout: WorkoutExercise[], after?: RowRef): RowRef | undefined {
  const turn = after ? supersetTurn(workout, workout.find((e) => e.slot === after.slot)) : undefined;
  if (turn) return { slot: turn.slot, rowId: turn.row.id };
  const flat = workout.flatMap((e) => {
    if (partnerOf(workout, e)) {
      // Every row stays in the list for the place of `after`; only the one whose turn it is counts as open.
      const at = supersetTurn(workout, e);
      return e.rows.map((r) => ({ slot: e.slot, rowId: r.id, left: at?.row.id !== r.id || at.slot !== e.slot }));
    }
    const warm = warmNow(workout, e);
    return e.rows.map((r) => ({ slot: e.slot, rowId: r.id, left: leftAlone(r, warm) }));
  });
  const at = after ? flat.findIndex((r) => r.slot === after.slot && r.rowId === after.rowId) : -1;
  // A muted warm-up set (`warmupLater.ts`) never becomes the active row, also not on resuming: it stays in view and
  // you tick it yourself if you do it.
  const next = flat.slice(at + 1).find((r) => !r.left) ?? flat.find((r) => !r.left);
  return next ? { slot: next.slot, rowId: next.rowId } : undefined;
}

/** Only looks at the working sets: a warm-up you skipped or did not tick does not keep the exercise open. */
export const exerciseComplete = (ex: WorkoutExercise): boolean => {
  const work = ex.rows.filter((r) => r.kind === 'work');
  const rows = work.length > 0 ? work : ex.rows;
  return rows.length > 0 && rows.every((r) => r.done);
};

/**
 * True when the exercise of `slot` is done and another one follows. The rest bell then sounds different
 * (`restSounds.ts#restCue`).
 */
export function restBeforeNewExercise(list: WorkoutExercise[], slot: string): boolean {
  const done = list.find((e) => e.slot === slot);
  if (!done || !exerciseComplete(done) || supersetTurn(list, done)) return false;
  const next = activeRow(list);
  return !!next && next.slot !== slot;
}

/**
 * A new weight for one set. With `carry` the later work sets that are neither ticked nor changed by you move by the
 * same difference, or get this weight when they have none.
 * `base` is the exercise as it was before you began to change this field, so that typing 4 and then 45 gives the same
 * as typing 45 at once.
 * Changing the first working set also moves the untouched warm-up rows, which keep their share of it.
 */
export function applyWeight(base: WorkoutExercise, rowId: string, weightKg: number | undefined, carry: boolean, snap?: (kg: number) => number, min = 0, isLight?: (kg: number) => boolean): WorkoutExercise {
  const index = base.rows.findIndex((r) => r.id === rowId);
  if (index < 0) return base;
  const row = base.rows[index];
  const changed = updateRow(base, rowId, { weightKg: weightKg === undefined ? undefined : Math.max(min, weightKg) });
  const round = (kg: number) => Math.min(MAX_ROW_KG, Math.max(min, snap ? snap(r2(kg)) : r2(kg)));
  let rows = changed.rows.map((r) => (r.id === rowId ? { ...r, edited: true } : r));
  const delta = weightKg !== undefined && row.weightKg !== undefined ? r2(weightKg - row.weightKg) : 0;
  if (carry && row.kind === 'work' && weightKg !== undefined) {
    rows = rows.map((r, i) => {
      if (i <= index || r.kind !== 'work' || r.done || r.edited) return r;
      if (r.weightKg === undefined) return { ...r, weightKg: round(weightKg) };
      return delta === 0 ? r : { ...r, weightKg: round(r.weightKg + delta) };
    });
  }
  if (row.kind === 'work' && weightKg !== undefined && base.rows.findIndex((r) => r.kind === 'work') === index) {
    const light = isLight?.(weightKg) ?? false;
    rows = rows.flatMap((r) => {
      if (r.kind !== 'warmup' || r.done || r.edited || r.share === undefined) return [r];
      // Too light to warm up for (`isLight`).
      if (light) return [];
      const w = round(r.share * weightKg);
      // A row at 92% or more of the working weight is no warm-up any more.
      if (w >= weightKg * 0.92) return [];
      return [{ ...r, weightKg: w, target: { ...r.target, weightKg: w } }];
    });
  }
  return { ...changed, rows };
}

function withoutEstimate(r: WorkoutRow): WorkoutRow {
  const { repsEstimated: _e, ...rest } = r;
  void _e;
  return rest;
}

export function applyReps(ex: WorkoutExercise, rowId: string, reps: number | undefined): WorkoutExercise {
  const changed = updateRow(ex, rowId, { reps });
  // Reps you type are yours, so Forge no longer estimates them.
  return { ...changed, rows: changed.rows.map((r) => (r.id === rowId ? { ...withoutEstimate(r), edited: true } : r)) };
}

export function applySeconds(ex: WorkoutExercise, rowId: string, seconds: number | undefined): WorkoutExercise {
  const changed = updateRow(ex, rowId, { seconds });
  return { ...changed, rows: changed.rows.map((r) => (r.id === rowId ? { ...r, edited: true } : r)) };
}

// At a typed weight the reps of equal sets drift apart, because every set is estimated with its own fatigue. The reps
// Forge asked before that weight still tell that they went along, so a next weight takes them along again.
const samePlan = (a: WorkoutRow, b: WorkoutRow): boolean => a.planReps !== undefined && a.planReps === b.planReps;

/**
 * "Wijzigingen doorvoeren": later work sets that had exactly the same weight and the same reps as this set before the
 * change take the new value of that one field. A set that is ticked or changed by you does not.
 * The RIR never follows, because it is measured per set. Nor does the `edited` mark, so a carried set can still be
 * changed or take the prescription.
 * `before` is the exercise before the change (for a weight the base of `applyWeight`), `after` the one with it.
 */
export function carryChange(before: WorkoutExercise, after: WorkoutExercise, rowId: string, field: FieldName): WorkoutExercise {
  const index = before.rows.findIndex((r) => r.id === rowId);
  const was = before.rows[index];
  const now = after.rows.find((r) => r.id === rowId);
  if (!was || !now || was.kind !== 'work') return after;
  const value = now[field];
  if (value === undefined || value === was[field]) return after;
  const earlier = new Set(before.rows.slice(0, index + 1).map((r) => r.id));
  const sameAs = new Map(before.rows.map((r) => [r.id, r]));
  return {
    ...after,
    rows: after.rows.map((r) => {
      if (earlier.has(r.id) || r.kind !== 'work' || r.done || r.edited) return r;
      const old = sameAs.get(r.id) ?? r;
      if (old.weightKg !== was.weightKg || !(old.reps === was.reps || (field === 'weightKg' && samePlan(old, was)))) return r;
      return { ...r, [field]: value };
    }),
  };
}

// The middle of the range, or the bottom for a set to failure.
function targetReps(t: RowTarget): number {
  return t.timedSec ?? (t.failure ? t.repsLow : Math.round((t.repsLow + t.repsHigh) / 2));
}

// Taking the prescription puts the weight back to what was asked, so the adjustment of Forge (`forgeKg`) goes too.
// The RIR stays as it is: how it felt is for you to say.
function dropForgeKg<T extends { forgeKg?: number }>(r: T): T {
  const { forgeKg: _gone, ...rest } = r;
  return rest as T;
}

// What Forge asks in a row that holds the prescription again. The reps of an adjustment (`forgeKg`) or of a weight you
// typed (`planReps`) belong to that other weight; left in place, a set done as prescribed would read as short.
function askedOfTarget(r: WorkoutRow): number | undefined {
  if (r.forgeReps === undefined) return undefined;
  if (r.forgeKg !== undefined) return targetReps(r.target);
  // A draft from before `planReps` may hold reps of a weight you typed, which say nothing about the plan.
  return r.planReps ?? (r.weightKg === undefined || r.weightKg === r.target.weightKg ? r.forgeReps : targetReps(r.target));
}

/**
 * A tap on the plan: the weight and the reps of the prescription. The field gets the reps Forge asks, so that a set
 * done as the plan says never reads as better or worse than asked.
 */
export function takeTarget(ex: WorkoutExercise, rowId: string): WorkoutExercise {
  return {
    ...ex,
    rows: ex.rows.map((r) => {
      if (r.id !== rowId || r.done) return r;
      const asked = askedOfTarget(r);
      return {
        ...forgeWrites(withoutEstimate(dropForgeKg(r)), asked !== undefined ? { forgeReps: asked } : {}),
        ...(r.target.weightKg !== undefined ? { weightKg: r.target.weightKg } : {}),
        reps: asked ?? targetReps(r.target),
        ...(r.target.holdSec !== undefined ? { seconds: r.target.holdSec } : {}),
        edited: true,
      };
    }),
  };
}

export function copyRow(ex: WorkoutExercise, rowId: string): WorkoutExercise {
  const index = ex.rows.findIndex((r) => r.id === rowId);
  if (index < 0) return ex;
  const source = ex.rows[index];
  // The copy has not been done yet, so there is no RIR and no superset to copy.
  const { rir: _rir, rirAssumed: _assumed, superset: _turn, ...rest } = source;
  void _turn;
  void _rir;
  void _assumed;
  const copy: WorkoutRow = { ...rest, id: `${ex.slot}:c${Date.now().toString(36)}${ex.rows.length}`, done: false, edited: true };
  return { ...ex, rows: [...ex.rows.slice(0, index + 1), copy, ...ex.rows.slice(index + 1)] };
}

/** Never a ticked set, because you did that one, and never the last one. */
export function removeRow(ex: WorkoutExercise, rowId: string): WorkoutExercise {
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row || row.done || ex.rows.length <= 1) return ex;
  return { ...ex, rows: ex.rows.filter((r) => r.id !== rowId) };
}

export function exerciseSummary(ex: WorkoutExercise): string {
  const work = ex.rows.filter((r) => r.kind === 'work' && r.done);
  const count = work.length;
  if (count === 0) return 'Klaar';
  const sets = count === 1 ? '1 set' : `${count} sets`;
  if (ex.timed || ex.hold) return sets;
  const top = [...work].sort((a, b) => (b.weightKg ?? 0) - (a.weightKg ?? 0))[0];
  if (top.weightKg !== undefined && top.weightKg !== 0) return `${sets}, zwaarste ${kgLabel(top.weightKg, 2)} × ${top.reps ?? 0}`;
  return `${sets}, ${top.reps ?? 0} ${plural(top.reps ?? 0, 'herhaling', 'herhalingen')}`;
}

export interface PlateGroup {
  kg: number;
  count: number;
}

/** Per weight, heaviest first. */
export function plateGroups(perSide: number[]): PlateGroup[] {
  const counts = new Map<number, number>();
  for (const p of [...perSide].sort((a, b) => b - a)) counts.set(p, (counts.get(p) ?? 0) + 1);
  return [...counts].map(([kg, count]) => ({ kg, count }));
}

const PLATE_TOKENS: [number, string][] = [
  [1.25, 'var(--color-plate-1)'],
  [2.5, 'var(--color-plate-2)'],
  [5, 'var(--color-plate-3)'],
  [10, 'var(--color-plate-4)'],
  [15, 'var(--color-plate-5)'],
  [20, 'var(--color-plate-6)'],
  [25, 'var(--color-plate-7)'],
];
export function plateTone(kg: number): string {
  return PLATE_TOKENS.find(([w]) => Math.abs(w - kg) < 1e-9)?.[1] ?? 'var(--color-plate-other)';
}

/** A share of the tallest plate: a heavier plate is drawn bigger, but not in proportion. */
export function plateHeight(kg: number): number {
  return r2(0.3 + 0.7 * Math.sqrt(Math.min(Math.max(kg, 0), 20) / 20));
}

type PlateWords = Pick<PlateStep, 'perSide' | 'barKg' | 'oneTotal'>;

/** The total the plates reach, bar included. */
export const plateClosest = (step: PlateWords): number => r2((step.oneTotal?.baseKg ?? step.barKg) + (step.oneTotal ? 1 : 2) * step.perSide.reduce((n, p) => n + p, 0));

export const plateShortText = (step: PlateWords): string => `kan niet precies, dichtstbij ${formatNumberNL(plateClosest(step), 2)}`;

export function plateSideText(step: Pick<PlateStep, 'perSide'>): string {
  return step.perSide.length > 0 ? step.perSide.map((p) => formatNumberNL(p, 2)).join(' + ') : 'alleen de stang';
}

/** The line under one set in the table. */
export function plateRowText(step: PlateWords): string {
  if (step.oneTotal) return step.perSide.length > 0 ? plateSideText(step) : gymWeightsText.loading.noPlates;
  return step.perSide.length > 0 ? `per kant ${plateSideText(step)}` : plateSideText(step);
}

export function plateSentence(step: PlateWords): string {
  const side = r2(step.perSide.reduce((n, p) => n + p, 0));
  if (step.oneTotal) {
    const { baseKg } = step.oneTotal;
    const all = kgLabel(plateClosest(step), 2);
    return baseKg > 0 ? gymWeightsText.loading.totalWithMachine(kgLabel(side, 2), kgLabel(baseKg, 2), all) : gymWeightsText.loading.total(all);
  }
  const total = r2(step.barKg + 2 * side);
  const sideText = `${kgLabel(side, 2)} per kant`;
  return step.barKg > 0 ? `${sideText} + stang ${kgLabel(step.barKg, 2)} = ${kgLabel(total, 2)}` : `${sideText} = ${kgLabel(total, 2)}`;
}

/** What changes from the set before; undefined when nothing does. */
export function plateChange(step: Pick<PlateStep, 'add' | 'remove'>): string | undefined {
  const list = (plates: number[]) => plateGroups(plates).map((g) => `${g.count} × ${formatNumberNL(g.kg, 2)}`).join(', ');
  const parts = [step.add.length > 0 ? `Erbij ${list(step.add)}` : '', step.remove.length > 0 ? `eraf ${list(step.remove)}` : ''].filter(Boolean);
  return parts.length === 0 ? undefined : `${parts.join(', ')}.`;
}

// A band you chose counts as something of yours when it differs from what today's plan puts on that work set. An
// exercise without anything of yours always gets today's plan, also when its name stayed the same. Otherwise an old
// prescription would stay in a training you opened but did not begin.
function bandChosen(e: WorkoutExercise, f: WorkoutExercise): boolean {
  const planned = f.rows.filter((r) => r.kind === 'work');
  return e.rows.filter((r) => r.kind === 'work').some((r, i) => r.band !== planned[i]?.band);
}

export function touchedInDraft(e: WorkoutExercise, f: WorkoutExercise): boolean {
  return e.rows.length !== f.rows.length || yoursInTraining(e, f);
}

/** The same without the number of rows, for a plan of another gym, where the warm-up sets differ by themselves. */
export function yoursInTraining(e: WorkoutExercise, f: WorkoutExercise): boolean {
  return !!e.swappedFrom || !!e.raiseUndone || (e.dropped?.length ?? 0) > 0 || e.rows.some((r) => r.done || r.edited || r.firstDoneAt !== undefined || (r.rir !== undefined && r.rirAssumed === false) || r.clean !== undefined || (isOwnRow(r) && !isCalibrationRow(r))) || bandChosen(e, f);
}

/**
 * For a training that was opened before its exercises changed (renamed, another exercise in a slot, a program read
 * in). What you did or changed stays, and so does an exercise you swapped; an untouched exercise gets today's plan,
 * so that its weights and swaps are recognised again.
 */
export function mergeDraft(draft: WorkoutExercise[], fresh: WorkoutExercise[]): WorkoutExercise[] {
  const bySlot = new Map(draft.map((e) => [e.slot, e]));
  const merged = fresh.map((f) => {
    const d = bySlot.get(f.slot);
    if (!d || !touchedInDraft(d, f)) return f;
    // An older draft has no `trainings`, which the questions of the first trainings need, so it gets the number of
    // now.
    return d.trainings === undefined && f.trainings !== undefined ? { ...d, trainings: f.trainings } : d;
  });
  const gone = draft.filter((d) => !fresh.some((f) => f.slot === d.slot) && d.rows.some((r) => r.done || r.edited));
  return [...merged, ...gone];
}

/**
 * Whether a reopened draft must be planned again, because "Lichter" was chosen or put back in the meantime and no set
 * is ticked yet. With a ticked set the draft always stays as it is. An older draft has no `draftEased`, which counts
 * as off.
 */
export function draftReplanned(draft: WorkoutExercise[] | undefined, draftEased: boolean | undefined, easeOn: boolean): boolean {
  if (!draft) return true;
  return !draft.some((e) => e.rows.some((r) => r.done)) && (draftEased ?? false) !== easeOn;
}

export function resumeDraft(draft: WorkoutExercise[], draftEased: boolean | undefined, easeOn: boolean, fresh: WorkoutExercise[]): WorkoutExercise[] {
  if (draftReplanned(draft, draftEased, easeOn)) return fresh;
  return mergeDraft(draft, fresh);
}
