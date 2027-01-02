// "Verkorte versie": what to do of a strength training when there is less time. It picks the number of sets per
// exercise that leaves every muscle of the day as much as possible of what the whole training does for it, and puts
// exercises for other muscles in turns when that makes more fit. It only looks at the training that is open.

import type { Exercise, MuscleGroup } from '../../../models/exercise';
import type { SessionLog } from '../../../models/training';
import { effectiveStrengthData } from '../exercises/exerciseCorrection';
import { weightOf } from '../muscles/muscleVolume';
import { isWorkSet } from './workSets';
import { isCompound } from './warmup';
import { shareMuscles } from './muscleShare';
import type { SupersetPair } from './superset';

export const SHORT_MINUTES = [15, 30, 45, 60] as const;

/** Per slot how many work sets stay; 0 is not today. Absent: all of them. */
export type ShortSets = Readonly<Record<string, number>>;

export interface ShortExercise {
  slot: string;
  exercise?: Exercise;
  // The work sets in the whole training, and how many of those are ticked.
  full: number;
  done: number;
  // Something of it is ticked, so it cannot go to "Niet vandaag" any more.
  begun: boolean;
}

export interface ShortInput {
  exercises: readonly ShortExercise[];
  // The supersets you made yourself. They always stay, as long as both exercises do.
  own: readonly SupersetPair[];
  minutesPerSet: number;
}

export interface ShortChoice {
  minutes: number;
  // "Om en om": exercises for other muscles may be done in turns.
  turns: boolean;
}

// Minutes from one ticked set to the next, rest included, when your own logs cannot tell.
const SET_MINUTES = 2.7;
// A round of two sets in turns and the warm-up of a part of the body are estimates: nobody measured them here.
const ROUND_SHARE = 1.4;
const WARMUP_MINUTES = 1.5;
// Half a minute over still counts as fitting.
const SLACK = 0.5;
// Fewer sets than this are not worth walking to a machine for.
const MIN_SETS = 2;

type GroupId = 'chest' | 'back' | 'quads' | 'hamstrings' | 'glutes' | 'shoulders' | 'biceps' | 'triceps' | 'calves' | 'core' | 'shins' | 'hips' | 'forearms' | 'traps';
// The weight says what goes first when not everything fits: the big muscles, which the small ones work along with.
const GROUPS: readonly { id: GroupId; muscles: readonly MuscleGroup[]; weight: number }[] = [
  { id: 'chest', muscles: ['chest'], weight: 3 },
  { id: 'back', muscles: ['lats', 'upper_back'], weight: 3 },
  { id: 'quads', muscles: ['quadriceps'], weight: 3 },
  { id: 'hamstrings', muscles: ['hamstrings'], weight: 3 },
  { id: 'glutes', muscles: ['glutes'], weight: 2 },
  { id: 'shoulders', muscles: ['front_delts', 'side_delts', 'rear_delts'], weight: 1 },
  { id: 'biceps', muscles: ['biceps'], weight: 1 },
  { id: 'triceps', muscles: ['triceps'], weight: 1 },
  { id: 'calves', muscles: ['calves'], weight: 1 },
  { id: 'core', muscles: ['core', 'lower_back'], weight: 1 },
  { id: 'shins', muscles: ['tibialis'], weight: 0.5 },
  { id: 'hips', muscles: ['hip_abductors', 'hip_adductors'], weight: 0.5 },
  { id: 'forearms', muscles: ['forearms'], weight: 0.5 },
  { id: 'traps', muscles: ['traps'], weight: 0.5 },
];
/** Below this share a muscle is hardly trained today. Lifting every muscle above it comes before more for one that has enough. */
export const LOW_SHARE = 0.3;
const enough = (share: number): number => Math.min(1, share / LOW_SHARE);
// Keeping the first big exercise, and big exercises above small ones, only decides between near equals.
const OPENER_BONUS = 0.3;
const BIG_SET_BONUS = 0.01;

export interface ShortMuscle {
  id: GroupId;
  // Of what the whole training does for it, 0 to 1.
  share: number;
}

export interface ShortView {
  minutes: number;
  sets: number;
  fullSets: number;
  // What you do today, in order; two slots together are done in turns.
  today: readonly (readonly string[])[];
  notToday: readonly string[];
  muscles: readonly ShortMuscle[];
}

const isMain = (e: Exercise | undefined, m: MuscleGroup): boolean => !!e && weightOf(e, m) >= 1;
const meanWeight = (e: Exercise, muscles: readonly MuscleGroup[]): number => muscles.reduce((n, m) => n + weightOf(e, m), 0) / muscles.length;
const isBig = (x: ShortExercise): boolean => !!x.exercise && isCompound(x.exercise);

// Only the muscles this training is for: a muscle that merely helps along gets no bar of its own.
function dayGroups(list: readonly ShortExercise[]) {
  return GROUPS.flatMap((g) => {
    const muscles = g.muscles.filter((m) => list.some((x) => x.full > 0 && isMain(x.exercise, m)));
    return muscles.length > 0 ? [{ ...g, per: list.map((x) => (x.exercise ? meanWeight(x.exercise, muscles) : 0)) }] : [];
  });
}

// The part of the body a big exercise warms up; a small one needs no warm-up of its own.
const partOf = ({ exercise: e }: ShortExercise): string | undefined => (!e || !isCompound(e) ? undefined : e.loadsLegs ? 'leg' : e.pattern.startsWith('push') ? 'push' : 'pull');

function reckoner(input: ShortInput) {
  const list = input.exercises;
  const groups = dayGroups(list);
  const fullVolume = groups.map((g) => list.reduce((n, x, i) => n + x.full * g.per[i], 0));
  // An exercise we know no muscles of would never be worth a minute, so it counts for itself.
  const alone = list.map((_, i) => !groups.some((g) => g.per[i] >= 0.5));
  const opener = list.findIndex(isBig);
  const at = (slot: string) => list.findIndex((x) => x.slot === slot);
  const own = input.own.map(([a, b]) => [at(a), at(b)] as const).filter((p) => !p.includes(-1));
  const warm = new Set(list.flatMap((x) => (x.done > 0 ? [partOf(x)] : [])));
  const round = input.minutesPerSet * ROUND_SHARE;

  const shares = (c: readonly number[]) => groups.map((g, j) => Math.min(1, c.reduce((n, k, i) => n + k * g.per[i], 0) / fullVolume[j]));
  const score = (c: readonly number[]): number =>
    shares(c).reduce((n, s, j) => n + groups[j].weight * Math.sqrt(s) + enough(s), 0)
    + c.reduce((n, k, i) => n + (alone[i] && list[i].full > 0 ? Math.sqrt(k / list[i].full) : 0) + (isBig(list[i]) ? BIG_SET_BONUS * k : 0), 0)
    + (c[opener] ? OPENER_BONUS : 0);

  // The minutes that are left: ticked sets cost nothing any more.
  const plan = (c: readonly number[], turns: boolean, goal: number): { minutes: number; pairs: (readonly [number, number])[] } => {
    const open = c.map((k, i) => Math.max(0, k - list[i].done));
    const fixed = own.filter(([a, b]) => c[a] > 0 && c[b] > 0);
    const gain = (a: number, b: number) => Math.min(open[a], open[b]) * (2 * input.minutesPerSet - round);
    const cold = new Set(list.flatMap((x, i) => (c[i] > 0 && !warm.has(partOf(x)) ? [partOf(x)] : [])));
    cold.delete(undefined);
    let minutes = open.reduce((n, k) => n + k * input.minutesPerSet, 0) + cold.size * WARMUP_MINUTES - fixed.reduce((n, [a, b]) => n + gain(a, b), 0);
    if (!turns) return { minutes, pairs: fixed };
    const free = open.flatMap((k, i) => (k > 0 && list[i].exercise && !fixed.some((p) => p.includes(i)) ? [i] : []));
    const best = bestPairs(free, (a, b) => (shareMuscles(list[a].exercise, list[b].exercise) ? 0 : gain(a, b)));
    // The fewest that make it fit, those that save most first.
    const pairs = [...fixed];
    for (const [a, b] of [...best.pairs].sort((p, q) => gain(...q) - gain(...p))) {
      if (minutes <= goal + SLACK) break;
      pairs.push([a, b]);
      minutes -= gain(a, b);
    }
    return { minutes, pairs };
  };
  // Turns cost some air and a second machine, so they only come when they buy something.
  const planned = (c: readonly number[], choice: ShortChoice) => plan(c, choice.turns, choice.minutes);
  return { list, groups, shares, score, planned };
}

// The pairs that save the most minutes together. Each exercise is in one pair at most.
function bestPairs(free: readonly number[], gainOf: (a: number, b: number) => number): { gain: number; pairs: (readonly [number, number])[] } {
  const memo = new Map<number, { gain: number; pairs: (readonly [number, number])[] }>();
  const go = (left: number): { gain: number; pairs: (readonly [number, number])[] } => {
    const first = free.findIndex((_, i) => left & (1 << i));
    if (first < 0) return { gain: 0, pairs: [] };
    const known = memo.get(left);
    if (known) return known;
    const rest = left & ~(1 << first);
    let best = go(rest);
    for (let j = first + 1; j < free.length; j++) {
      if (!(rest & (1 << j))) continue;
      const gain = gainOf(free[first], free[j]);
      if (gain <= 0) continue;
      const after = go(rest & ~(1 << j));
      if (after.gain + gain > best.gain + 1e-9) best = { gain: after.gain + gain, pairs: [[free[first], free[j]], ...after.pairs] };
    }
    memo.set(left, best);
    return best;
  };
  return go((1 << free.length) - 1);
}

const put = (c: readonly number[], i: number, n: number): number[] => c.map((k, j) => (j === i ? n : k));

const countsOf = (input: ShortInput, sets: ShortSets): number[] => input.exercises.map((x) => Math.max(x.done, Math.min(x.full, sets[x.slot] ?? x.full)));
const setsOfCounts = (input: ShortInput, c: readonly number[]): ShortSets => Object.fromEntries(input.exercises.map((x, i) => [x.slot, c[i]]));

// What an exercise can be brought to: gone, or at least two sets; never below what is ticked.
function optionsOf(x: ShortExercise): number[] {
  const low = Math.min(x.full, Math.max(MIN_SETS, x.done));
  const some = Array.from({ length: x.full - low + 1 }, (_, i) => low + i);
  return x.begun || x.done > 0 || low === 0 ? some : [0, ...some];
}

/**
 * The proposal for this many minutes. It starts at as little as possible and keeps making the best change of one or
 * two exercises that still fits, until none is better.
 */
export function proposeShort(input: ShortInput, choice: ShortChoice): ShortSets {
  const r = reckoner(input);
  const options = input.exercises.map(optionsOf);
  let now = options.map((o) => o[0]);
  const fits = (c: readonly number[]) => r.planned(c, choice).minutes <= choice.minutes + SLACK;
  for (;;) {
    let best = now;
    let bestScore = r.score(now) + 1e-9;
    const look = (c: number[]) => {
      const s = r.score(c);
      if (s > bestScore && fits(c)) [best, bestScore] = [c, s + 1e-9];
    };
    options.forEach((oi, i) => oi.forEach((a) => {
      const one = put(now, i, a);
      look(one);
      for (let j = i + 1; j < options.length; j++) for (const b of options[j]) if (a !== now[i] && b !== now[j]) look(put(one, j, b));
    }));
    if (best === now) return setsOfCounts(input, now);
    now = best;
  }
}

/** What the sheet shows of these sets. */
export function viewShort(input: ShortInput, sets: ShortSets, choice: ShortChoice): ShortView {
  const r = reckoner(input);
  const c = countsOf(input, sets);
  const { minutes, pairs } = r.planned(c, choice);
  const slot = (i: number) => r.list[i].slot;
  const shares = r.shares(c);
  return {
    minutes: Math.round(minutes),
    sets: c.reduce((n, k) => n + k, 0),
    fullSets: r.list.reduce((n, x) => n + x.full, 0),
    today: c.flatMap((k, i) => {
      if (k === 0) return [];
      const pair = pairs.find((p) => p.includes(i));
      if (!pair) return [[slot(i)]];
      return Math.min(...pair) === i ? [[slot(i), slot(Math.max(...pair))]] : [];
    }),
    notToday: c.flatMap((k, i) => (k === 0 && r.list[i].full > 0 ? [slot(i)] : [])),
    muscles: r.groups.map((g, j) => ({ id: g.id, share: shares[j] })),
  };
}

/** You move one exercise yourself; the others stay as they are. Coming back it gets the sets that still fit, at least two. */
export function moveShort(input: ShortInput, sets: ShortSets, choice: ShortChoice, slot: string, to: 'today' | 'notToday'): ShortSets {
  const i = input.exercises.findIndex((x) => x.slot === slot);
  const x = input.exercises[i];
  const now = countsOf(input, sets);
  if (!x || (to === 'notToday') === (now[i] === 0) || (to === 'notToday' && x.begun)) return sets;
  if (to === 'notToday') return setsOfCounts(input, put(now, i, 0));
  const r = reckoner(input);
  const some = optionsOf(x).filter((n) => n > 0);
  const fitting = some.filter((n) => r.planned(put(now, i, n), choice).minutes <= choice.minutes + SLACK);
  return setsOfCounts(input, put(now, i, fitting.at(-1) ?? some[0]));
}

/** Whether anything is taken away. */
export const isShorter = (input: ShortInput, sets: ShortSets): boolean => countsOf(input, sets).some((k, i) => k < input.exercises[i].full);

// Gaps outside this are a break or sets you ticked together, not the pace of a training.
const GAP_MINUTES = { min: 0.5, max: 8 };
const PACE = { logs: 10, gaps: 20, min: 1.5, max: 4.5 };

/** Your own minutes from one set to the next, out of the moments you ticked them in your last trainings. */
export function ownMinutesPerSet(logs: readonly SessionLog[]): number {
  const gaps = logs
    .filter((l) => l.type === 'strength')
    .sort((a, b) => b.completedDate.localeCompare(a.completedDate))
    .slice(0, PACE.logs)
    .flatMap((l) => {
      // Sets in turns go faster and are reckoned apart.
      const sets = (effectiveStrengthData(l) ?? []).flatMap((e) => e.sets).flatMap((s) => (isWorkSet(s) && s.at ? [{ at: Date.parse(s.at), turns: !!s.superset }] : [])).sort((a, b) => a.at - b.at);
      return sets.slice(1).flatMap((s, i) => (s.turns || sets[i].turns ? [] : [(s.at - sets[i].at) / 60_000]));
    })
    .filter((m) => m >= GAP_MINUTES.min && m <= GAP_MINUTES.max);
  if (gaps.length < PACE.gaps) return SET_MINUTES;
  const middle = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)];
  return Math.max(PACE.min, Math.min(PACE.max, middle));
}
