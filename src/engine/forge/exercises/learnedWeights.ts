// A machine weight is a weight that exists on a machine with a stack in this gym, because you used it. It is stored
// in the gym profile and never in a log.
// A key in `exerciseStandsKg`, also with an empty list, means "already read in from your trainings", so a weight you
// removed does not come back. Without a key an old list or range stays a closed list until you touch the machine;
// then it turns into machine weights with `only` at once.

import type { Exercise } from '../../../models/exercise';
import { forgeOwnKg, type WorkoutExercise, type WorkoutRow } from '../session/forgeWorkout/workoutRow';
import { addOnsFor, cleanMachineList, cleanWeightRanges, countsForProfile, hasStack, rangeWeights, splitAddOn, type WeightRange } from './machineWeights';
import { exerciseKey } from '../program/strengthHistory';
import type { SessionLog } from '../../../models/training';
import { formatNumberNL } from '../../../utils/number';
import { looksLikePounds, onKiloGrid, withoutKiloTraces } from '../program/strengthWeights';
import { LEARNED_WEIGHT_LIMITS, cleanLearnedWeights, type LearnedWeightList } from '../program/strengthSettings/weightLists';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { GymProfile } from '../program/strengthSettings/gymProfile';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import type { StackWeights } from '../program/strengthSettings/strengthChoices';
import { r2 } from '../../../utils/round';
import { effectiveStrengthData } from './exerciseCorrection';
import { effectiveGymProfileId } from './gymCorrection';

export { LEARNED_WEIGHT_LIMITS };

// `stored`: there is a key. Without one the old list and range give the weights, as a closed list (`only`).
export interface LearnedWeights {
  kg: number[];
  only: boolean;
  stored: boolean;
}

function oldWeightsOf(profile: GymProfile, exerciseId: string): number[] {
  const all = new Set<number>(cleanMachineList(profile.exerciseWeightsKg?.[exerciseId]) ?? []);
  for (const r of cleanWeightRanges(profile.exerciseWeightRanges?.[exerciseId]) ?? []) for (const w of rangeWeights(r)) all.add(r2(w));
  return [...all].sort((a, b) => a - b);
}

const storedOf = (profile: GymProfile, exerciseId: string): LearnedWeightList | undefined => cleanLearnedWeights(profile.exerciseStandsKg?.[exerciseId]);

/**
 * Undefined for everything without a stack: bar, dumbbell, plate machine, vest, own weight and the help of an
 * assisted machine.
 */
export function learnedWeightsFor(profile: GymProfile, exercise: Exercise | undefined): LearnedWeights | undefined {
  if (!exercise || !hasStack(exercise)) return undefined;
  const stored = storedOf(profile, exercise.id);
  if (stored) return { kg: stored.kg, only: !!stored.only, stored: true };
  const old = oldWeightsOf(profile, exercise.id);
  return { kg: old, only: old.length > 0, stored: false };
}

// Also removes the old list and range, of this machine only.
function withLearnedWeightList(profile: GymProfile, exerciseId: string, list: LearnedWeightList): GymProfile {
  const { exerciseWeightsKg, exerciseWeightRanges, exerciseStandsKg, ...rest } = profile;
  const lists = { ...(exerciseWeightsKg ?? {}) };
  const ranges = { ...(exerciseWeightRanges ?? {}) };
  delete lists[exerciseId];
  delete ranges[exerciseId];
  const learned = { ...(exerciseStandsKg ?? {}), [exerciseId]: { kg: list.kg, ...(list.only ? { only: true } : {}) } };
  return {
    ...rest,
    ...(Object.keys(lists).length > 0 ? { exerciseWeightsKg: lists } : {}),
    ...(Object.keys(ranges).length > 0 ? { exerciseWeightRanges: ranges } : {}),
    exerciseStandsKg: learned,
  };
}

// Above zero, at most one decimal and not a pound weight.
type WeightSkip = 'zero' | 'range' | 'decimals' | 'pounds';
function weightProblem(weightKg: number): WeightSkip | undefined {
  if (!Number.isFinite(weightKg) || weightKg <= 0) return 'zero';
  const w = r2(weightKg);
  if (w < LEARNED_WEIGHT_LIMITS.minKg || w > LEARNED_WEIGHT_LIMITS.maxKg) return 'range';
  if (Math.abs(w * 10 - Math.round(w * 10)) > 1e-6) return 'decimals';
  if (looksLikePounds(w)) return 'pounds';
  return undefined;
}

// Such as 70 + 2.3.
const isLearnedPlusAddOn = (profile: GymProfile, exercise: Exercise, kg: number[], weightKg: number): boolean =>
  !!splitAddOn(weightKg, addOnsFor(profile, exercise), (w) => kg.includes(w));

/**
 * The first time a machine opens, the weights you used there become its weights, once. With more than the maximum the
 * ones you used most stay. Undefined when there is nothing to do: no stack, already a key, or an old list or range.
 * Without used weights it stores an empty key, because that counts as read in too.
 */
export function seedLearnedWeights(profile: GymProfile, exercise: Exercise | undefined, usedKg: number[] | undefined): GymProfile | undefined {
  if (!exercise || !hasStack(exercise)) return undefined;
  if (storedOf(profile, exercise.id)) return undefined;
  if (oldWeightsOf(profile, exercise.id).length > 0) return undefined;
  const counts = new Map<number, number>();
  const usable = (usedKg ?? []).filter((w) => !weightProblem(w)).map(r2);
  // Traces of another unit between kilo weights do not become machine weights.
  const kiloOnly = new Set(withoutKiloTraces(usable));
  for (const w of usable) {
    if (!kiloOnly.has(w)) continue;
    counts.set(r2(w), (counts.get(r2(w)) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([w]) => w);
  const kg: number[] = [];
  // Lightest first, so that 70 is known when 72.3 has to be recognised as 70 with an add-on.
  for (const w of [...ranked].sort((a, b) => a - b)) if (!isLearnedPlusAddOn(profile, exercise, kg, w)) kg.push(w);
  const keep = new Set(ranked.filter((w) => kg.includes(w)).slice(0, LEARNED_WEIGHT_LIMITS.maxCount));
  return withLearnedWeightList(profile, exercise.id, { kg: kg.filter((w) => keep.has(w)) });
}

export type LearnSkip = 'no_stack' | WeightSkip | 'known' | 'add_on' | 'full';

export type LearnResult = { ok: true; profile: GymProfile; kg: number } | { ok: false; reason: LearnSkip };

/**
 * An old list or range of the machine turns into machine weights at once; when that does not fit within the maximum,
 * everything stays as it was. Warm-up sets count too: the caller passes what `weightLearnedAtTick` gives.
 */
export function learnMachineWeight(profile: GymProfile, exercise: Exercise | undefined, weightKg: number): LearnResult {
  if (!exercise || !hasStack(exercise)) return { ok: false, reason: 'no_stack' };
  const problem = weightProblem(weightKg);
  if (problem) return { ok: false, reason: problem };
  const w = r2(weightKg);
  const now = learnedWeightsFor(profile, exercise) ?? { kg: [], only: false, stored: false };
  if (now.kg.includes(w)) return { ok: false, reason: 'known' };
  if (isLearnedPlusAddOn(profile, exercise, now.kg, w)) return { ok: false, reason: 'add_on' };
  if (now.kg.length >= LEARNED_WEIGHT_LIMITS.maxCount) return { ok: false, reason: 'full' };
  const kg = [...now.kg, w].sort((a, b) => a - b);
  return { ok: true, profile: withLearnedWeightList(profile, exercise.id, { kg, only: now.only }), kg: w };
}

/**
 * Removes only this weight. The key stays, so that it does not come back from your logs. Undefined when it is not
 * there.
 */
export function forgetMachineWeight(profile: GymProfile, exercise: Exercise | undefined, weightKg: number): GymProfile | undefined {
  const now = learnedWeightsFor(profile, exercise);
  if (!exercise || !now) return undefined;
  const w = r2(weightKg);
  if (!now.kg.includes(w)) return undefined;
  // An old list or range can be longer than the maximum. It would not fit, so everything stays as it was.
  if (now.kg.length - 1 > LEARNED_WEIGHT_LIMITS.maxCount) return undefined;
  return withLearnedWeightList(profile, exercise.id, { kg: now.kg.filter((x) => x !== w), only: now.only });
}

// The other gyms stay equal.
function withActive(raw: StrengthSettings | undefined, next: GymProfile): StrengthSettings {
  const activeId = resolveStrengthSettings(raw).profile.id;
  const stored = raw?.profiles ?? [];
  const profiles = stored.some((p) => p.id === activeId) ? stored.map((p) => (p.id === activeId ? next : p)) : [next, ...stored];
  return { ...raw, activeProfileId: activeId, profiles };
}

// `remember` is the setting "Standen onthouden". When it is off, nothing is read in and nothing remembered.
export type LearnedAfterTick =
  | { kind: 'learned'; settings: StrengthSettings; kg: number }
  | { kind: 'seeded'; settings: StrengthSettings }
  | { kind: 'none'; reason: LearnSkip | 'off' };

export function learnedAfterTick(raw: StrengthSettings | undefined, exercise: Exercise | undefined, weightKg: number | undefined, opts: { remember: boolean; usedKg?: number[] }): LearnedAfterTick {
  if (!opts.remember) return { kind: 'none', reason: 'off' };
  if (!exercise || !hasStack(exercise)) return { kind: 'none', reason: 'no_stack' };
  const profile = resolveStrengthSettings(raw).profile;
  const seeded = seedLearnedWeights(profile, exercise, opts.usedKg);
  const base = seeded ?? profile;
  const learned = learnMachineWeight(base, exercise, weightKg ?? 0);
  if (learned.ok) return { kind: 'learned', settings: withActive(raw, learned.profile), kg: learned.kg };
  if (seeded) return { kind: 'seeded', settings: withActive(raw, seeded) };
  return { kind: 'none', reason: learned.reason };
}

export function seedOnOpen(raw: StrengthSettings | undefined, exercise: Exercise | undefined, opts: { remember: boolean; usedKg?: number[] }): StrengthSettings | undefined {
  if (!opts.remember) return undefined;
  const seeded = seedLearnedWeights(resolveStrengthSettings(raw).profile, exercise, opts.usedKg);
  return seeded ? withActive(raw, seeded) : undefined;
}

export function withMachineWeightForgotten(raw: StrengthSettings | undefined, exercise: Exercise | undefined, weightKg: number): StrengthSettings | undefined {
  const next = forgetMachineWeight(resolveStrengthSettings(raw).profile, exercise, weightKg);
  return next ? withActive(raw, next) : undefined;
}


// MacroFactor converts pounds, so an imported weight off the kilo grid does not count. A weight logged in Forge does,
// because that is what the machine said.
const fromMacroFactor = (log: SessionLog): boolean =>
  log.source === 'macrofactor' || !!log.externalId?.startsWith('macrofactor:') || !!log.manualMeasured?.strength;

export function usedKgFromLogs(logs: SessionLog[], exercise: Exercise | undefined, profileId: string): number[] {
  if (!exercise || !hasStack(exercise)) return [];
  const out: number[] = [];
  for (const log of logs) {
    if (!countsForProfile(effectiveGymProfileId(log), profileId)) continue;
    const imported = fromMacroFactor(log);
    for (const entry of effectiveStrengthData(log) ?? []) {
      if (exerciseKey(entry.exerciseId, entry.exerciseName).key !== exercise.id) continue;
      for (const set of entry.sets) if (typeof set.weightKg === 'number' && set.weightKg > 0 && (!imported || onKiloGrid(set.weightKg))) out.push(set.weightKg);
    }
  }
  return out;
}

/** `tooMany`: above the maximum, and then nothing is merged. */
export function mergeLearnedWeights(now: number[], extra: number[]): { kg: number[]; tooMany: boolean } {
  const kg = [...new Set([...now, ...extra].filter((w) => Number.isFinite(w) && w >= LEARNED_WEIGHT_LIMITS.minKg && w <= LEARNED_WEIGHT_LIMITS.maxKg).map(r2))].sort((a, b) => a - b);
  return kg.length > LEARNED_WEIGHT_LIMITS.maxCount ? { kg: now, tooMany: true } : { kg, tooMany: false };
}

/**
 * Removes an old list or range of the machine; the key stays, also with an empty list. Undefined without a stack or
 * above the maximum.
 */
export function withLearnedWeightsSet(raw: StrengthSettings | undefined, exercise: Exercise | undefined, kg: number[], only: boolean): StrengthSettings | undefined {
  if (!exercise || !hasStack(exercise)) return undefined;
  const merged = mergeLearnedWeights([], kg);
  if (merged.tooMany) return undefined;
  const profile = resolveStrengthSettings(raw).profile;
  return withActive(raw, withLearnedWeightList(profile, exercise.id, { kg: merged.kg, only: only && merged.kg.length > 0 }));
}

/** The key stays, so that the machine is not read in from your logs again. */
export const withLearnedWeightsCleared = (raw: StrengthSettings | undefined, exercise: Exercise | undefined): StrengthSettings | undefined => withLearnedWeightsSet(raw, exercise, [], false);

// Exactly what a gym holds for one machine: machine weights, old list and old range, each of which can be missing.
export interface LearnedWeightsBefore {
  exerciseId: string;
  profileId: string;
  learned?: LearnedWeightList;
  weights?: number[];
  ranges?: WeightRange[];
}

export function machineSnapshot(profile: GymProfile, exerciseId: string): LearnedWeightsBefore {
  const learned = profile.exerciseStandsKg?.[exerciseId];
  const weights = profile.exerciseWeightsKg?.[exerciseId];
  const ranges = profile.exerciseWeightRanges?.[exerciseId];
  return { exerciseId, profileId: profile.id, ...(learned ? { learned } : {}), ...(weights ? { weights } : {}), ...(ranges ? { ranges } : {}) };
}

/** Gives the machine back exactly what the snapshot holds, also "no key". */
export function withMachineSnapshot(profile: GymProfile, before: LearnedWeightsBefore): GymProfile {
  const { exerciseWeightsKg, exerciseWeightRanges, exerciseStandsKg, ...rest } = profile;
  const put = <T,>(all: Record<string, T> | undefined, value: T | undefined): Record<string, T> | undefined => {
    const next = { ...(all ?? {}) };
    if (value === undefined) delete next[before.exerciseId];
    else next[before.exerciseId] = value;
    return Object.keys(next).length > 0 ? next : undefined;
  };
  const lists = put(exerciseWeightsKg, before.weights);
  const ranges = put(exerciseWeightRanges, before.ranges);
  const learned = put(exerciseStandsKg, before.learned);
  return { ...rest, ...(lists ? { exerciseWeightsKg: lists } : {}), ...(ranges ? { exerciseWeightRanges: ranges } : {}), ...(learned ? { exerciseStandsKg: learned } : {}) };
}

export function learnedWeightsBefore(raw: StrengthSettings | undefined, exercise: Exercise | undefined): LearnedWeightsBefore | undefined {
  return exercise && hasStack(exercise) ? machineSnapshot(resolveStrengthSettings(raw).profile, exercise.id) : undefined;
}

/**
 * Gives this machine back exactly what it had, also "no key"; then Forge reads it in again from your logs. Undefined
 * when another gym is active than at the clearing.
 */
export function withLearnedWeightsRestored(raw: StrengthSettings | undefined, before: LearnedWeightsBefore): StrengthSettings | undefined {
  const profile = resolveStrengthSettings(raw).profile;
  return profile.id === before.profileId ? withActive(raw, withMachineSnapshot(profile, before)) : undefined;
}

const kgNl = (n: number) => formatNumberNL(n, 2);

export const learnedNoteText = (kg: number, exerciseName: string): string => `Stand ${kgNl(kg)} kg onthouden voor ${exerciseName}.`;
export const LEARN_FIRST_TEXT = 'Tik het getal dat op het blok staat. Forge onthoudt het.';
export const LEARN_FAILED_TEXT = 'Opslaan duurde te lang of lukte niet. Kijk bij Standen per toestel.';
export const LEARNED_WIPED_TEXT = 'Standen gewist.';

export function learnedWeightsSummary(kg: number[], only: boolean): string {
  const text = kg.length <= 6 ? kg.map(kgNl).join(', ') : `${kgNl(kg[0])} tot ${kgNl(kg[kg.length - 1])} kg`;
  return only ? `${text}, alleen deze` : text;
}

export const learnedWeightCount = (profile: GymProfile, exercise: Exercise | undefined): number => learnedWeightsFor(profile, exercise)?.kg.length ?? 0;

/**
 * The weight of a row that you gave yourself, by typing or stepping. A weight Forge put there, also one that moved
 * along with an earlier set, says nothing about what the machine has.
 */
export function typedWeightKg(row: WorkoutRow | undefined): number | undefined {
  return row?.edited && row.weightKg !== forgeOwnKg(row) ? row.weightKg : undefined;
}

/**
 * The weight a ticked set teaches. With "Alleen wat je gebruikte" Forge offers nothing you did not use, and the stored
 * weights stand in for your logs, so there every ticked weight counts. Else only a typed one.
 */
export function weightLearnedAtTick(row: WorkoutRow | undefined, stackWeights: StackWeights): number | undefined {
  return stackWeights === 'used_only' ? row?.weightKg : typedWeightKg(row);
}

/** The typed weights of the sets that ticking everything at once just ticked. */
export function ownWeightsTickedAll(before: WorkoutExercise | undefined, after: WorkoutExercise | undefined): number[] {
  if (!before || !after) return [];
  const out = after.rows.flatMap((r) => {
    const was = before.rows.find((o) => o.id === r.id);
    const kg = r.done && was && !was.done ? typedWeightKg(was) : undefined;
    return kg !== undefined ? [kg] : [];
  });
  return [...new Set(out)];
}
