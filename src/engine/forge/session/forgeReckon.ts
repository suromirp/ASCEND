// "Forge rekent mee" uses the same formula as the prescription: the estimated strength (Epley), less fatigue per
// earlier work set, and `expectedReps` for a weight and the asked RIR.
// After a weight change the reps follow; after a tick that went otherwise the next open work set follows, and after a
// heavy top set all open back-off sets do. A heavier weight is left to `forgeHeavier.ts`.
// Reps you typed are never overwritten and a stored log is never touched.

import { exerciseOf, forgeOwnKg, forgeWrites, workAims, type RowTarget, type WorkoutExercise, type WorkoutRow } from './forgeWorkout/workoutRow';
import { MAX_ROW_KG } from './forgeWorkout/tickRow';
import { lighterPick, OPEN_ROOM, rowCandidates, type AdjustContext } from './forgeAdjust';
import { underBar } from './barCheck';
import { DEFAULT_RIR } from '../program/strengthModel/sessionAnalysis';
import { EPLEY_DIVISOR, estimateSet, expectedReps, heaviestReaching } from '../program/strengthModel/setEstimate';
import { FATIGUE_PER_SET, fatigueFactor, isHardPair } from '../program/strengthModel/setFatigue';
import { loadFromExternal } from '../program/strengthWeights';
import { r2 } from '../../../utils/round';
import { DOUBT_FIRST_TRAININGS, DOUBT_OVER_TOP_REPS } from './assumedSets';
import { isWorkSet } from './workSets';

// The limits for an estimated number of reps: outside them the conversion no longer says anything.
const RECKON_MIN_REPS = 1;
export const RECKON_MAX_REPS = 30;
// For a set to failure or with an open target. A lighter weight that gives more than this many reps above the lower
// end is too large a jump. The weight then stays, unless the expected reps are more than twice this many below the
// lower end.
const JUMP_ROOM = 2;

/** `on` is the setting "Forge rekent mee"; when it is off nothing here changes a row. */
export type ReckonContext = AdjustContext & { on: boolean };

/** The target, 0 for a set to failure, else the advice. */
export const rirAim = (t: RowTarget): number => t.rir ?? (t.failure ? 0 : DEFAULT_RIR);

/**
 * Forge never puts more reps in an open set than the top of the range. A set to failure or with an open target has no
 * top.
 */
export const cappedReps = (r: WorkoutRow, n: number): number => (r.target.failure || r.target.open ? n : Math.min(n, r.target.repsHigh));

export const clampReps = (n: number) => Math.min(RECKON_MAX_REPS, Math.max(RECKON_MIN_REPS, Math.floor(n)));

// Whether the reps of this row are Forge's, so not typed by you.
const repsAreForge = (r: WorkoutRow): boolean => !r.edited || !!r.repsEstimated;

const measuredRir = (r: WorkoutRow): boolean => r.rir !== undefined && !r.rirAssumed;

// The reserve Forge uses after a heavy top set. A RIR you chose counts as it is. An assumed RIR is the target; when
// you got more reps than Forge put in the field, that many are taken off (not below 0). More than asked at 0 or 1 in
// reserve is often closer to failure, so a guess then does not make the back-off sets heavier than you can handle.
function readRir(r: WorkoutRow): number | undefined {
  if (r.rir === undefined || !r.rirAssumed || r.forgeReps === undefined || r.reps === undefined) return r.rir;
  return Math.max(0, r.rir - Math.max(0, r.reps - r.forgeReps));
}

/**
 * Other reps than Forge put in the field, or a measured RIR other than the target. A set you ticked as it stood says
 * nothing new about your strength, because its reps were a question and not a limit, so the estimate of the
 * prescription stays.
 */
export function wentOtherwise(r: WorkoutRow): boolean {
  // A set with a band has an unknown share of help and never counts here.
  if (r.kind !== 'work' || !r.done || !r.reps || r.reps <= 0 || r.weightKg === undefined || r.target.timedSec !== undefined || r.band !== undefined) return false;
  if (measuredRir(r) && r.rir !== rirAim(r.target)) return true;
  if (r.forgeReps === undefined) return measuredRir(r);
  return r.reps !== r.forgeReps;
}

/** Better (1) or worse (-1) than asked: reps plus reserve against the asked reps plus the target. */
export function directionOf(r: WorkoutRow): number {
  const aim = rirAim(r.target);
  const did = (r.reps ?? 0) + (r.rir ?? aim);
  const asked = (r.forgeReps ?? r.reps ?? 0) + aim;
  return Math.sign(did - asked);
}

const workIds = (ex: WorkoutExercise) => ex.rows.filter((r) => r.kind === 'work').map((r) => r.id);

/**
 * From the last ticked work set before it that went otherwise, else from the prescription, less fatigue per work set
 * in between.
 */
export function strengthFor(ex: WorkoutExercise, rowId: string, ctx: ReckonContext): number | undefined {
  const ids = workIds(ex);
  const at = ids.indexOf(rowId);
  if (at < 0 || ex.timed) return undefined;
  const exercise = exerciseOf(ex);
  let base: { kg: number; from: number } | undefined;
  for (let i = at - 1; i >= 0 && !base; i--) {
    const r = ex.rows.find((x) => x.id === ids[i])!;
    // A set below the empty bar (a typing error, such as 10 on the squat) does not silently count as your strength of
    // today.
    if (!wentOtherwise(r) || r.rir === undefined || underBar(ex, r.id, ctx.profile) !== undefined) continue;
    const est = estimateSet({ reps: r.reps!, weightKg: r.weightKg, rir: rirForStrength(ex, r), kind: 'work', ...(r.band ? { band: r.band } : {}) }, { exercise, bodyKg: ctx.bodyKg, maxToFailure: ctx.maxToFailure, dumbbellTotal: ex.dumbbellTotal });
    if (est) base = { kg: est.strengthKg, from: i };
  }
  // Without such a set the strength of the prescription counts, and never less than the prescription of this very set
  // implies. The prescription sometimes holds a weight and reps of last time while the average strength is still
  // lower. Without this lower limit a small weight change would drop the reps to almost nothing.
  const fromPlan = !base && ex.strengthKg !== undefined;
  if (fromPlan) base = { kg: ex.strengthKg!, from: 0 };
  if (!base) return undefined;
  const fatigue = ex.fatiguePerSet ?? ctx.fatiguePerSet ?? FATIGUE_PER_SET;
  const model = ctx.workSets === 'equal' ? base.kg : base.kg * fatigueFactor(workAims(ex), base.from, at, fatigue, ex.fatigueAfterHard);
  // Known limit: on tired legs or with fatigue from another exercise the prescription can ask about 1 rep more than
  // the model. This limit then follows the prescription and not the tiredness.
  const implied = fromPlan ? plannedStrength(ex, ids[at], ctx) : undefined;
  return implied !== undefined && implied > model ? implied : model;
}

/**
 * The strength implied by the prescription of this set: at its weight you reach the lower end of the range with the
 * asked reserve. Undefined without a weight, for a timed set or without a known load.
 */
export function plannedStrength(ex: WorkoutExercise, rowId: string, ctx: ReckonContext): number | undefined {
  const row = ex.rows.find((r) => r.id === rowId);
  const t = row?.target;
  if (!row || !t || row.kind !== 'work' || t.weightKg === undefined || t.timedSec !== undefined || row.band !== undefined) return undefined;
  const load = loadFromExternal(exerciseOf(ex), t.weightKg, ctx.bodyKg, ex.dumbbellTotal);
  if (load === undefined || load <= 0) return undefined;
  return load * (1 + (t.repsLow + rirAim(t)) / EPLEY_DIVISOR);
}

// The number of reps below which Forge calls a set too heavy: one less for a set to failure or with an open target.
const floorOf = (t: RowTarget): number => (t.failure || t.open ? Math.max(1, t.repsLow - 1) : t.repsLow);

// The lighter weight for an open set that Forge estimates below the lower end, chosen as "Lichter" does. `keepFewer`
// means the lighter weight is too large a jump, so the weight stays with a few reps fewer. Undefined when no lighter
// weight fits.
function lighterWeight(ex: WorkoutExercise, row: WorkoutRow, strength: number, now: number, ctx: ReckonContext, doneKg: number | undefined): { weightKg?: number; keepFewer: boolean } | undefined {
  if (row.weightKg === undefined) return undefined;
  const rir = rirAim(row.target);
  const floor = floorOf(row.target);
  const open = !!(row.target.failure || row.target.open);
  const candidates = rowCandidates(ex, ctx, row.weightKg, doneKg);
  if (!candidates) return undefined;
  const c = lighterPick(strength, candidates, { ...row.target, repsLow: floor }, rir, now);
  // Only for a set to failure or with an open target, not for an ordinary range.
  const reps = expectedReps(strength, now, rir);
  const bigJump = !!c && open && expectedReps(strength, c.loadKg, rir) > row.target.repsLow + JUMP_ROOM && reps >= row.target.repsLow - 2 * JUMP_ROOM;
  if (bigJump) return { keepFewer: true };
  return c ? { weightKg: c.externalKg, keepFewer: false } : undefined;
}

/**
 * The proposal "Lichter" on the set itself, also for a set you put there yourself. Undefined when the set is within
 * the range, when you typed its reps, or when no lighter weight fits. Changes nothing.
 */
export function lighterForEstimate(ex: WorkoutExercise, rowId: string, ctx: ReckonContext): { rowId: string; weightKg: number; reps: number } | undefined {
  if (!ctx.on || ex.timed) return undefined;
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row || row.kind !== 'work' || row.done || row.weightKg === undefined || row.target.timedSec !== undefined || !repsAreForge(row)) return undefined;
  const strength = strengthFor(ex, rowId, ctx);
  const now = loadFromExternal(exerciseOf(ex), row.weightKg, ctx.bodyKg, ex.dumbbellTotal);
  if (strength === undefined || now === undefined || now <= 0) return undefined;
  if (expectedReps(strength, now, rirAim(row.target)) >= floorOf(row.target)) return undefined;
  const lighter = lighterWeight(ex, row, strength, now, ctx, undefined);
  if (lighter?.weightKg === undefined) return undefined;
  const reps = estimateRepsAt(ex, rowId, lighter.weightKg, ctx, strength);
  return reps === undefined ? undefined : { rowId, weightKg: Math.min(MAX_ROW_KG, r2(lighter.weightKg)), reps: cappedReps(row, reps) };
}

// A heavy top set (0 or 1 in reserve or to failure, and the next work set asks for more reserve) tells how strong you
// are today, and the back-off sets after it follow it together.
function isTopSetRow(ex: WorkoutExercise, rowId: string): boolean {
  const ids = workIds(ex);
  const at = ids.indexOf(rowId);
  if (at < 0 || at + 1 >= ids.length) return false;
  const aims = workAims(ex);
  return isHardPair(aims[at], aims[at + 1]);
}

/**
 * Careful after a heavy top set (`readRir`), else the RIR as it is. The heavier proposal uses this too, so that both
 * read the same.
 */
export function rirForStrength(ex: WorkoutExercise, r: WorkoutRow): number | undefined {
  return isTopSetRow(ex, r.id) ? readRir(r) : r.rir;
}

// Known when you chose a RIR, or for a set to failure, where it is 0.
const reserveKnown = (r: WorkoutRow): boolean => measuredRir(r) || (!!r.target.failure && (r.rir === undefined || r.rir === 0));

// After a heavy top set that went otherwise, with a known reserve: every open back-off set you did not touch gets the
// weight that fits your strength of today, chosen as the prescription does and with the extra drop after a top set.
// Undefined when this is no such top set.
function reckonBackOffs(ex: WorkoutExercise, row: WorkoutRow, ctx: ReckonContext): WorkoutExercise | undefined {
  if (!isTopSetRow(ex, row.id) || !reserveKnown(row)) return undefined;
  const exercise = exerciseOf(ex);
  const side = directionOf(row);
  if (side === 0) return undefined;
  const index = ex.rows.findIndex((r) => r.id === row.id);
  let changed = false;
  const rows = [...ex.rows];
  for (let k = index + 1; k < rows.length; k++) {
    const r = rows[k];
    if (r.kind !== 'work' || r.done || r.edited || r.weightKg === undefined || r.target.timedSec !== undefined) continue;
    const strength = strengthFor({ ...ex, rows }, r.id, ctx);
    if (strength === undefined) continue;
    const now = loadFromExternal(exercise, r.weightKg, ctx.bodyKg, ex.dumbbellTotal);
    if (now === undefined || now <= 0) continue;
    const rir = rirAim(r.target);
    const low = r.target.repsLow;
    const high = r.target.failure || r.target.open ? Infinity : r.target.repsHigh;
    const candidates = rowCandidates(ex, ctx, r.weightKg, row.weightKg);
    if (!candidates) continue;
    const found = candidates[heaviestReaching(candidates, strength, rir, low)];
    if (!found) continue;
    // Never heavier here: the weight stays and only the reps go along. A heavier weight belongs to `forgeHeavier.ts`.
    const pick = side > 0 && found.loadKg > now + 1e-9 ? { loadKg: now, externalKg: r.weightKg } : found;
    const load = pick.loadKg;
    // Only in the direction of what you did: never lighter after a better top set, never heavier after a worse one.
    if ((side > 0 && load < now - 1e-9) || (side < 0 && load > now + 1e-9)) continue;
    const reps = clampReps(Math.min(high, expectedReps(strength, load, rir)));
    const weightKg = Math.min(MAX_ROW_KG, r2(pick.externalKg));
    if (weightKg === r.weightKg && reps === r.reps) continue;
    rows[k] = forgeWrites(r, { weightKg, reps, forgeReps: reps, forgeKg: weightKg });
    changed = true;
  }
  return changed ? { ...ex, rows } : ex;
}

/** What you will probably get at this weight in this set, with the asked RIR. Undefined without an estimate. */
export function estimateRepsAt(ex: WorkoutExercise, rowId: string, weightKg: number, ctx: ReckonContext, strength = strengthFor(ex, rowId, ctx)): number | undefined {
  const row = ex.rows.find((r) => r.id === rowId);
  if (!row || row.kind !== 'work' || ex.timed || row.target.timedSec !== undefined || strength === undefined) return undefined;
  const load = loadFromExternal(exerciseOf(ex), weightKg, ctx.bodyKg, ex.dumbbellTotal);
  if (load === undefined || load <= 0) return undefined;
  return clampReps(expectedReps(strength, load, rirAim(row.target)));
}

const sameKg = (a: number | undefined, b: number | undefined): boolean => a !== undefined && b !== undefined && Math.abs(a - b) < 1e-9;

// The reps Forge asked at its own weight. Unknown in a draft from before `planReps` that already held a typed weight.
function askedAtOwnKg(old: WorkoutRow): number | undefined {
  if (old.planReps !== undefined) return old.planReps;
  return old.weightKg === undefined || sameKg(old.weightKg, forgeOwnKg(old)) ? old.forgeReps : undefined;
}

// Whether the typed weight is more (1) or less (-1) load than Forge's own. Heavier means more load, not a higher number.
function loadAgainstOwn(ex: WorkoutExercise, r: WorkoutRow, ctx: ReckonContext): -1 | 0 | 1 {
  const own = forgeOwnKg(r);
  if (own === undefined || r.weightKg === undefined) return 0;
  const exercise = exerciseOf(ex);
  const typed = loadFromExternal(exercise, r.weightKg, ctx.bodyKg, ex.dumbbellTotal);
  const mine = loadFromExternal(exercise, own, ctx.bodyKg, ex.dumbbellTotal);
  if (typed === undefined || mine === undefined) return 0;
  return typed > mine + 1e-9 ? 1 : typed < mine - 1e-9 ? -1 : 0;
}

/**
 * For a weight you changed: `before` is the exercise before it, `after` the one with it, including what was passed
 * on. Every open work set whose weight changed and whose reps are still Forge's gets the reps that go with the
 * weight. The set you changed gets the mark `repsEstimated`, so that a next weight may estimate them again.
 * Heavier than Forge's own weight never asks more reps than Forge asked there: the prescription fills in the middle of
 * the range and the estimate can lie above it. While no set of today went worse, lighter never asks
 * fewer reps than there, which would make a set with less weight ask less than the one it replaces. Back at Forge's own weight the reps Forge asked there come back.
 */
export function reckonWeight(before: WorkoutExercise, after: WorkoutExercise, rowId: string, ctx: ReckonContext): WorkoutExercise {
  if (!ctx.on || after.timed) return after;
  const was = new Map(before.rows.map((r) => [r.id, r]));
  let changed = false;
  const rows = after.rows.map((r) => {
    const old = was.get(r.id);
    if (!old || r.kind !== 'work' || r.done || r.weightKg === undefined || r.weightKg === old.weightKg) return r;
    // Only the set you changed yourself, and sets that moved along with it.
    if (r.id !== rowId && r.edited) return r;
    const plan = askedAtOwnKg(old);
    const yours = !repsAreForge(old);
    if (plan !== undefined && sameKg(r.weightKg, forgeOwnKg(r))) {
      changed = true;
      return forgeWrites(r, { forgeReps: plan, ...(yours ? {} : { reps: plan }) });
    }
    // Reps you typed stay. What Forge asks beside them still follows the weight, or it would keep the number of an
    // earlier weight and the set would read as worse or better than it was.
    if (yours && old.forgeReps === undefined) return r;
    const estimated = estimateRepsAt(after, r.id, r.weightKg, ctx);
    if (estimated === undefined) return r;
    // Every set stays within the range, also the one you changed: at a much lighter weight the estimate is 20 or
    // more, but the set asks for the top. Below the lower end the estimate stays, because it says the weight is too
    // heavy. The weight itself also stays here; the lighter one comes after the tick of the set before it
    // (`reckonAfterTick`) or as a proposal (`lighterForEstimate`).
    const fitting = cappedReps(r, estimated);
    // A ticked set that went worse than asked is newer than the plan, so then a lighter weight follows the estimate.
    const weaker = after.rows.some((x) => x.kind === 'work' && x.done && directionOf(x) < 0);
    const side = plan === undefined ? 0 : loadAgainstOwn(after, r, ctx);
    const reps = side > 0 ? Math.min(fitting, plan ?? fitting) : side < 0 && !weaker ? Math.max(fitting, plan ?? fitting) : fitting;
    changed = true;
    if (yours) return { ...r, forgeReps: reps, ...(plan !== undefined ? { planReps: plan } : {}) };
    return { ...r, reps, forgeReps: reps, ...(plan !== undefined ? { planReps: plan } : {}), ...(r.edited ? { repsEstimated: true } : {}) };
  });
  return changed ? { ...after, rows } : after;
}

/**
 * Moves the next open work set, unless you changed it, to what Forge expects now. First the reps at the weight that
 * stands there. Below the range it takes the lighter weight that "Lichter" would take; above it the weight stays and
 * only the reps go up.
 */
export function reckonAfterTick(ex: WorkoutExercise, rowId: string, ctx: ReckonContext): WorkoutExercise {
  if (!ctx.on || ex.timed) return ex;
  const index = ex.rows.findIndex((r) => r.id === rowId);
  const row = ex.rows[index];
  if (!row || row.kind !== 'work' || !row.done) return ex;
  // A set you ticked as it stood says nothing new about your strength. Then at most a lighter weight for a next set
  // that Forge itself estimates below the lower end, never more reps or a heavier weight.
  const otherwise = wentOtherwise(row);
  const backOffs = otherwise ? reckonBackOffs(ex, row, ctx) : undefined;
  if (backOffs) return backOffs;
  const next = ex.rows.slice(index + 1).find((r) => r.kind === 'work' && !r.done);
  if (!next || next.edited || next.weightKg === undefined || next.target.timedSec !== undefined) return ex;
  const strength = strengthFor(ex, next.id, ctx);
  if (strength === undefined) return ex;
  const exercise = exerciseOf(ex);
  const rir = rirAim(next.target);
  const now = loadFromExternal(exercise, next.weightKg, ctx.bodyKg, ex.dumbbellTotal);
  if (now === undefined || now <= 0) return ex;
  const low = next.target.repsLow;
  // An open target has no upper end, so the reps count as within the range up to some room above the lower end.
  const high = next.target.failure || next.target.open ? low + OPEN_ROOM : next.target.repsHigh;
  let weightKg = next.weightKg;
  let load = now;
  let reps = expectedReps(strength, now, rir);
  // To failure or with an open target the next set may be one rep below the lower end after a heavy set, so that the
  // weight drops one step instead of two.
  const open = !!(next.target.failure || next.target.open);
  const floor = floorOf(next.target);
  let keepFewer = false;
  if (reps < floor) {
    const lighter = lighterWeight(ex, next, strength, now, ctx, row.weightKg);
    if (lighter?.weightKg !== undefined) weightKg = lighter.weightKg;
    else if (lighter?.keepFewer) keepFewer = true;
    // A heavier weight belongs to `forgeHeavier.ts`; here only the reps go up, to the top of the range.
    if (weightKg !== next.weightKg) {
      const l = loadFromExternal(exercise, weightKg, ctx.bodyKg, ex.dumbbellTotal);
      if (l !== undefined && l > 0) {
        load = l;
        reps = expectedReps(strength, l, rir);
      }
    }
  }
  // No weight fits and the lower end is out of reach: the set stays as it is. "Lichter" and the message that no
  // weight fits do their own proposal, and a field with 1 or 2 reps helps nobody.
  if (reps < floor && !keepFewer) return ex;
  const fixed = open ? clampReps(reps) : Math.min(clampReps(reps), high);
  weightKg = Math.min(MAX_ROW_KG, r2(weightKg));
  if (fixed === next.reps && weightKg === next.weightKg) return ex;
  if (!otherwise && !(weightKg < next.weightKg)) return ex;
  // Only in the direction of what you did. The prescription sometimes asks less than it expects (the middle of the
  // range), so without this a better set could lower the next one.
  const side = directionOf(row);
  // Heavier means more load, not a higher number.
  const up = load > now + 1e-9 || (Math.abs(load - now) < 1e-9 && fixed > (next.reps ?? 0));
  if ((side > 0 && !up) || (side < 0 && up)) return ex;
  return { ...ex, rows: ex.rows.map((r) => (r.id === next.id ? forgeWrites(r, { weightKg, reps: fixed, forgeReps: fixed, forgeKg: weightKg }) : r)) };
}

// An open set you did not touch that still holds the weight of the prescription with the step up.
const stillRaised = (r: WorkoutRow) => !r.done && !r.edited && r.target.weightKg !== undefined && r.weightKg === r.target.weightKg;

/** Whether the step up still stands in an open set you did not touch, so that it can go back. */
export function raiseOpen(ex: WorkoutExercise): boolean {
  if (!ex.raise) return false;
  const back = new Map(ex.raise.back.map((b) => [b.rowId, b]));
  return ex.rows.some((r) => {
    const b = back.get(r.id);
    return !!b && stillRaised(r) && b.weightKg !== undefined && r.weightKg !== b.weightKg;
  });
}

/**
 * Open work sets that you did not touch and Forge did not adjust get the weight and reps from without the step.
 * Untouched warm-up sets follow the first work weight by their share, and the sentence becomes the one from without
 * the step. `snap` rounds a warm-up weight to what your gym can make.
 */
export function undoRaise(ex: WorkoutExercise, snap: (kg: number) => number = r2): WorkoutExercise {
  const raise = ex.raise;
  if (!raise) return ex;
  const back = new Map(raise.back.map((b) => [b.rowId, b]));
  const firstWork = ex.rows.find((r) => r.kind === 'work');
  const firstBack = firstWork ? back.get(firstWork.id) : undefined;
  const firstOpen = !!firstWork && stillRaised(firstWork);
  const rows = ex.rows.map((r) => {
    const b = back.get(r.id);
    if (r.kind === 'work') {
      if (!b || !stillRaised(r)) return r;
      // The prescription itself goes back, so there is no adjustment left.
      const { forgeKg: _was, ...plain } = r;
      void _was;
      return forgeWrites(plain, { ...(b.weightKg !== undefined ? { weightKg: b.weightKg } : {}), reps: b.reps, forgeReps: b.reps, target: { ...r.target, ...(b.weightKg !== undefined ? { weightKg: b.weightKg } : {}) } });
    }
    if (!firstOpen || firstBack?.weightKg === undefined || r.done || r.edited || r.share === undefined) return r;
    const w = snap(r2(r.share * firstBack.weightKg));
    return { ...r, weightKg: w, target: { ...r.target, weightKg: w } };
  });
  const { raise: _gone, ...rest } = ex;
  void _gone;
  return { ...rest, rows, raiseUndone: true, ...(raise.reason ? { reason: raise.reason } : {}) };
}

/** The choices of "Hoeveel over?" after a tick; 5 stands for "5+". */
export const QUICK_RIR = [0, 1, 2, 3, 4, 5] as const;
export const quickRirLabel = (n: number): string => (n >= 5 ? '5+' : String(n));
export const QUICK_RIR_HINT = 'Een schatting is genoeg. Twijfel je tussen twee, kies het lagere: dan rekent Forge voorzichtig.';

/**
 * Whether Forge asks how much you had left after this ticked set. Never when you chose a RIR yourself or for a timed
 * set. A set it does not ask about keeps the target as its RIR with `rirAssumed`, so it does not teach the fatigue,
 * unless you did fewer reps or more weight than asked and "Gelaten doel telt als antwoord" is on (`leftTargetAnswers`).
 * `twijfel` (the advice) asks after a hard set (0 or 1 in reserve or to failure) or when there is doubt. `vaker` also
 * asks after the first and the last work set.
 * `doubt` is true when "Afvinken telt als het doel" is on, `leftCounts` when "Gelaten doel telt als antwoord" is on.
 */
export function asksReserve(ex: WorkoutExercise, rowId: string, doubt = false, mode: 'twijfel' | 'vaker' = 'twijfel', leftCounts = false): boolean {
  if (ex.timed) return false;
  const work = ex.rows.filter((r) => r.kind === 'work');
  const at = work.findIndex((r) => r.id === rowId);
  const row = work[at];
  if (!row || !row.done || row.target.timedSec !== undefined) return false;
  if (row.rir !== undefined && !row.rirAssumed) return false;
  const hard = !!row.target.failure || (row.target.rir ?? DEFAULT_RIR) <= 1;
  // Forge converts the other sets from the measuring set, so it always asks there.
  if (hard || row.measure) return true;
  // Without "Afvinken telt als het doel" only an own RIR on the top set counts for a step up at exactly the top of
  // the range. So Forge also asks at the first work set that reaches the top, or that step would silently never come.
  const advice = doubtful(ex, work, at, leftCounts) || (!doubt && firstAtTop(work, at));
  if (mode === 'twijfel') return advice;
  // This mode always asks at least what the advice asks.
  return at === 0 || at === work.length - 1 || advice;
}

// No open target and not to failure.
function firstAtTop(work: WorkoutRow[], at: number): boolean {
  const atTop = (r: WorkoutRow) => !r.target.failure && !r.target.open && (r.reps ?? 0) >= r.target.repsHigh;
  return atTop(work[at]) && !work.slice(0, at).some(atTop);
}

// Doubt about a ticked work set without an own RIR. With `leftCounts` the circle beside a set that fell short already
// counts as an answer, so Forge does not ask there.
function doubtful(ex: WorkoutExercise, work: WorkoutRow[], at: number, leftCounts = false): boolean {
  const row = work[at];
  const reps = row.reps ?? 0;
  const asked = row.forgeReps ?? row.target.repsLow;
  if (reps < asked && !leftCounts) return true;
  if (!row.target.failure && !row.target.open && reps >= row.target.repsHigh + DOUBT_OVER_TOP_REPS) return true;
  if (ex.trainings !== undefined && ex.trainings < DOUBT_FIRST_TRAININGS) return true;
  const before = (ex.previous ?? []).filter(isWorkSet).map((s) => s.weightKg).filter((w): w is number => w !== undefined);
  const kg = row.weightKg;
  if (kg !== undefined && before.length > 0 && kg > Math.max(...before) + 1e-6) {
    // Only the first work set at that heavier weight.
    return !work.slice(0, at).some((r) => r.weightKg !== undefined && r.weightKg >= kg - 1e-6);
  }
  return false;
}
