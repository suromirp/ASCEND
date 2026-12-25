// The weights you fill in for a machine go before everything ASCEND learns or estimates about it.

import type { Exercise } from '../../../models/exercise';
import { ADD_ON_LIMITS, DEFAULT_PROFILE, cleanAddOnOverride, cleanAddOns, type GymProfile } from '../program/strengthSettings/gymProfile';
import { cleanLearnedWeights, cleanWeightRanges, poundRangeFor, rangeProblem, weightsFromRange, type WeightRange } from '../program/strengthSettings/weightLists';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { withProfile } from '../program/strengthSettings/strengthSettingsChange';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import { r2 } from '../../../utils/round';

export { ADD_ON_LIMITS, cleanAddOnOverride, cleanAddOns, cleanWeightRanges, poundRangeFor, rangeProblem, weightsFromRange };
export type { WeightRange };

const MACHINE_LIST_LIMITS = { minKg: 0.25, maxKg: 500, maxCount: 40, maxExercises: 100 };
export const MAX_GYM_PROFILES = 5;
const PROFILE_NAME_MAX = 40;


/** Only these have weights you can fill in. */
export const hasStack = (exercise: Exercise | undefined): boolean => exercise?.resistance === 'cable' || exercise?.resistance === 'machine_stack';

/** Within the limits, without doubles, ascending. Undefined when nothing usable is left. */
export function cleanMachineList(raw: unknown): number[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const { minKg, maxKg, maxCount } = MACHINE_LIST_LIMITS;
  const list = [...new Set(raw.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= minKg && n <= maxKg).map(r2))].sort((a, b) => a - b);
  return list.length > 0 && list.length <= maxCount ? list : undefined;
}

/** The weights of a range without the ones you removed. */
export function rangeWeights(range: WeightRange): number[] {
  const removed = new Set(range.removedKg ?? []);
  return weightsFromRange(range.startKg, range.endKg, range.stepKg, range.unit).filter((w) => !removed.has(w));
}

export const rangesFor = (profile: GymProfile, exercise: Exercise | undefined): WeightRange[] => (exercise && hasStack(exercise) ? (cleanWeightRanges(profile.exerciseWeightRanges?.[exercise.id]) ?? []) : []);

// Loose weights and ranges together. When the machine has stored weights (`exerciseStandsKg`) only those count, and
// they form a closed list only with "Alleen deze standen" (`only`).
function ownWeightsOf(profile: GymProfile, exerciseId: string): number[] | undefined {
  const learned = profile.exerciseStandsKg?.[exerciseId];
  if (learned !== undefined) {
    const clean = cleanLearnedWeights(learned);
    if (clean) return clean.only && clean.kg.length > 0 ? clean.kg : undefined;
  }
  const all = new Set<number>(cleanMachineList(profile.exerciseWeightsKg?.[exerciseId]) ?? []);
  for (const r of cleanWeightRanges(profile.exerciseWeightRanges?.[exerciseId]) ?? []) for (const w of rangeWeights(r)) all.add(w);
  return all.size > 0 ? [...all].sort((a, b) => a - b) : undefined;
}

export function ownWeightsFor(profile: GymProfile, exercise: Exercise | undefined): number[] | undefined {
  if (!exercise || !hasStack(exercise)) return undefined;
  return ownWeightsOf(profile, exercise.id);
}

/** A list or range from before the stored weights counts too; an empty key (read in, nothing left) does not. */
export const machineListCount = (profile: GymProfile): number =>
  [...new Set([...Object.keys(profile.exerciseWeightsKg ?? {}), ...Object.keys(profile.exerciseWeightRanges ?? {}), ...Object.keys(profile.exerciseStandsKg ?? {})])].filter((id) => (cleanLearnedWeights(profile.exerciseStandsKg?.[id])?.kg.length ?? 0) > 0 || ownWeightsOf(profile, id)).length;

export type ParsedList = { ok: true; list: number[] } | { ok: false; reason: string };

/**
 * Reads a list the way people type it: "4,5 9 13,5", "4,5; 9; 13,5" or "4.5, 9, 13.5". A comma between digits is a
 * decimal sign, behind a number it separates. Empty is an error, because clearing has its own button.
 */
export function parseMachineWeights(text: string): ParsedList {
  const tokens = text
    .split(/[;\s]+/)
    .map((t) => t.replace(/^,+|,+$/g, '').replace(',', '.'))
    .filter((t) => t !== '');
  if (tokens.length === 0) return { ok: false, reason: 'Vul de gewichten in, bijvoorbeeld 4,5 9 13,5 18.' };
  const numbers = tokens.map((t) => (/^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN));
  if (numbers.some((n) => !Number.isFinite(n))) return { ok: false, reason: 'Gebruik alleen getallen, met een spatie ertussen.' };
  const { minKg, maxKg, maxCount } = MACHINE_LIST_LIMITS;
  if (numbers.some((n) => n < minKg || n > maxKg)) return { ok: false, reason: `Een gewicht ligt tussen ${String(minKg).replace('.', ',')} en ${maxKg} kg.` };
  const list = cleanMachineList(numbers);
  if (!list) return { ok: false, reason: `Hoogstens ${maxCount} gewichten.` };
  return { ok: true, list };
}

export const formatMachineWeights = (list: number[]): string => list.map((n) => String(n).replace('.', ',')).join(' ');

/**
 * An empty list without ranges clears the machine. What you store this way is the truth for the machine, so its
 * remembered weights (`exerciseStandsKg`) go away.
 */
export function withMachineSetup(raw: StrengthSettings | undefined, exerciseId: string, setup: { list?: number[]; ranges?: WeightRange[] }): StrengthSettings {
  const profile = resolveStrengthSettings(raw).profile;
  const lists = { ...(profile.exerciseWeightsKg ?? {}) };
  const ranges = { ...(profile.exerciseWeightRanges ?? {}) };
  const cleanList = cleanMachineList(setup.list);
  const cleanRanges = cleanWeightRanges(setup.ranges);
  if (cleanList) lists[exerciseId] = cleanList;
  else delete lists[exerciseId];
  if (cleanRanges) ranges[exerciseId] = cleanRanges;
  else delete ranges[exerciseId];
  const learned = { ...(profile.exerciseStandsKg ?? {}) };
  delete learned[exerciseId];
  const out = withProfile(raw, {
    exerciseWeightsKg: Object.keys(lists).length > 0 ? lists : undefined,
    exerciseWeightRanges: Object.keys(ranges).length > 0 ? ranges : undefined,
    exerciseStandsKg: Object.keys(learned).length > 0 ? learned : undefined,
  });
  out.profiles = out.profiles?.map((p) => {
    if (p.id !== profile.id) return p;
    const { exerciseWeightsKg, exerciseWeightRanges, exerciseStandsKg, ...rest } = p;
    return { ...rest, ...(exerciseWeightsKg ? { exerciseWeightsKg } : {}), ...(exerciseWeightRanges ? { exerciseWeightRanges } : {}), ...(exerciseStandsKg ? { exerciseStandsKg } : {}) };
  });
  return out;
}

/** Undefined clears the list. The ranges stay. */
export function withMachineWeights(raw: StrengthSettings | undefined, exerciseId: string, list: number[] | undefined): StrengthSettings {
  const profile = resolveStrengthSettings(raw).profile;
  return withMachineSetup(raw, exerciseId, { list, ranges: profile.exerciseWeightRanges?.[exerciseId] });
}

/** Adds the active profile when it is not among the stored ones, so there is always at least one. */
export function allProfiles(raw: StrengthSettings | undefined): GymProfile[] {
  const active = resolveStrengthSettings(raw).profile;
  const stored = raw?.profiles ?? [];
  return stored.some((p) => p.id === active.id) ? stored : [active, ...stored];
}

const nameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * The name must be unique apart from capitals, because it also links a MacroFactor workout ("Benen A @ naam") to its
 * gym.
 */
export function profileNameProblem(raw: StrengthSettings | undefined, name: string, ownId?: string): string | undefined {
  const trimmed = name.trim();
  if (trimmed === '') return 'Geef de sportschool een naam.';
  if (allProfiles(raw).some((p) => p.id !== ownId && nameKey(p.name) === nameKey(trimmed))) return 'Er is al een sportschool met deze naam.';
  return undefined;
}

/**
 * Copies the bars, plates, dumbbells and step of the active gym, but not the lists of machines, because those differ
 * there. The new gym becomes the active one. Undefined with a bad name or when the maximum is reached.
 */
export function withNewProfile(raw: StrengthSettings | undefined, name: string): StrengthSettings | undefined {
  if (profileNameProblem(raw, name)) return undefined;
  const profiles = allProfiles(raw);
  if (profiles.length >= MAX_GYM_PROFILES) return undefined;
  const base = resolveStrengthSettings(raw).profile ?? DEFAULT_PROFILE;
  let n = profiles.length + 1;
  while (profiles.some((p) => p.id === `gym-${n}`)) n++;
  const { exerciseWeightsKg: _own, exerciseWeightRanges: _ownRanges, exerciseAddOnKg: _ownAdd, exerciseStandsKg: _learned, id: _id, ...rest } = base;
  void _learned;
  void _own;
  void _ownRanges;
  void _ownAdd;
  void _id;
  const created: GymProfile = { ...rest, id: `gym-${n}`, name: name.trim().slice(0, PROFILE_NAME_MAX) };
  return { ...raw, profiles: [...profiles, created], activeProfileId: created.id };
}

/** An unknown id changes nothing. */
export function withActiveProfile(raw: StrengthSettings | undefined, id: string): StrengthSettings {
  const profiles = allProfiles(raw);
  if (!profiles.some((p) => p.id === id)) return raw ?? {};
  return { ...raw, profiles, activeProfileId: id };
}

/** The workout name has to end in " @ " and the name of a profile; capitals do not matter. */
export function profileIdFromWorkoutName(workoutName: string, profiles: GymProfile[]): string | undefined {
  const at = workoutName.lastIndexOf(' @ ');
  if (at < 0) return undefined;
  const tail = nameKey(workoutName.slice(at + 3));
  if (tail === '') return undefined;
  return profiles.find((p) => nameKey(p.name) === tail)?.id;
}

/**
 * A training without a gym counts for every gym: nobody knows where it was, and leaving it out would wipe what was
 * learned about all machines at once.
 */
export const countsForProfile = (sessionProfileId: string | undefined, activeId: string): boolean => sessionProfileId === undefined || sessionProfileId === activeId;

// An add-on is a loose plate or magnet that you add to any weight of the stack: each at most once, in every
// combination.

export type AddOnSource = 'gym' | 'own' | 'none-own';

/** The own choice of the machine goes before that of the gym. */
export function addOnsFor(profile: GymProfile, exercise: Exercise | undefined): number[] {
  if (!exercise || !hasStack(exercise)) return [];
  const own = cleanAddOnOverride(profile.exerciseAddOnKg?.[exercise.id]);
  return own ?? cleanAddOns(profile.addOnKg) ?? [];
}

export function addOnSource(profile: GymProfile, exercise: Exercise | undefined): AddOnSource {
  if (!exercise || !hasStack(exercise)) return 'gym';
  const own = cleanAddOnOverride(profile.exerciseAddOnKg?.[exercise.id]);
  if (!own) return 'gym';
  return own.length === 0 ? 'none-own' : 'own';
}

// The shortest combination first, then the lightest.
function addOnCombos(addOns: number[]): { sumKg: number; parts: number[] }[] {
  const list = cleanAddOns(addOns) ?? [];
  const out: { sumKg: number; parts: number[] }[] = [];
  for (let mask = 1; mask < 1 << list.length; mask++) {
    const parts = list.filter((_, i) => mask & (1 << i));
    out.push({ sumKg: r2(parts.reduce((a, b) => a + b, 0)), parts });
  }
  return out.sort((a, b) => a.parts.length - b.parts.length || a.sumKg - b.sumKg);
}

const MAX_WITH_ADD_ON_KG = 500;

/** The weights of the stack, plus each of them with every combination of add-ons. */
export function withAddOnWeights(base: number[], addOns: number[]): number[] {
  const combos = addOnCombos(addOns);
  if (combos.length === 0) return base;
  const all = new Set<number>(base);
  for (const w of base) for (const c of combos) if (r2(w + c.sumKg) <= MAX_WITH_ADD_ON_KG) all.add(r2(w + c.sumKg));
  return [...all].sort((a, b) => a - b);
}

/**
 * Splits a weight into the weight of the stack and the add-ons. Undefined when it is a weight of the stack itself or
 * fits nothing.
 */
export function splitAddOn(weightKg: number, addOns: number[], isBase: (kg: number) => boolean): { baseKg: number; addOnKg: number[] } | undefined {
  if (isBase(r2(weightKg))) return undefined;
  for (const c of addOnCombos(addOns)) {
    const base = r2(weightKg - c.sumKg);
    if (base > 0 && isBase(base)) return { baseKg: base, addOnKg: c.parts };
  }
  return undefined;
}

/**
 * Tells whether a weight belongs to the stack itself: it is in your own list, or else it is a multiple of the step.
 */
export function blockPredicate(profile: GymProfile, exercise: Exercise | undefined, stepKg: number): (kg: number) => boolean {
  const own = ownWeightsFor(profile, exercise);
  if (own) return (kg) => own.includes(kg);
  return (kg) => kg > 0 && Math.abs(kg / stepKg - Math.round(kg / stepKg)) < 1e-6;
}

/** "70 + 2,3" for a weight made with an add-on, else nothing. */
export function addOnText(profile: GymProfile, exercise: Exercise | undefined, weightKg: number | undefined, stepKg: number): string | undefined {
  if (weightKg === undefined) return undefined;
  const addOns = addOnsFor(profile, exercise);
  if (addOns.length === 0) return undefined;
  const split = splitAddOn(weightKg, addOns, blockPredicate(profile, exercise, stepKg));
  if (!split) return undefined;
  return [split.baseKg, ...split.addOnKg].map((n) => String(n).replace('.', ',')).join(' + ');
}

export function formatAddOns(list: number[] | undefined): string {
  if (!list || list.length === 0) return 'Geen';
  const f = list.map((n) => String(n).replace('.', ','));
  return `${f.length > 1 ? `${f.slice(0, -1).join(', ')} en ${f[f.length - 1]}` : f[0]} kg`;
}

/** Empty is allowed and means none. */
export function parseAddOns(text: string): ParsedList {
  if (text.trim() === '') return { ok: true, list: [] };
  const parsed = parseMachineWeights(text);
  const { minKg, maxKg, maxCount } = ADD_ON_LIMITS;
  if (!parsed.ok) {
    // Numbers, but outside the range of a machine: name the range of an add-on instead.
    const numbers = text.split(/[;\s]+/).filter((t) => t !== '').map((t) => Number(t.replace(',', '.')));
    const outside = numbers.length > 0 && numbers.every((n) => Number.isFinite(n));
    return { ok: false, reason: outside ? `Een tussengewicht ligt tussen ${String(minKg).replace('.', ',')} en ${maxKg} kg.` : 'Gebruik alleen getallen, met een spatie ertussen, bijvoorbeeld 2,3.' };
  }
  if (parsed.list.some((n) => n < minKg || n > maxKg)) return { ok: false, reason: `Een tussengewicht ligt tussen ${String(minKg).replace('.', ',')} en ${maxKg} kg.` };
  const tokens = text.split(/[;\s]+/).filter((t) => t.replace(/,/g, '') !== '').length;
  if (parsed.list.length > maxCount || tokens > maxCount) return { ok: false, reason: `Hoogstens ${maxCount} tussengewichten.` };
  return { ok: true, list: parsed.list };
}

/** For the whole gym. An empty list clears it. */
export function withGymAddOns(raw: StrengthSettings | undefined, list: number[] | undefined): StrengthSettings {
  const clean = cleanAddOns(list);
  const out = withProfile(raw, { addOnKg: clean });
  const id = resolveStrengthSettings(raw).profile.id;
  out.profiles = out.profiles?.map((p) => {
    if (p.id !== id || p.addOnKg) return p;
    const { addOnKg: _gone, ...rest } = p;
    void _gone;
    return rest;
  });
  return out;
}

/** An empty list means none, undefined means the same as the gym. */
export function withExerciseAddOns(raw: StrengthSettings | undefined, exerciseId: string, list: number[] | undefined): StrengthSettings {
  const profile = resolveStrengthSettings(raw).profile;
  const next = { ...(profile.exerciseAddOnKg ?? {}) };
  const clean = list === undefined ? undefined : cleanAddOnOverride(list);
  if (clean) next[exerciseId] = clean;
  else delete next[exerciseId];
  const out = withProfile(raw, { exerciseAddOnKg: Object.keys(next).length > 0 ? next : undefined });
  if (Object.keys(next).length === 0) {
    out.profiles = out.profiles?.map((p) => {
      if (p.id !== profile.id) return p;
      const { exerciseAddOnKg: _gone, ...rest } = p;
      void _gone;
      return rest;
    });
  }
  return out;
}

export const exerciseAddOnCount = (profile: GymProfile): number => Object.values(profile.exerciseAddOnKg ?? {}).filter((l) => cleanAddOnOverride(l)).length;
