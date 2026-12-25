import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import {
  addOnSource,
  addOnText,
  addOnsFor,
  allProfiles,
  cleanAddOnOverride,
  cleanAddOns,
  formatAddOns,
  parseAddOns,
  withExerciseAddOns,
  withGymAddOns,
  cleanMachineList,
  countsForProfile,
  formatMachineWeights,
  machineListCount,
  ownWeightsFor,
  parseMachineWeights,
  profileIdFromWorkoutName,
  profileNameProblem,
  withActiveProfile,
  withMachineWeights,
  withNewProfile,
  rangeWeights,
  poundRangeFor,
  rangesFor,
  weightsFromRange,
  rangeProblem,
  withMachineSetup,
} from './machineWeights';
import { DEFAULT_PROFILE, type GymProfile } from '../program/strengthSettings/gymProfile';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import { candidatesFor } from '../program/strengthWeights';

// A cable with 4.5, 9, 13.5 and 18 kg.
const cable = exerciseById('cable-fly');
const bench = exerciseById('bench-press');
const gymA: GymProfile = { ...DEFAULT_PROFILE, id: 'a', name: 'Sportschool A', exerciseWeightsKg: { 'cable-fly': [4.5, 9, 13.5, 18] } };
const gymB: GymProfile = { ...DEFAULT_PROFILE, id: 'b', name: 'Sportschool B' };

describe('parseMachineWeights', () => {
  it('reads a list with spaces, comma as decimal mark', () => {
    expect(parseMachineWeights('4,5 9 13,5 18')).toEqual({ ok: true, list: [4.5, 9, 13.5, 18] });
  });
  it('also reads comma or semicolon as separator and point as decimal mark', () => {
    expect(parseMachineWeights('4.5, 9, 13.5, 18')).toEqual({ ok: true, list: [4.5, 9, 13.5, 18] });
    expect(parseMachineWeights('4,5; 9; 13,5')).toEqual({ ok: true, list: [4.5, 9, 13.5] });
  });
  it('puts the list ascending and removes duplicates', () => {
    expect(parseMachineWeights('18 9 9 4,5')).toEqual({ ok: true, list: [4.5, 9, 18] });
  });
  it('refuses empty, letters and impossible weights with a sentence', () => {
    expect(parseMachineWeights('  ').ok).toBe(false);
    expect(parseMachineWeights('4,5 negen').ok).toBe(false);
    expect(parseMachineWeights('4,5,9').ok).toBe(false);
    expect(parseMachineWeights('0 5').ok).toBe(false);
    expect(parseMachineWeights('900').ok).toBe(false);
    const bad = parseMachineWeights('x');
    expect(bad.ok === false && bad.reason.length > 0).toBe(true);
  });
  it('writes a list back as you type it', () => {
    expect(formatMachineWeights([4.5, 9, 13.5, 18])).toBe('4,5 9 13,5 18');
  });
});

describe('cleanMachineList', () => {
  it('keeps only usable numbers', () => {
    expect(cleanMachineList([9, 'x', 4.5, -1, 9, NaN])).toEqual([4.5, 9]);
    expect(cleanMachineList([])).toBeUndefined();
    expect(cleanMachineList('4,5')).toBeUndefined();
  });
});

describe('weights of a machine in candidatesFor', () => {
  const externals = (profile: GymProfile, stackWeights: 'learned' | 'used_only' | 'profile', usedKg?: number[]) =>
    candidatesFor(cable, profile, { bodyKg: 80, usedKg, stackWeights })!.map((c) => c.externalKg);

  it('are exactly the list, with every choice of Gewichten van toestellen', () => {
    for (const mode of ['learned', 'used_only', 'profile'] as const) {
      expect(externals(gymA, mode, [10, 15, 20])).toEqual([4.5, 9, 13.5, 18]);
    }
  });
  it('go before what is learned', () => {
    expect(externals(gymA, 'learned', [5, 10, 15, 20, 25])).toEqual([4.5, 9, 13.5, 18]);
  });
  it('leave another gym alone', () => {
    const steps = externals(gymB, 'profile');
    expect(steps.slice(0, 3)).toEqual([5, 10, 15]);
    expect(externals(gymB, 'used_only', [10, 15])).toEqual([10, 15]);
  });
  it('apply only to the machine they belong to, and only to cables and stacks', () => {
    const other = candidatesFor(exerciseById('face-pull'), gymA, { bodyKg: 80, stackWeights: 'profile' })!;
    expect(other[0].externalKg).toBe(5);
    const barbell = candidatesFor(bench, { ...gymA, exerciseWeightsKg: { 'bench-press': [10, 20] } }, { bodyKg: 80 })!;
    expect(barbell.some((c) => c.externalKg === 10)).toBe(false);
  });
});

describe('saving and clearing in the active profile', () => {
  it('puts a list on the active profile and clears it again', () => {
    const withList = withMachineWeights(undefined, 'cable-fly', [4.5, 9, 13.5]);
    const profile = resolveStrengthSettings(withList).profile;
    expect(ownWeightsFor(profile, cable)).toEqual([4.5, 9, 13.5]);
    expect(machineListCount(profile)).toBe(1);
    const cleared = normalizeStrengthSettings(withMachineWeights(withList, 'cable-fly', undefined))!;
    const after = resolveStrengthSettings(cleared).profile;
    expect(ownWeightsFor(after, cable)).toBeUndefined();
    expect(after.exerciseWeightsKg).toBeUndefined();
  });
  it('keeps the list apart per gym', () => {
    let raw: StrengthSettings | undefined = withMachineWeights(undefined, 'cable-fly', [4.5, 9]);
    raw = withNewProfile(raw, 'Sportschool B')!;
    expect(ownWeightsFor(resolveStrengthSettings(raw).profile, cable)).toBeUndefined();
    raw = withMachineWeights(raw, 'cable-fly', [10, 20]);
    const profiles = allProfiles(raw);
    expect(profiles).toHaveLength(2);
    expect(profiles.map((p) => p.exerciseWeightsKg?.['cable-fly'])).toEqual(expect.arrayContaining([[4.5, 9], [10, 20]]));
  });
  it('survives the back-up: the list stays, junk drops out', () => {
    const stored = withMachineWeights(undefined, 'cable-fly', [4.5, 9, 13.5]);
    const back = normalizeStrengthSettings(JSON.parse(JSON.stringify(stored)))!;
    expect(resolveStrengthSettings(back).profile.exerciseWeightsKg).toEqual({ 'cable-fly': [4.5, 9, 13.5] });
    const damaged = normalizeStrengthSettings({ profiles: [{ id: 'x', name: 'X', exerciseWeightsKg: { 'cable-fly': 'veel', 'face-pull': [-3, 'a'], 'cable-crunch': [20, 10] } }], activeProfileId: 'x' })!;
    expect(damaged.profiles![0].exerciseWeightsKg).toEqual({ 'cable-crunch': [10, 20] });
  });
  it('an old back-up without the field works as always', () => {
    const old = normalizeStrengthSettings({ profiles: [{ id: 'x', name: 'X', barsKg: [20], platesKg: [5], stackStepKg: 5 }], activeProfileId: 'x' })!;
    expect(old.profiles![0].exerciseWeightsKg).toBeUndefined();
  });
});

describe('sportscholen', () => {
  it('a new gym becomes active and starts without lists', () => {
    const raw = withNewProfile(undefined, '  Sportschool B ')!;
    expect(allProfiles(raw).map((p) => p.name)).toEqual(['Mijn sportschool', 'Sportschool B']);
    expect(resolveStrengthSettings(raw).profile.name).toBe('Sportschool B');
  });
  it('switching picks an existing profile, an unknown id changes nothing', () => {
    const raw = withNewProfile(undefined, 'Sportschool B')!;
    const first = allProfiles(raw)[0].id;
    expect(resolveStrengthSettings(withActiveProfile(raw, first)).profile.id).toBe(first);
    expect(withActiveProfile(raw, 'bestaat-niet')).toBe(raw);
  });
  it('refuses an empty or double name and more than five gyms', () => {
    const raw = withNewProfile(undefined, 'Sportschool B')!;
    expect(profileNameProblem(raw, ' ')).toBeDefined();
    expect(profileNameProblem(raw, 'sportschool b')).toBeDefined();
    expect(withNewProfile(raw, 'SPORTSCHOOL B')).toBeUndefined();
    let many: StrengthSettings | undefined = raw;
    for (const n of ['C', 'D', 'E']) many = withNewProfile(many, `Sportschool ${n}`);
    expect(allProfiles(many)).toHaveLength(5);
    expect(withNewProfile(many, 'Sportschool F')).toBeUndefined();
  });
});

describe('which gym belongs to a workout', () => {
  const profiles = [gymA, gymB];
  it('the name ends in @ and the name of a profile', () => {
    expect(profileIdFromWorkoutName('Benen A @ Sportschool B', profiles)).toBe('b');
    expect(profileIdFromWorkoutName('Benen A @ sportschool a', profiles)).toBe('a');
  });
  it('otherwise nothing', () => {
    expect(profileIdFromWorkoutName('Benen A', profiles)).toBeUndefined();
    expect(profileIdFromWorkoutName('Benen A @ Ergens anders', profiles)).toBeUndefined();
    expect(profileIdFromWorkoutName('Benen A @ ', profiles)).toBeUndefined();
    expect(profileIdFromWorkoutName('Sportschool A @ Benen', profiles)).toBeUndefined();
  });
});

describe('countsForProfile', () => {
  it('a training without a gym counts for every one, with a gym only for that one', () => {
    expect(countsForProfile(undefined, 'a')).toBe(true);
    expect(countsForProfile('a', 'a')).toBe(true);
    expect(countsForProfile('b', 'a')).toBe(false);
  });
});

describe('tussengewichten', () => {
  const kelso = exerciseById('kelso-shrug');
  const base: GymProfile = { ...DEFAULT_PROFILE, id: 'k', name: 'Sportschool K', stackStepKg: 5 };
  const ext = (p: GymProfile, ctx = {}) => candidatesFor(kelso, p, { bodyKg: 80, ...ctx })!.map((c) => c.externalKg);

  it('adds the add-on weight to every weight of the block (Kelso shrug)', () => {
    const w = ext({ ...base, addOnKg: [2.3] });
    expect(w).toEqual(expect.arrayContaining([65, 67.3, 70, 72.3, 75, 77.3]));
    expect(w).not.toContain(2.3);
  });
  it('applies to the whole gym, and not to a barbell', () => {
    const gym = { ...base, addOnKg: [2.3] };
    expect(ext(gym)).toContain(72.3);
    expect(candidatesFor(bench, gym, { bodyKg: 80 })!.some((c) => Math.abs(c.externalKg % 1 - 0.3) < 1e-6)).toBe(false);
  });
  it('leaves a machine without an add-on weight while the gym has one', () => {
    const w = ext({ ...base, addOnKg: [2.3], exerciseAddOnKg: { 'kelso-shrug': [] } });
    expect(w).not.toContain(67.3);
    expect(w).toContain(70);
  });
  it('lets a machine have its own list that replaces that of the gym', () => {
    const w = ext({ ...base, addOnKg: [2.3], exerciseAddOnKg: { 'kelso-shrug': [1.25] } });
    expect(w).toContain(66.25);
    expect(w).not.toContain(67.3);
  });
  it('makes of two add-on weights each separate and combined sum', () => {
    const w = ext({ ...base, addOnKg: [1.25, 2.5] });
    expect(w).toEqual(expect.arrayContaining([65, 66.25, 67.5, 68.75, 70]));
  });
  it('also works with an own list of the block', () => {
    const w = ext({ ...base, exerciseWeightsKg: { 'kelso-shrug': [10, 20] }, addOnKg: [2.3] });
    expect(w).toEqual([10, 12.3, 20, 22.3]);
  });
  it('does not make a double sum of a used weight with an add-on weight', () => {
    const w = ext({ ...base, addOnKg: [2.3] }, { usedKg: [70, 72.3, 75], stackWeights: 'used_only' });
    expect(w).toEqual([70, 72.3, 75, 77.3]);
  });
  it('states the double values and the limits', () => {
    expect(cleanAddOns([2.3, 2.3, 'x', 0, 100, 5, 1, 3])).toEqual([1, 2.3, 3]);
    expect(cleanAddOns([])).toBeUndefined();
    expect(cleanAddOnOverride([])).toEqual([]);
    expect(cleanAddOnOverride('x')).toBeUndefined();
    expect(cleanAddOnOverride([0])).toBeUndefined();
  });
  it('splits a weight into block and add-on weight', () => {
    const gym = { ...base, addOnKg: [1.25, 2.5] };
    expect(addOnText({ ...base, addOnKg: [2.3] }, kelso, 72.3, 5)).toBe('70 + 2,3');
    expect(addOnText(gym, kelso, 73.75, 5)).toBe('70 + 1,25 + 2,5');
    expect(addOnText(gym, kelso, 75, 5)).toBeUndefined();
    expect(addOnText(gym, bench, 72.5, 5)).toBeUndefined();
  });
  it('says the value and reads the field', () => {
    expect(formatAddOns([2.3])).toBe('2,3 kg');
    expect(formatAddOns([1.25, 2.5])).toBe('1,25 en 2,5 kg');
    expect(formatAddOns([])).toBe('Geen');
    expect(parseAddOns('')).toEqual({ ok: true, list: [] });
    expect(parseAddOns('2,3')).toEqual({ ok: true, list: [2.3] });
    expect(parseAddOns('1 2 3 4').ok).toBe(false);
    expect(parseAddOns('99').ok).toBe(false);
    expect(parseAddOns('x').ok).toBe(false);
  });
  it('sets and clears the choices in the active profile', () => {
    let s = withGymAddOns(undefined, [2.3]);
    expect(resolveStrengthSettings(s).profile.addOnKg).toEqual([2.3]);
    s = withExerciseAddOns(s, 'kelso-shrug', []);
    expect(addOnsFor(resolveStrengthSettings(s).profile, kelso)).toEqual([]);
    expect(addOnSource(resolveStrengthSettings(s).profile, kelso)).toBe('none-own');
    s = withExerciseAddOns(s, 'kelso-shrug', undefined);
    expect(addOnsFor(resolveStrengthSettings(s).profile, kelso)).toEqual([2.3]);
    expect(resolveStrengthSettings(s).profile.exerciseAddOnKg).toBeUndefined();
    s = withGymAddOns(s, undefined);
    expect(resolveStrengthSettings(s).profile.addOnKg).toBeUndefined();
  });
  it('survives normalising, and an old back-up without the fields works', () => {
    const ok = normalizeStrengthSettings({ profiles: [{ id: 'x', name: 'X', addOnKg: [2.3, 'a'], exerciseAddOnKg: { 'kelso-shrug': [], 'cable-fly': 'veel', 'face-pull': [1.25] } }], activeProfileId: 'x' })!;
    expect(ok.profiles![0].addOnKg).toEqual([2.3]);
    expect(ok.profiles![0].exerciseAddOnKg).toEqual({ 'kelso-shrug': [], 'face-pull': [1.25] });
    const old = normalizeStrengthSettings({ profiles: [{ id: 'x', name: 'X' }], activeProfileId: 'x' })!;
    expect(old.profiles![0].addOnKg).toBeUndefined();
  });
  it('a new gym starts without own choices per machine', () => {
    const s = withExerciseAddOns(withGymAddOns(undefined, [2.3]), 'kelso-shrug', []);
    const p = resolveStrengthSettings(withNewProfile(s, 'Sportschool Z')!).profile;
    expect(p.exerciseAddOnKg).toBeUndefined();
  });
});

describe('parseAddOns outside the range', () => {
  it('names the range, also for values a machine does not know', async () => {
    const { parseAddOns } = await import('./machineWeights');
    expect(parseAddOns('0,1')).toEqual({ ok: false, reason: 'Een tussengewicht ligt tussen 0,25 en 25 kg.' });
    expect(parseAddOns('1000')).toEqual({ ok: false, reason: 'Een tussengewicht ligt tussen 0,25 en 25 kg.' });
    expect(parseAddOns('abc').ok).toBe(false);
  });
});

describe('weights as a range', () => {
  const range = { startKg: 4.5, endKg: 113, stepKg: 7 };
  const gym = (extra: Partial<GymProfile>): GymProfile => ({ ...DEFAULT_PROFILE, id: 'r', name: 'Sportschool R', ...extra });

  it('calculates start, end and step and stops below the end', () => {
    const w = weightsFromRange(4.5, 113, 7);
    expect(w.slice(0, 4)).toEqual([4.5, 11.5, 18.5, 25.5]);
    expect(w[w.length - 1]).toBe(109.5);
    expect(w).toHaveLength(16);
  });
  it('rounds against floating point errors', () => {
    expect(weightsFromRange(1, 2.2, 0.3)).toEqual([1, 1.3, 1.6, 1.9, 2.2]);
  });
  it('keeps the end itself when it is on the step', () => {
    expect(weightsFromRange(5, 20, 5)).toEqual([5, 10, 15, 20]);
  });
  it('refuses a step of zero, an end below the start and more than 200 weights', () => {
    expect(weightsFromRange(5, 20, 0)).toEqual([]);
    expect(weightsFromRange(20, 5, 5)).toEqual([]);
    expect(weightsFromRange(1, 500, 1)).toEqual([]);
    expect(weightsFromRange(1, 200, 1)).toHaveLength(200);
  });
  it('a removed weight drops out of the range', () => {
    expect(rangeWeights({ startKg: 5, endKg: 20, stepKg: 5, removedKg: [10] })).toEqual([5, 15, 20]);
  });
  it('loose weights and several ranges are together the union, sorted and without duplicates', () => {
    const p = gym({ exerciseWeightsKg: { 'cable-fly': [113, 10] }, exerciseWeightRanges: { 'cable-fly': [{ startKg: 5, endKg: 15, stepKg: 5 }, { startKg: 10, endKg: 20, stepKg: 5 }] } });
    expect(ownWeightsFor(p, cable)).toEqual([5, 10, 15, 20, 113]);
  });
  it('a loosely added weight is added (end not on the step)', () => {
    const p = gym({ exerciseWeightsKg: { 'cable-fly': [113] }, exerciseWeightRanges: { 'cable-fly': [range] } });
    const w = ownWeightsFor(p, cable)!;
    expect(w.slice(-2)).toEqual([109.5, 113]);
  });
  it('a broken range drops out when reading, the rest stays', () => {
    const raw = { ...gym({}), exerciseWeightRanges: { 'cable-fly': [{ startKg: 'x' }, { startKg: 5, endKg: 20, stepKg: 0 }, { startKg: 5, endKg: 20, stepKg: 5, removedKg: ['a', 10] }], kapot: 'nee' } };
    const n = normalizeStrengthSettings({ activeProfileId: 'r', profiles: [raw] } as unknown as StrengthSettings)!;
    expect(n.profiles![0].exerciseWeightRanges).toEqual({ 'cable-fly': [{ startKg: 5, endKg: 20, stepKg: 5, removedKg: [10] }] });
  });
  it('saves and clears, and counts as a machine with a list', () => {
    const s = normalizeStrengthSettings(withMachineSetup(undefined, 'cable-fly', { list: [113], ranges: [range] }))!;
    const p = resolveStrengthSettings(s).profile;
    expect(rangesFor(p, cable)).toEqual([range]);
    expect(machineListCount(p)).toBe(1);
    const gone = normalizeStrengthSettings(withMachineSetup(s, 'cable-fly', {}))!;
    expect(ownWeightsFor(resolveStrengthSettings(gone).profile, cable)).toBeUndefined();
    expect(machineListCount(resolveStrengthSettings(gone).profile)).toBe(0);
  });
  it('goes together with the add-on weights 1,1 and 2,3 and Forge knows every achievable weight', () => {
    const p = gym({ addOnKg: [1.1, 2.3], exerciseWeightsKg: { 'cable-fly': [113] }, exerciseWeightRanges: { 'cable-fly': [range] } });
    const w = candidatesFor(cable, p, { bodyKg: 80 })!.map((c) => c.externalKg);
    for (const kg of [4.5, 5.6, 6.8, 7.9, 11.5, 12.6, 13.8, 14.9, 109.5, 110.6, 111.8, 112.9, 113]) expect(w).toContain(kg);
    expect(w).not.toContain(5);
  });
  it('a removed weight is no block weight with add-on weights either', () => {
    const p = gym({ addOnKg: [1.1, 2.3], exerciseWeightRanges: { 'cable-fly': [{ ...range, removedKg: [11.5] }] } });
    const w = candidatesFor(cable, p, { bodyKg: 80 })!.map((c) => c.externalKg);
    expect(w).not.toContain(11.5);
    expect(w).not.toContain(12.6);
    expect(w).toContain(18.5);
  });
  it('a block from 4,5 to 134 per 7 stops at 130,5 and 134 is added loose', () => {
    const w = weightsFromRange(4.5, 134, 7);
    expect(w[w.length - 1]).toBe(130.5);
    const p = gym({ exerciseWeightsKg: { 'cable-fly': [134] }, exerciseWeightRanges: { 'cable-fly': [{ startKg: 4.5, endKg: 134, stepKg: 7 }] } });
    expect(ownWeightsFor(p, cable)!.slice(-2)).toEqual([130.5, 134]);
  });
  it('calculates a range in pounds exactly in pounds and shows kg at 0,1', () => {
    const w = weightsFromRange(10, 250, 15, 'lb');
    expect(w.slice(0, 3)).toEqual([4.5, 11.3, 18.1]);
    expect(w[w.length - 1]).toBe(113.4);
    expect(w).toHaveLength(17);
    expect(weightsFromRange(10, 295, 15, 'lb').pop()).toBe(133.8);
  });
  it('a range in pounds stays pounds on saving and reading, and goes together with add-on weights', () => {
    const lb = { startKg: 10, endKg: 250, stepKg: 15, unit: 'lb' as const };
    const n = normalizeStrengthSettings(withMachineSetup(undefined, 'cable-fly', { ranges: [lb] }))!;
    const p = resolveStrengthSettings(n).profile;
    expect(rangesFor(p, cable)).toEqual([lb]);
    const w = candidatesFor(cable, { ...p, addOnKg: [1.1, 2.3] }, { bodyKg: 80 })!.map((c) => c.externalKg);
    for (const kg of [4.5, 5.6, 6.8, 7.9, 11.3, 12.4]) expect(w).toContain(kg);
  });
  it('recognises a block in pounds: 4,5/113/7, 4,5/134/7 and 4,5/134/6,5', () => {
    expect(poundRangeFor(4.5, 113, 7)).toEqual({ start: 10, end: 250, step: 15 });
    expect(poundRangeFor(4.5, 134, 7)).toEqual({ start: 10, end: 295, step: 15 });
    expect(poundRangeFor(4.5, 134, 6.5)).toEqual({ start: 10, end: 295, step: 15 });
  });
  it('recognises no pounds when the block is right in kg or fits nothing', () => {
    expect(poundRangeFor(5, 20, 5)).toBeUndefined();
    expect(poundRangeFor(4, 100, 9)).toBeUndefined();
  });
});

describe('weightsFromRange with an odd step', () => {
  it('does not freeze with a very small step and refuses it', () => {
    const t0 = performance.now();
    expect(weightsFromRange(5, 5, 1e-12)).toEqual([]);
    expect(rangeProblem(5, 5, 1e-12)).toBeDefined();
    expect(performance.now() - t0).toBeLessThan(50);
  });
  it('calculates with the rounded step, as it is stored', () => {
    expect(weightsFromRange(1, 2, 0.333)).toEqual([1, 1.33, 1.66, 1.99]);
  });
});
