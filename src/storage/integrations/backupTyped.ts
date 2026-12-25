// What the user typed in Forge and in a gym: notes, rests, gyms and the weights of a machine. An import joins it per
// exercise and per gym, and undoing an import keeps what was typed since. The preferences of the strength model and
// what belongs to the planning (program, supersets, added exercises) follow the file.

import { DEFAULT_PROFILE, normalizeProfile, type GymProfile, type MachineSetup } from '../../engine/forge/program/strengthSettings/gymProfile';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { normalizeStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';
import { LEARNED_WEIGHT_LIMITS, type LearnedWeightList, type WeightRange } from '../../engine/forge/program/strengthSettings/weightLists';
import { rangeWeights } from '../../engine/forge/exercises/machineWeights';
import { stableJson } from '../../engine/planning/weeklyPrescriptionDiff';
import { isRecord } from '../../utils/guards';

export type TypedStrength = Pick<StrengthSettings, 'exerciseNotes' | 'restSeconds' | 'profiles' | 'activeProfileId'>;

type Row = Record<string, unknown>;
type Entries = Map<string, unknown>;

const NOTES = ['exerciseNotes', 'restSeconds'] as const;
// Per exercise, or per place of the warm-up.
const PER_KEY = ['exerciseStepKg', 'exerciseAddOnKg', 'warmupPicks'];
// One description of one machine, in this order in `MachineWeights`. The remembered weights exclude the other two
// (exercises/learnedWeights.ts), so the three never join apart.
const MACHINE_WEIGHTS = ['exerciseWeightsKg', 'exerciseWeightRanges', 'exerciseStandsKg'] as const;
type MachineWeights = [loose?: number[], ranges?: WeightRange[], learned?: LearnedWeightList];
const SETUPS = 'exerciseMachine';
const RECORDS = new Set<string>([...PER_KEY, ...MACHINE_WEIGHTS, SETUPS]);

const same = (a: unknown, b: unknown) => stableJson(a) === stableJson(b);
const recordOf = (value: unknown): Row => (isRecord(value) ? value : {});
const gymsOf = (model: TypedStrength | undefined): GymProfile[] => model?.profiles ?? [];
// What is stored can be damaged, and an import is the way out of that.
const clean = (model: TypedStrength | undefined): TypedStrength | undefined => normalizeStrengthSettings(model);
const keyOf = (...path: string[]) => JSON.stringify(path);

/** One entry for every value that can be typed apart from the others. */
function gymEntries(gym: GymProfile): Entries {
  const row = gym as unknown as Row;
  const out: Entries = new Map();
  for (const [field, value] of Object.entries(row)) if (!RECORDS.has(field) && value !== undefined) out.set(keyOf(field), value);
  for (const field of PER_KEY) for (const [id, value] of Object.entries(recordOf(row[field]))) out.set(keyOf(field, id), value);
  const weights = MACHINE_WEIGHTS.map((field) => recordOf(row[field]));
  for (const id of new Set(weights.flatMap(Object.keys))) out.set(keyOf('weights', id), weights.map((of) => of[id]));
  for (const [id, setups] of Object.entries(gym.exerciseMachine ?? {})) for (const setup of setups) out.set(keyOf(SETUPS, id, setup.since), setup);
  return out;
}

function gymOf(entries: Entries): GymProfile {
  const row: Row = {};
  const put = (field: string, id: string, value: unknown) => { if (value !== undefined) row[field] = { ...recordOf(row[field]), [id]: value }; };
  for (const [key, value] of entries) {
    const [field, id] = JSON.parse(key) as string[];
    if (id === undefined) row[field] = value;
    else if (field === 'weights') MACHINE_WEIGHTS.forEach((name, i) => put(name, id, (value as unknown[])[i]));
    else if (field === SETUPS) put(SETUPS, id, [...((recordOf(row[SETUPS])[id] as MachineSetup[] | undefined) ?? []), value]);
    else put(field, id, value);
  }
  // Sorts the dates and the weights, and holds the limits of a stored gym.
  return normalizeProfile(row) ?? (row as unknown as GymProfile);
}

const isWeights = (key: string) => (JSON.parse(key) as string[])[0] === 'weights';

const typedKg = ([loose, ranges]: MachineWeights): number[] => [...new Set([...(loose ?? []), ...(ranges ?? []).flatMap(rangeWeights)])];

/** A tick turns a typed list or range into remembered weights that are closed, so the two compare in that form. */
const asLearned = (weights: MachineWeights): LearnedWeightList => weights[2] ?? { kg: typedKg(weights), only: true };

/**
 * What you typed or closed for a machine wins over the weights Forge remembered by itself, and those join: they grow
 * with every training. When both sides are closed the device wins.
 */
function joinedWeights(file: MachineWeights, device: MachineWeights): MachineWeights {
  const [theirs, own] = [file[2], device[2]];
  if (!own || own.only) return device;
  const max = LEARNED_WEIGHT_LIMITS.maxCount;
  // Of too many, those of the device stay.
  if (theirs) return [undefined, undefined, { kg: [...new Set([...own.kg, ...theirs.kg])].slice(0, max), ...(theirs.only ? { only: true } : {}) }];
  const closed = typedKg(file);
  const kg = [...new Set([...closed, ...own.kg])];
  // As in the app: a weight outside a typed list turns the list into remembered weights, when that fits.
  return own.kg.every((w) => closed.includes(w)) || kg.length > max ? file : [undefined, undefined, { kg, only: true }];
}

function weightsAfterUndo(copy: MachineWeights | undefined, base: MachineWeights, current: MachineWeights): MachineWeights | undefined {
  const now = current[2];
  if (!now) return current;
  const [before, was] = [copy && asLearned(copy), asLearned(base)];
  const added = now.kg.filter((kg) => !was.kg.includes(kg));
  const removed = new Set(was.kg.filter((kg) => !now.kg.includes(kg)));
  if (!before && added.length === 0) return undefined;
  const only = now.only === was.only ? before?.only : now.only;
  return [undefined, undefined, { kg: [...new Set([...added, ...(before?.kg ?? [])])].filter((kg) => !removed.has(kg)), ...(only ? { only: true } : {}) }];
}

/** The device wins, except where its gym still has the value every new gym starts with (`skipStart`). */
function joinedGym(file: GymProfile, device: GymProfile, skipStart: boolean): GymProfile {
  const out = gymEntries(file);
  for (const [key, value] of gymEntries(device)) {
    const [field, id] = JSON.parse(key) as string[];
    if (skipStart && id === undefined && field !== 'id' && same(value, (DEFAULT_PROFILE as unknown as Row)[field])) continue;
    const theirs = out.get(key);
    out.set(key, theirs && isWeights(key) ? joinedWeights(theirs as MachineWeights, value as MachineWeights) : value);
  }
  return gymOf(out);
}

const untouched = (gym: GymProfile) => same({ ...gym, id: DEFAULT_PROFILE.id }, DEFAULT_PROFILE);

function withParts(notes: Pick<TypedStrength, (typeof NOTES)[number]>, gyms: GymProfile[], active: (string | undefined)[]): TypedStrength {
  const out: TypedStrength = {};
  for (const field of NOTES) if (Object.keys(notes[field] ?? {}).length > 0) Object.assign(out, { [field]: notes[field] });
  if (gyms.length > 0) out.profiles = gyms;
  const activeProfileId = gyms.length > 0 ? active.find((id) => gyms.some((gym) => gym.id === id)) : active[0];
  if (activeProfileId !== undefined) out.activeProfileId = activeProfileId;
  return out;
}

/** After an import: what the file has and what the device has. The gym you train in now is a preference. */
export const joinedTyped = (file: TypedStrength | undefined, device: TypedStrength | undefined): TypedStrength => joined(clean(file), clean(device), true);

function joined(file: TypedStrength | undefined, device: TypedStrength | undefined, skipStart: boolean): TypedStrength {
  const [theirs, own] = [gymsOf(file), gymsOf(device)];
  const gyms = theirs.map((gym) => {
    const mine = own.find((g) => g.id === gym.id);
    return mine ? joinedGym(gym, mine, skipStart) : gym;
  });
  // A gym nobody ever changed would only be one more to choose from.
  gyms.push(...own.filter((gym) => !theirs.some((g) => g.id === gym.id) && (theirs.length === 0 || !skipStart || !untouched(gym))));
  const notes = Object.fromEntries(NOTES.map((field) => [field, { ...recordOf(file?.[field]), ...recordOf(device?.[field]) }]));
  return withParts(notes, gyms, theirs.length > 0 ? [file?.activeProfileId, gyms[0]?.id] : [file?.activeProfileId, device?.activeProfileId]);
}

/** `copy` with everything that changed between `base` and `current`. */
function changesOver(copy: Entries, base: Entries, current: Entries): Entries {
  const out: Entries = new Map(copy);
  for (const key of new Set([...base.keys(), ...current.keys()])) {
    const [was, now] = [base.get(key), current.get(key)];
    if (same(was, now)) continue;
    const next = was && now && isWeights(key) ? weightsAfterUndo(copy.get(key) as MachineWeights | undefined, was as MachineWeights, now as MachineWeights) : now;
    if (next === undefined) out.delete(key);
    else out.set(key, next);
  }
  return out;
}

const notesOf = (model: TypedStrength | undefined, field: string): Entries =>
  new Map(Object.entries(recordOf((model as Row | undefined)?.[field])).map(([id, value]) => [keyOf(field, id), value]));

/**
 * After undoing an import: the copy, with what was typed since. `base` is what the import left behind. A copy of an
 * older version does not have it; then nothing goes and the copy wins.
 */
export function typedAfterUndo(...models: [copy: TypedStrength | undefined, base: TypedStrength | undefined, current: TypedStrength | undefined]): TypedStrength {
  const [copy, base, current] = models.map(clean);
  if (!base) {
    const all = joined(current, copy, false);
    return withParts(all, gymsOf(all), [copy?.activeProfileId, all.activeProfileId]);
  }
  const [before, after, now] = [gymsOf(copy), gymsOf(base), gymsOf(current)];
  const find = (gyms: GymProfile[], id: string) => gyms.find((gym) => gym.id === id);
  const gyms: GymProfile[] = [];
  for (const gym of before) {
    const [was, is] = [find(after, gym.id), find(now, gym.id)];
    if (!was || !is) {
      // Removed since the import, unless the import itself left it out.
      if (is || !was) gyms.push(is ?? gym);
    } else gyms.push(same(was, is) ? gym : gymOf(changesOver(gymEntries(gym), gymEntries(was), gymEntries(is))));
  }
  // New since the import, or brought by it and changed since: then the whole gym stays, because half a gym is none.
  gyms.push(...now.filter((gym) => !find(before, gym.id) && !same(find(after, gym.id), gym)));
  const notes = Object.fromEntries(NOTES.map((field) => {
    const entries = changesOver(notesOf(copy, field), notesOf(base, field), notesOf(current, field));
    return [field, Object.fromEntries([...entries].map(([key, value]) => [(JSON.parse(key) as string[])[1], value]))];
  }));
  return withParts(notes, gyms, [copy?.activeProfileId, ...(before.length > 0 ? [] : [current?.activeProfileId]), gyms[0]?.id]);
}

/** The model with its typed part replaced. Undefined when nothing is left of either. */
export function withTyped(model: StrengthSettings | undefined, typed: TypedStrength): StrengthSettings | undefined {
  const { exerciseNotes: _notes, restSeconds: _rests, profiles: _gyms, activeProfileId: _active, ...rest } = model ?? {};
  const next = { ...rest, ...typed };
  return model || Object.keys(typed).length > 0 ? next : undefined;
}
