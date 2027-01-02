// Which weights you can really put on (KR-6). The model counts in load, what really moves: for a barbell the weight
// on the bar, for a pull-up the share of the body weight that moves plus the extra weight (minus the help). The gym
// profile says which weights exist; this makes one sorted list of candidates, each with the weight as written down
// (`externalKg`) and its load (`loadKg`).

import type { Exercise } from '../../../models/exercise';
import { dumbbellWeights } from '../exercises/gymProfileEdit';
import { addOnsFor, blockPredicate, hasStack, ownWeightsFor, splitAddOn, withAddOnWeights } from '../exercises/machineWeights';
import { cleanLearnedWeights } from './strengthSettings/weightLists';
import type { DumbbellLog, StackWeights } from './strengthSettings/strengthChoices';
import { isOneTotal, machineSetupOf, platesInNumber, type DumbbellRack, type GymProfile } from './strengthSettings/gymProfile';
import { r2, r1 } from '../../../utils/round';

export interface Candidate {
  /**
   * The weight as it is logged: on the bar, in the hand, on the stack, the help on an assisted machine (stored with
   * `assistSign`).
   */
  externalKg: number;
  /** What moves in total, in kg. */
  loadKg: number;
}

export interface WeightContext {
  bodyKg?: number;
  /** The weight you logged last time, to choose the bar and the sign of help. */
  lastExternalKg?: number;
  /**
   * The weights really used on this exercise (work and warm-up sets). Only a cable or a machine with a stack learns
   * from them (`learnedStack`).
   */
  usedKg?: number[];
  /**
   * How the used weights become candidates on a cable or a stack: 'used_only' offers exactly those (and nothing
   * before they exist). Anything else learns (`learnedStack`).
   */
  stackWeights?: StackWeights;
  /**
   * The weight is logged as the total of two dumbbells (`dumbbellsAsTotal`). Only matters for the load of an exercise
   * with a share of the body weight.
   */
  dumbbellTotal?: boolean;
}


const platesCache = new Map<string, number[]>();

// Every weight you can make with the plates on one side (as many of each as you like), up to maxKg, ascending,
// without 0. Counted in hundredths of a kg so 1.25 + 2.5 never drifts.
function plateSums(platesKg: number[], maxKg = 150): number[] {
  const key = `${platesKg.join(',')}|${maxKg}`;
  const cached = platesCache.get(key);
  if (cached) return cached;
  const plates = platesKg.map((p) => Math.round(p * 100)).filter((p) => p > 0);
  const max = Math.round(maxKg * 100);
  const reach = new Uint8Array(max + 1);
  reach[0] = 1;
  for (let t = 1; t <= max; t++) {
    for (const p of plates) {
      if (t >= p && reach[t - p]) {
        reach[t] = 1;
        break;
      }
    }
  }
  const sums: number[] = [];
  for (let t = 1; t <= max; t++) if (reach[t]) sums.push(t / 100);
  platesCache.set(key, sums);
  return sums;
}

function multiples(step: number, from: number, to: number): number[] {
  const out: number[] = [];
  for (let k = Math.ceil(from / step - 1e-9); k * step <= to + 1e-9; k++) out.push(r2(k * step));
  return out;
}

export function stepFor(exercise: Exercise | undefined, profile: GymProfile): number {
  return (exercise && profile.exerciseStepKg?.[exercise.id]) || profile.stackStepKg;
}

/**
 * The bar for this exercise: the heaviest one that is not heavier than what was lifted last time, or one at most 5 kg
 * under it when only that one makes the weight with your plates (35 on the bar of 15). A much lighter bar is another
 * tool, not another way to load. Never lighter than a bar you own.
 */
export function barFor(profile: GymProfile, lastExternalKg?: number): number {
  const bars = [...profile.barsKg].sort((a, b) => b - a);
  if (lastExternalKg === undefined) return bars[0];
  const fits = bars.filter((b) => b <= lastExternalKg + 1e-9);
  const makes = (bar: number) => {
    const side = (lastExternalKg - bar) / 2;
    return side < 0.005 || plateSums(profile.platesKg).some((sum) => Math.abs(sum - side) < 0.006);
  };
  return fits.find((b) => b >= fits[0] - 5 && makes(b)) ?? fits[0] ?? bars[bars.length - 1];
}

// A learned stack offers weights up to the same ceiling as the plain steps.
const LEARNED_CEILING_KG = 400;
const KG_PER_POUND = 0.45359237;

const hasOneDecimalAtMost = (n: number) => Math.abs(n * 10 - Math.round(n * 10)) < 1e-6;

/** On the kilo grid of a stack in kilos: a whole or a half kilo (20, 22.5). 20.3 and 24.8 are not. */
export const onKiloGrid = (kg: number): boolean => Math.abs(kg * 2 - Math.round(kg * 2)) < 1e-6;

/**
 * A list of stands of a block in kilos with traces of another unit: when at least half of the stands is on the kilo
 * grid, the others (converted pounds such as 20.3 and 24.8) are left out. A block marked in another unit (most stands
 * off the grid, 70.6, 75.3, 80) stays as it is.
 */
export function withoutKiloTraces(kg: number[]): number[] {
  const on = kg.filter(onKiloGrid);
  return on.length > 0 && on.length * 2 >= kg.length ? on : kg;
}

/**
 * A weight that looks like pounds converted to kilos (90 lb is 40.82 kg): not a multiple of a quarter kilo, and on a
 * whole pound. Such a weight is a trace of another app and not a weight of the machine, so it is never learned.
 */
export function looksLikePounds(kg: number): boolean {
  if (Math.abs(kg * 4 - Math.round(kg * 4)) < 1e-6) return false;
  const pounds = kg / KG_PER_POUND;
  return Math.abs(Math.round(pounds) * KG_PER_POUND - kg) <= 0.03 && Math.round(pounds) > 0;
}

/**
 * The weights of a stack as learned from what was used on it. Inside the used range exactly those weights, and a gap
 * of more than twice the profile step filled with steps (a proposal of 70 between 40 and 80 is 70, not 80). Beyond
 * the range steps up to the ceiling. The step is the smallest gap between used weights that occurs at least twice and
 * is not under half the profile step; otherwise the profile step. Undefined when nothing usable was used.
 * `fillGaps: false` is for the stands of a machine: inside the range exactly the stands, never a weight in between
 * (7, 14, 23, 32 gets no 9.5).
 */
export function learnedStack(usedKg: number[], profileStepKg: number, opts: { fillGaps?: boolean } = {}): number[] | undefined {
  // Stands are already checked when they were kept (a pound range in kilos stays), so no filter here.
  if (opts.fillGaps === false) {
    const learned = [...new Set(usedKg.filter((w) => Number.isFinite(w) && w > 0).map(r2))].sort((a, b) => a - b);
    return learned.length > 0 ? stackFromLearned(learned, profileStepKg) : undefined;
  }
  // Off the kilo grid only when most weights are on it (withoutKiloTraces): your own 22.7 on a 2.3 kg stack stays.
  const used = withoutKiloTraces([...new Set(usedKg.filter((w) => Number.isFinite(w) && w > 0).map(r2))]
    .filter((w) => hasOneDecimalAtMost(w) && !looksLikePounds(w)))
    .sort((a, b) => a - b);
  if (used.length === 0) return undefined;
  const gaps = new Map<number, number>();
  for (let i = 1; i < used.length; i++) {
    const gap = r2(used[i] - used[i - 1]);
    if (gap >= profileStepKg / 2 - 1e-9 && gap <= 2 * profileStepKg + 1e-9) gaps.set(gap, (gaps.get(gap) ?? 0) + 1);
  }
  const repeated = [...gaps].filter(([, n]) => n >= 2).map(([g]) => g);
  const step = repeated.length > 0 ? Math.min(...repeated) : profileStepKg;
  const inside: number[] = [];
  for (let i = 0; i < used.length; i++) {
    inside.push(used[i]);
    if (i + 1 < used.length && used[i + 1] - used[i] > 2 * profileStepKg + 1e-9) {
      for (let w = r1(used[i] + step); w < used[i + 1] - 1e-9; w = r1(w + step)) inside.push(w);
    }
  }
  const below: number[] = [];
  for (let k = 1; ; k++) {
    const w = r1(used[0] - k * step);
    if (w < step - 1e-9) break;
    below.unshift(w);
  }
  const above: number[] = [];
  for (let k = 1; ; k++) {
    const w = r1(used[used.length - 1] + k * step);
    if (w > LEARNED_CEILING_KG + 1e-9) break;
    above.push(w);
  }
  return [...below, ...inside, ...above];
}

// The stands as they are, with steps below the lightest and above the heaviest: the first and the last gap between
// stands (never under half the profile step), with one stand the profile step.
function stackFromLearned(learned: number[], profileStepKg: number): number[] {
  const sane = (gap: number) => (gap >= profileStepKg / 2 - 1e-9 ? gap : profileStepKg);
  const first = learned.length > 1 ? sane(r2(learned[1] - learned[0])) : profileStepKg;
  const last = learned.length > 1 ? sane(r2(learned[learned.length - 1] - learned[learned.length - 2])) : profileStepKg;
  const below: number[] = [];
  for (let k = 1; ; k++) {
    const w = r2(learned[0] - k * first);
    if (w < 0.25 - 1e-9 || w < first - 1e-9) break;
    below.unshift(w);
  }
  const above: number[] = [];
  for (let k = 1; ; k++) {
    const w = r2(learned[learned.length - 1] + k * last);
    if (w > LEARNED_CEILING_KG + 1e-9) break;
    above.push(w);
  }
  return [...below, ...learned, ...above];
}

/**
 * The weights you really used, cleaned the same way as for a learned stack, ascending. Undefined when there are none.
 */
export function usedOnlyWeights(usedKg: number[] | undefined): number[] | undefined {
  const used = withoutKiloTraces([...new Set((usedKg ?? []).filter((w) => Number.isFinite(w) && w > 0).map(r2))]
    .filter((w) => hasOneDecimalAtMost(w) && !looksLikePounds(w)))
    .sort((a, b) => a - b);
  return used.length > 0 ? used : undefined;
}

// The rack of two dumbbells together: every weight doubled, so the weights are the sums of two equal dumbbells from
// the rack (steps of twice the step).
function totalRack(d: DumbbellRack): DumbbellRack {
  const twice = (n: number) => r2(2 * n);
  return {
    startKg: twice(d.startKg), stepKg: twice(d.stepKg), upToKg: twice(d.upToKg), thenStepKg: twice(d.thenStepKg), maxKg: twice(d.maxKg),
    ...(d.offKg ? { offKg: d.offKg.map(twice) } : {}), ...(d.extraKg ? { extraKg: d.extraKg.map(twice) } : {}),
  };
}

/**
 * The gym profile as it counts for an exercise logged as the total of two dumbbells. The load for the estimate stays
 * what was logged.
 */
export function profileFor(profile: GymProfile, dumbbellTotal: boolean | undefined): GymProfile {
  return dumbbellTotal ? { ...profile, dumbbells: totalRack(profile.dumbbells) } : profile;
}

/**
 * Whether this exercise is logged as the total of two dumbbells. "Vanzelf herkennen": only when the log holds a
 * weight above the heaviest dumbbell of the rack and at most twice that, which one dumbbell cannot be. A weight the
 * rack just lacks stays a weight per dumbbell, because gyms have more dumbbells than a profile lists.
 */
export function dumbbellsAsTotal(exercise: Exercise | undefined, mode: DumbbellLog, profile: GymProfile, loggedKg: number[] | undefined): boolean {
  if (exercise?.resistance !== 'dumbbell' || exercise.oneDumbbell) return false;
  if (mode === 'each') return false;
  if (mode === 'total') return true;
  // A dumbbell you took off the rack does not lower this, or an old weight would turn into a total of two.
  // A loose heavy one explains only its own weight, or it would hide the totals between the series and itself.
  const { maxKg, extraKg = [] } = profile.dumbbells;
  const max = Math.max(maxKg, ...extraKg);
  return (loggedKg ?? []).some((w) => w > maxKg + 0.1 && w <= 2 * max + 0.1 && !extraKg.some((own) => Math.abs(own - w) <= 0.1));
}

/** The weights a set list really used, for `usedKg`. */
export function usedWeights(sets: { weightKg?: number }[]): number[] {
  return sets.map((s) => s.weightKg ?? 0).filter((w) => w > 0);
}

// The weights of the block, with the loose add-ons of this machine on top (every combination, each at most once). The
// weights you used are first taken back to the block, so 72.3 used once does not make 74.6 a candidate.
function externalWeights(exercise: Exercise | undefined, profile: GymProfile, ctx: WeightContext): number[] {
  const addOns = addOnsFor(profile, exercise);
  if (addOns.length === 0 || !hasStack(exercise)) return blockWeights(exercise, profile, ctx);
  const isBlock = blockPredicate(profile, exercise, stepFor(exercise, profile));
  const usedKg = ctx.usedKg?.map((w) => splitAddOn(w, addOns, isBlock)?.baseKg ?? w);
  return withAddOnWeights(blockWeights(exercise, profile, { ...ctx, usedKg }), addOns);
}

function blockWeights(exercise: Exercise | undefined, profile: GymProfile, ctx: WeightContext): number[] {
  const res = exercise?.resistance;
  // Weights you typed in for this machine in this gym go before everything else, in every choice of "Gewichten van
  // toestellen" (machineWeights.ts).
  const own = ownWeightsFor(profile, exercise);
  if (own) return own;
  switch (res) {
    case 'barbell': {
      const bar = barFor(profile, ctx.lastExternalKg);
      return [bar, ...plateSums(profile.platesKg).map((s) => r2(bar + 2 * s))];
    }
    case 'machine_plates': {
      // With an own weight and way of loading: the own weight plus the plates, a pair at a time or one by one.
      const setup = exercise ? machineSetupOf(profile, exercise.id) : undefined;
      const base = setup?.baseKg ?? 0;
      const count = platesInNumber(setup);
      // All plates in one sum, so the list has to reach as far as two sides do.
      const sums = isOneTotal(setup) ? plateSums(profile.platesKg, 300) : plateSums(profile.platesKg);
      return [...(base > 0 ? [base] : []), ...sums.map((s) => r2(base + count * s))];
    }
    case 'dumbbell': {
      return dumbbellWeights(profile.dumbbells);
    }
    case 'pack_or_vest':
      return multiples(1, 0, 60);
    case 'bodyweight':
      // Extra weight on a belt or vest: in steps of the smallest plate pair.
      return [0, ...multiples(Math.min(...profile.platesKg) * 2, Math.min(...profile.platesKg) * 2, 100)];
    case 'assisted_bodyweight':
      return multiples(stepFor(exercise, profile), 0, 200);
    default: {
      // A cable or a stack with stands (learnedWeights.ts): the stands, never filled in between. "Stappen van je
      // profiel" still ignores them (a closed list `only` came in through `own` above).
      const learned = (res === 'cable' || res === 'machine_stack') && exercise ? cleanLearnedWeights(profile.exerciseStandsKg?.[exercise.id]) : undefined;
      if (learned && learned.kg.length > 0 && ctx.stackWeights !== 'profile') {
        const kg = withoutKiloTraces(learned.kg);
        if (ctx.stackWeights === 'used_only') return [...new Set([...kg, ...withoutKiloTraces(ctx.usedKg ?? [])])].sort((a, b) => a - b);
        const fromLearned = learnedStack(kg, stepFor(exercise, profile), { fillGaps: false });
        if (fromLearned) return fromLearned;
      }
      // A cable or a stack that was used before: the weights it really has.
      if ((res === 'cable' || res === 'machine_stack') && ctx.stackWeights === 'used_only') {
        const only = usedOnlyWeights(ctx.usedKg);
        if (only) return only;
      } else if ((res === 'cable' || res === 'machine_stack') && ctx.stackWeights !== 'profile' && ctx.usedKg && ctx.usedKg.length > 0) {
        const learned = learnedStack(ctx.usedKg, stepFor(exercise, profile));
        if (learned) return learned;
      }
      // Cable, machine with a stack, and an exercise the list does not know.
      return multiples(stepFor(exercise, profile), stepFor(exercise, profile), 400);
    }
  }
}

// How many dumbbells are in the hands for one logged weight when a share of the body weight is part of the load: two
// for a weight per dumbbell, one when the total of two is logged, and for an exercise with one dumbbell. Without a
// share of the body weight the unit does not matter.
function handsFactor(exercise: Exercise | undefined, dumbbellTotal: boolean): number {
  if (exercise?.resistance !== 'dumbbell' || exercise.oneDumbbell || exercise.bodyweightFraction === undefined) return 1;
  return dumbbellTotal ? 1 : 2;
}

/**
 * The load of a weight that is written down. Undefined when the load cannot be known (a share of the body weight
 * without a body weight) or is not positive.
 */
export function loadFromExternal(exercise: Exercise | undefined, externalKg: number, bodyKg: number | undefined, dumbbellTotal = false): number | undefined {
  const f = exercise?.bodyweightFraction;
  let load: number;
  if (f === undefined) {
    if (exercise?.resistance === 'bodyweight' || exercise?.resistance === 'assisted_bodyweight') return undefined;
    load = externalKg;
  } else {
    if (bodyKg === undefined) return undefined;
    load = exercise?.resistance === 'assisted_bodyweight' ? f * bodyKg - Math.abs(externalKg) : f * bodyKg + handsFactor(exercise, dumbbellTotal) * externalKg;
  }
  return load > 0 ? load : undefined;
}

/** The weight to write down for a load. The reverse of loadFromExternal. */
export function externalFromLoad(exercise: Exercise | undefined, loadKg: number, bodyKg: number | undefined, assistSign = -1, dumbbellTotal = false): number | undefined {
  const f = exercise?.bodyweightFraction;
  if (f === undefined) return loadKg;
  if (bodyKg === undefined) return undefined;
  if (exercise?.resistance === 'assisted_bodyweight') return assistSign * Math.max(0, f * bodyKg - loadKg);
  return (loadKg - f * bodyKg) / handsFactor(exercise, dumbbellTotal);
}

/**
 * The weights of this machine in this gym, with the context built in one place: the profile with the choice for
 * dumbbells (profileFor) and the same context for both.
 */
export function gymCandidates(exercise: Exercise | undefined, profile: GymProfile, ctx: WeightContext): Candidate[] | undefined {
  return candidatesFor(exercise, profileFor(profile, ctx.dumbbellTotal), ctx);
}

/** All the weights that can be put on, ascending by load. Undefined when the loads cannot be known. */
export function candidatesFor(exercise: Exercise | undefined, profile: GymProfile, ctx: WeightContext): Candidate[] | undefined {
  const assistSign = ctx.lastExternalKg !== undefined && ctx.lastExternalKg > 0 ? 1 : -1;
  const list: Candidate[] = [];
  for (const w of externalWeights(exercise, profile, ctx)) {
    const external = exercise?.resistance === 'assisted_bodyweight' ? assistSign * w : w;
    const load = loadFromExternal(exercise, external, ctx.bodyKg, ctx.dumbbellTotal);
    if (load !== undefined) list.push({ externalKg: external, loadKg: load });
  }
  list.sort((a, b) => a.loadKg - b.loadKg);
  return list.length > 0 ? list : undefined;
}

/** The candidate closest to a weight that was logged. */
export function nearestIndex(candidates: Candidate[], externalKg: number): number {
  let best = 0;
  for (let i = 1; i < candidates.length; i++) {
    if (Math.abs(candidates[i].externalKg - externalKg) < Math.abs(candidates[best].externalKg - externalKg)) best = i;
  }
  return best;
}

/** The gap to the neighbours of a candidate: what "one step" means there. */
export function stepAt(candidates: Candidate[], index: number): number {
  const up = candidates[index + 1] ? Math.abs(candidates[index + 1].externalKg - candidates[index].externalKg) : 0;
  const down = candidates[index - 1] ? Math.abs(candidates[index].externalKg - candidates[index - 1].externalKg) : 0;
  return Math.max(up, down);
}
