import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { DEFAULT_PROFILE, normalizeProfile, type GymProfile } from '../program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import { forgetMachineWeight, learnMachineWeight, mergeLearnedWeights, seedOnOpen, seedLearnedWeights, ownWeightsTickedAll, typedWeightKg, learnedAfterTick, learnedWeightsFor, learnedWeightsSummary, learnedNoteText, learnedWeightsBefore, usedKgFromLogs, withMachineWeightForgotten, withLearnedWeightsCleared, withLearnedWeightsRestored, withLearnedWeightsSet } from './learnedWeights';
import { candidatesFor, learnedStack, gymCandidates } from '../program/strengthWeights';
import { machineListCount, ownWeightsFor, withMachineSetup, withNewProfile } from './machineWeights';
import type { SessionLog } from '../../../models/training';
import { usedBefore } from '../program/strengthModel/readBasis';
import type { SessionInput } from '../program/strengthModel/sessionAnalysis';

const machine = exerciseById('leg-extension')!;
const cable = exerciseById('cable-hip-abduction')!;
const bar = exerciseById('back-squat')!;
const assisted = exerciseById('assisted-pull-up')!;
const gym = (patch: Partial<GymProfile> = {}): GymProfile => ({ ...DEFAULT_PROFILE, id: 'g', name: 'Proefzaal', stackStepKg: 2.5, ...patch });
const withLearned = (kg: number[], only = false, p: Partial<GymProfile> = {}) => gym({ ...p, exerciseStandsKg: { [machine.id]: { kg, ...(only ? { only: true } : {}) } } });
const ok = (r: ReturnType<typeof learnMachineWeight>) => {
  if (!r.ok) throw new Error(`geen stand: ${r.reason}`);
  return r;
};

describe('learnedWeightsFor', () => {
  it('the first time: no positions, not stored, no closed list', () => {
    expect(learnedWeightsFor(gym(), machine)).toEqual({ kg: [], only: false, stored: false });
  });
  it('an old list and an old range are positions with "alleen deze"', () => {
    const p = gym({ exerciseWeightsKg: { [machine.id]: [5] }, exerciseWeightRanges: { [machine.id]: [{ startKg: 10, endKg: 20, stepKg: 5 }] } });
    expect(learnedWeightsFor(p, machine)).toEqual({ kg: [5, 10, 15, 20], only: true, stored: false });
  });
  it('a range in pounds gives the kilo\'s of now', () => {
    const p = gym({ exerciseWeightRanges: { [machine.id]: [{ startKg: 10, endKg: 30, stepKg: 10, unit: 'lb' }] } });
    expect(learnedWeightsFor(p, machine)?.kg).toEqual([4.5, 9.1, 13.6]);
  });
  it('no positions for a barbell and for the assistance of a pull-up station', () => {
    expect(learnedWeightsFor(gym(), bar)).toBeUndefined();
    expect(learnedWeightsFor(gym(), assisted)).toBeUndefined();
  });
});

describe('learnMachineWeight', () => {
  it('the first position on an empty machine', () => {
    const r = ok(learnMachineWeight(gym(), machine, 20));
    expect(r.kg).toBe(20);
    expect(r.profile.exerciseStandsKg).toEqual({ [machine.id]: { kg: [20] } });
  });
  it('between two positions is added, ascending', () => {
    expect(ok(learnMachineWeight(withLearned([14, 23]), machine, 20)).profile.exerciseStandsKg?.[machine.id].kg).toEqual([14, 20, 23]);
  });
  it('above the highest is added', () => {
    expect(ok(learnMachineWeight(withLearned([7, 14, 23, 32]), machine, 41)).profile.exerciseStandsKg?.[machine.id].kg).toEqual([7, 14, 23, 32, 41]);
  });
  it('0, negative and nothing do not become a position', () => {
    expect(learnMachineWeight(gym(), machine, 0)).toEqual({ ok: false, reason: 'zero' });
    expect(learnMachineWeight(gym(), machine, -5)).toEqual({ ok: false, reason: 'zero' });
    expect(learnMachineWeight(gym(), machine, Number.NaN)).toEqual({ ok: false, reason: 'zero' });
  });
  it('a weight that looks like pounds does not', () => {
    expect(learnMachineWeight(gym(), machine, 40.82)).toEqual({ ok: false, reason: 'decimals' });
    expect(learnMachineWeight(gym(), machine, 6.8)).toEqual({ ok: false, reason: 'pounds' });
  });
  it('more than one decimal does not; equal within 0,01 is the same position', () => {
    expect(learnMachineWeight(gym(), machine, 12.35)).toEqual({ ok: false, reason: 'decimals' });
    expect(learnMachineWeight(withLearned([12.5]), machine, 12.5000001)).toEqual({ ok: false, reason: 'known' });
  });
  it('the 41st position does not', () => {
    const forty = Array.from({ length: 40 }, (_, i) => i + 1);
    expect(learnMachineWeight(withLearned(forty), machine, 50)).toEqual({ ok: false, reason: 'full' });
  });
  it('a position plus an add-on weight does not (70 + 2,3)', () => {
    expect(learnMachineWeight(withLearned([70], false, { addOnKg: [2.3] }), machine, 72.3)).toEqual({ ok: false, reason: 'add_on' });
  });
  it('a training without a machine: never a position', () => {
    expect(learnMachineWeight(gym(), bar, 60)).toEqual({ ok: false, reason: 'no_stack' });
    expect(learnMachineWeight(gym(), assisted, 20)).toEqual({ ok: false, reason: 'no_stack' });
    expect(learnMachineWeight(gym(), undefined, 20)).toEqual({ ok: false, reason: 'no_stack' });
  });
  it('an old list is converted in one go: positions with only, old fields of that machine gone, the rest stays', () => {
    const p = gym({ exerciseWeightsKg: { [machine.id]: [10, 20], [cable.id]: [5] }, exerciseWeightRanges: { [machine.id]: [{ startKg: 30, endKg: 40, stepKg: 10 }] } });
    const r = ok(learnMachineWeight(p, machine, 25));
    expect(r.profile.exerciseStandsKg).toEqual({ [machine.id]: { kg: [10, 20, 25, 30, 40], only: true } });
    expect(r.profile.exerciseWeightsKg).toEqual({ [cable.id]: [5] });
    expect(r.profile.exerciseWeightRanges).toBeUndefined();
  });
  it('an old range with more than 40 weights stays as it was', () => {
    const p = gym({ exerciseWeightRanges: { [machine.id]: [{ startKg: 1, endKg: 100, stepKg: 1 }] } });
    expect(learnMachineWeight(p, machine, 100.5)).toEqual({ ok: false, reason: 'full' });
  });
});

describe('forgetMachineWeight (Terugdraaien and crossing out)', () => {
  it('removes only that position and keeps the key, also when it gets empty', () => {
    expect(forgetMachineWeight(withLearned([14, 20, 23]), machine, 20)?.exerciseStandsKg?.[machine.id]).toEqual({ kg: [14, 23] });
    expect(forgetMachineWeight(withLearned([20]), machine, 20)?.exerciseStandsKg?.[machine.id]).toEqual({ kg: [] });
  });
  it('nothing to do when the position is not there', () => {
    expect(forgetMachineWeight(withLearned([14]), machine, 20)).toBeUndefined();
  });
  it('a crossed out position does not come back from your logs', () => {
    const struck = forgetMachineWeight(withLearned([7, 77]), machine, 77)!;
    expect(seedLearnedWeights(struck, machine, [7, 77, 77])).toBeUndefined();
    const settings = resolveStrengthSettings({ activeProfileId: 'g', profiles: [struck] });
    const sessions: SessionInput[] = [{ date: '2026-11-01', sets: [{ reps: 10, weightKg: 77 }, { reps: 10, weightKg: 7 }] }];
    expect(usedBefore({ sessions, date: '2026-11-09', settings, exercise: machine })).toEqual([7]);
  });
});

describe('seedLearnedWeights (reading in from your trainings)', () => {
  it('takes over the used weights once, without pounds and without two decimals', () => {
    const seeded = seedLearnedWeights(gym(), machine, [7, 14, 14, 23, 40.82, 12.35, 32])!;
    expect(seeded.exerciseStandsKg?.[machine.id]).toEqual({ kg: [7, 14, 23, 32] });
    expect(seedLearnedWeights(seeded, machine, [7, 50])).toBeUndefined();
  });
  it('without used weights an empty key: that is read in too', () => {
    expect(seedLearnedWeights(gym(), machine, [])?.exerciseStandsKg).toEqual({ [machine.id]: { kg: [] } });
  });
  it('a position plus an add-on weight does not become a position', () => {
    expect(seedLearnedWeights(gym({ addOnKg: [2.3] }), machine, [70, 72.3])?.exerciseStandsKg?.[machine.id].kg).toEqual([70]);
  });
  it('more than 40: the 40 you used most often', () => {
    const used = [...Array.from({ length: 45 }, (_, i) => i + 1), ...Array.from({ length: 40 }, (_, i) => i + 6)];
    const kg = seedLearnedWeights(gym(), machine, used)!.exerciseStandsKg![machine.id].kg;
    expect(kg).toHaveLength(40);
    expect(kg[0]).toBe(6);
  });
  it('a machine with an old list is not read in', () => {
    expect(seedLearnedWeights(gym({ exerciseWeightsKg: { [machine.id]: [5, 10] } }), machine, [7])).toBeUndefined();
  });
  it('nothing for a training without a machine', () => {
    expect(seedLearnedWeights(gym(), bar, [60, 80])).toBeUndefined();
  });
});

describe('learnedAfterTick and the setting Standen onthouden', () => {
  const raw: StrengthSettings = { activeProfileId: 'g', profiles: [gym(), { ...gym(), id: 'h', name: 'Andere zaal' }] };
  it('off: read in nothing and remember nothing, the behaviour of now', () => {
    expect(learnedAfterTick(raw, machine, 20, { remember: false, usedKg: [7, 14] })).toEqual({ kind: 'none', reason: 'off' });
    expect(seedOnOpen(raw, machine, { remember: false, usedKg: [7, 14] })).toBeUndefined();
  });
  it('on: first read in, then the new position; only the active profile changes', () => {
    const out = learnedAfterTick(raw, machine, 20, { remember: true, usedKg: [7, 14, 23, 32] });
    expect(out.kind).toBe('learned');
    if (out.kind !== 'learned') return;
    expect(out.kg).toBe(20);
    expect(out.settings.profiles?.[0].exerciseStandsKg?.[machine.id].kg).toEqual([7, 14, 20, 23, 32]);
    expect(out.settings.profiles?.[1]).toEqual(raw.profiles?.[1]);
  });
  it('a warm-up set counts: every ticked weight on the block', () => {
    // The caller passes every ticked weight; the rule does not look at the kind of set.
    expect(learnedAfterTick(raw, machine, 9, { remember: true, usedKg: [] }).kind).toBe('learned');
  });
  it('a known weight after reading in: only the reading in is written', () => {
    expect(learnedAfterTick(raw, machine, 14, { remember: true, usedKg: [14] }).kind).toBe('seeded');
    const seeded = { ...raw, profiles: [withLearned([14]), raw.profiles![1]] };
    expect(learnedAfterTick(seeded, machine, 14, { remember: true })).toEqual({ kind: 'none', reason: 'known' });
  });
  it('Terugdraaien on the settings', () => {
    const out = learnedAfterTick(raw, machine, 20, { remember: true });
    if (out.kind !== 'learned') throw new Error('geen stand');
    expect(withMachineWeightForgotten(out.settings, machine, 20)?.profiles?.[0].exerciseStandsKg?.[machine.id]).toEqual({ kg: [] });
  });
});

describe('the model with positions', () => {
  const sevens = [7, 14, 23, 32];
  it('learnedStack without filling: within the positions nothing in between, above them the last difference', () => {
    const list = learnedStack(sevens, 2.5, { fillGaps: false })!;
    expect(list.filter((w) => w > 7 && w < 32)).toEqual([14, 23]);
    expect(list.slice(4, 6)).toEqual([41, 50]);
    expect(list[0]).toBe(7);
  });
  it('learnedStack with filling stays as it was', () => {
    expect(learnedStack(sevens, 2.5)).toEqual(learnedStack(sevens, 2.5, {}));
    expect(learnedStack(sevens, 2.5)!.some((w) => w > 7 && w < 14)).toBe(true);
  });
  it('candidatesFor: a machine with positions gets no fake weights', () => {
    const c = candidatesFor(machine, withLearned(sevens), { stackWeights: 'learned', usedKg: [7, 9.5, 14] })!.map((x) => x.externalKg);
    expect(c.filter((w) => w < 32)).toEqual([7, 14, 23]);
  });
  it('Alleen wat je gebruikte: exactly the positions', () => {
    expect(candidatesFor(machine, withLearned(sevens), { stackWeights: 'used_only' })!.map((x) => x.externalKg)).toEqual(sevens);
  });
  it('Stappen van je profiel ignores the positions, except with only', () => {
    expect(candidatesFor(machine, withLearned(sevens), { stackWeights: 'profile' })!.map((x) => x.externalKg).slice(0, 3)).toEqual([2.5, 5, 7.5]);
    expect(candidatesFor(machine, withLearned(sevens, true), { stackWeights: 'profile' })!.map((x) => x.externalKg)).toEqual(sevens);
  });
  it('only is the same as the old closed list', () => {
    const old = candidatesFor(machine, gym({ exerciseWeightsKg: { [machine.id]: sevens } }), { stackWeights: 'learned', usedKg: [50] });
    const now = candidatesFor(machine, withLearned(sevens, true), { stackWeights: 'learned', usedKg: [50] });
    expect(now).toEqual(old);
    expect(ownWeightsFor(withLearned(sevens, true), machine)).toEqual(sevens);
    expect(ownWeightsFor(withLearned(sevens), machine)).toBeUndefined();
  });
  it('usedBefore: with a key the positions, without a key the log as before', () => {
    const sessions: SessionInput[] = [{ date: '2026-11-01', sets: [{ reps: 10, weightKg: 9.5 }] }];
    const settingsWith = resolveStrengthSettings({ activeProfileId: 'g', profiles: [withLearned(sevens)] });
    expect(usedBefore({ sessions, date: '2026-11-09', settings: settingsWith, exercise: machine })).toEqual(sevens);
    expect(usedBefore({ sessions, date: '2026-11-09', settings: settingsWith })).toEqual([9.5]);
    expect(usedBefore({ sessions, date: '2026-11-09', settings: settingsWith, exercise: bar })).toEqual([9.5]);
  });
  it('"Alleen wat je gebruikte" also offers a weight you only ticked, never a typed one you removed', () => {
    const sets = [
      { reps: 10, weightKg: 34, weightKgAsked: 34 },
      { reps: 10, weightKg: 41, weightKgAsked: 55, forgeKg: 41 },
      { reps: 10, weightKg: 77, weightKgAsked: 34 },
    ];
    const sessions: SessionInput[] = [{ date: '2026-11-01', sets }];
    for (const kg of [[20], []]) {
      const profile = withLearned(kg);
      const settings = resolveStrengthSettings({ activeProfileId: 'g', profiles: [profile], stackWeights: 'used_only' });
      const usedKg = usedBefore({ sessions, date: '2026-11-09', settings, exercise: machine });
      expect(usedKg).toEqual([...kg, 34, 41]);
      expect(gymCandidates(machine, profile, { usedKg, stackWeights: 'used_only' })!.map((c) => c.externalKg)).toEqual([...kg, 34, 41]);
    }
  });
});

describe('storage of the positions', () => {
  it('normalizeProfile: junk out, limits, no duplicates, ascending, at most 40, empty list stays', () => {
    const p = normalizeProfile({ ...gym(), exerciseStandsKg: {
      [machine.id]: { kg: [32, 7, 'x', 0.1, 7.001, 501, 14, 23], only: true },
      [cable.id]: { kg: [] },
      veel: { kg: Array.from({ length: 45 }, (_, i) => i + 1) },
      kapot: 'nee',
      leeg: { kg: 'nee' },
    } })!;
    expect(p.exerciseStandsKg?.[machine.id]).toEqual({ kg: [7, 14, 23, 32], only: true });
    expect(p.exerciseStandsKg?.[cable.id]).toEqual({ kg: [] });
    expect(p.exerciseStandsKg?.veel.kg).toHaveLength(40);
    expect(p.exerciseStandsKg?.kapot).toBeUndefined();
    expect(p.exerciseStandsKg?.leeg).toBeUndefined();
  });
  it('old profiles without the field read as always: without a list, with an own list, with a range, with a profile step', () => {
    const plain = normalizeProfile({ id: 'oud', name: 'Oud', stackStepKg: 2.5 })!;
    expect(plain.exerciseStandsKg).toBeUndefined();
    expect(plain.stackStepKg).toBe(2.5);
    expect(candidatesFor(machine, plain, { stackWeights: 'profile' })![0].externalKg).toBe(2.5);
    const list = normalizeProfile({ id: 'oud', exerciseWeightsKg: { [machine.id]: [4.5, 9] } })!;
    expect(list.exerciseStandsKg).toBeUndefined();
    expect(ownWeightsFor(list, machine)).toEqual([4.5, 9]);
    const range = normalizeProfile({ id: 'oud', exerciseWeightRanges: { [machine.id]: [{ startKg: 4.5, endKg: 18, stepKg: 4.5 }] } })!;
    expect(ownWeightsFor(range, machine)).toEqual([4.5, 9, 13.5, 18]);
    expect(candidatesFor(machine, range, { stackWeights: 'learned', usedKg: [30] })!.map((c) => c.externalKg)).toEqual([4.5, 9, 13.5, 18]);
  });
  it('a new gym starts without positions', () => {
    const raw: StrengthSettings = { activeProfileId: 'g', profiles: [withLearned([7, 14])] };
    const next = withNewProfile(raw, 'Tweede zaal')!;
    expect(next.profiles?.find((p) => p.id === next.activeProfileId)?.exerciseStandsKg).toBeUndefined();
  });
  it('saving the old form makes the list the truth for that machine; other positions stay', () => {
    const raw: StrengthSettings = { activeProfileId: 'g', profiles: [gym({ exerciseStandsKg: { [machine.id]: { kg: [7] }, [cable.id]: { kg: [5] } } })] };
    const p = withMachineSetup(raw, machine.id, { list: [10, 20] }).profiles![0];
    expect(p.exerciseWeightsKg).toEqual({ [machine.id]: [10, 20] });
    expect(p.exerciseStandsKg).toEqual({ [cable.id]: { kg: [5] } });
    expect(ownWeightsFor(p, machine)).toEqual([10, 20]);
  });
});

describe('the sheet: set, clear and show positions', () => {
  const raw = (p: GymProfile): StrengthSettings => ({ activeProfileId: 'g', profiles: [p] });
  const active = (s: StrengthSettings | undefined) => resolveStrengthSettings(s).profile;
  it('mergeLearnedWeights merges, ascending, at 0,01, and refuses more than 40', () => {
    expect(mergeLearnedWeights([14, 7], [23, 7.004, 0, 600])).toEqual({ kg: [7, 14, 23], tooMany: false });
    const many = Array.from({ length: 41 }, (_, i) => i + 1);
    expect(mergeLearnedWeights([5], many)).toEqual({ kg: [5], tooMany: true });
  });
  it('withLearnedWeightsSet writes the positions with the key, and an old list of only that machine goes away', () => {
    const start = raw(gym({ exerciseWeightsKg: { [machine.id]: [10, 20], [cable.id]: [5] } }));
    const next = withLearnedWeightsSet(start, machine, [20, 14, 7], true)!;
    const p = active(next);
    expect(p.exerciseStandsKg).toEqual({ [machine.id]: { kg: [7, 14, 20], only: true } });
    expect(p.exerciseWeightsKg).toEqual({ [cable.id]: [5] });
    expect(learnedWeightsFor(p, machine)).toEqual({ kg: [7, 14, 20], only: true, stored: true });
  });
  it('only these positions without positions is not closed, and a barbell gets nothing', () => {
    expect(active(withLearnedWeightsSet(raw(gym()), machine, [], true))!.exerciseStandsKg).toEqual({ [machine.id]: { kg: [] } });
    expect(withLearnedWeightsSet(raw(gym()), bar, [20], false)).toBeUndefined();
    expect(withLearnedWeightsSet(raw(gym()), machine, Array.from({ length: 41 }, (_, i) => i + 1), false)).toBeUndefined();
  });
  it('Standen wissen leaves an empty key: what you cleared does not come back from your logs', () => {
    const next = withLearnedWeightsCleared(raw(withLearned([7, 14])), machine)!;
    const p = active(next);
    expect(p.exerciseStandsKg).toEqual({ [machine.id]: { kg: [] } });
    expect(seedLearnedWeights(p, machine, [7, 14])).toBeUndefined();
  });
  it('Terugdraaien after Standen wissen puts back exactly what was there, also an old list or no key', () => {
    const withOld = raw(gym({ exerciseWeightsKg: { [machine.id]: [10, 20], [cable.id]: [5] }, exerciseWeightRanges: { [machine.id]: [{ startKg: 30, endKg: 40, stepKg: 5 }] } }));
    const before = learnedWeightsBefore(withOld, machine)!;
    const wiped = withLearnedWeightsCleared(withOld, machine)!;
    expect(active(wiped).exerciseWeightsKg).toEqual({ [cable.id]: [5] });
    const back = withLearnedWeightsRestored(wiped, before)!;
    expect(active(back).exerciseWeightsKg).toEqual({ [machine.id]: [10, 20], [cable.id]: [5] });
    expect(active(back).exerciseWeightRanges).toEqual({ [machine.id]: [{ startKg: 30, endKg: 40, stepKg: 5 }] });
    expect(active(back).exerciseStandsKg).toBeUndefined();
    // With machine weights: the weights and the choice come back.
    const learned = raw(withLearned([7, 14]));
    const b2 = learnedWeightsBefore(learned, machine)!;
    expect(learnedWeightsFor(active(withLearnedWeightsRestored(withLearnedWeightsCleared(learned, machine)!, b2)!), machine)).toEqual(learnedWeightsFor(active(learned), machine));
    // Another gym is active, so undoing touches nothing.
    expect(withLearnedWeightsRestored({ ...wiped, activeProfileId: 'ander', profiles: [...(wiped.profiles ?? []), { ...gym(), id: 'ander', name: 'Andere zaal' }] }, before)).toBeUndefined();
    expect(learnedWeightsBefore(withOld, bar)).toBeUndefined();
  });
  it('the row counts machines with positions, also an old list, and not an empty key', () => {
    expect(machineListCount(gym())).toBe(0);
    expect(machineListCount(withLearned([7]))).toBe(1);
    expect(machineListCount(withLearned([]))).toBe(0);
    expect(machineListCount(gym({ exerciseWeightsKg: { [machine.id]: [10, 20] } }))).toBe(1);
  });
  it('the words: the line, and the value in the row', () => {
    expect(learnedNoteText(20, 'Kabel roeien')).toBe('Stand 20 kg onthouden voor Kabel roeien.');
    expect(learnedWeightsSummary([7, 14, 23, 32], false)).toBe('7, 14, 23, 32');
    expect(learnedWeightsSummary([7, 14, 23, 32], true)).toBe('7, 14, 23, 32, alleen deze');
    expect(learnedWeightsSummary([7, 14, 23, 32, 41, 50, 59], false)).toBe('7 tot 59 kg');
  });
  it('usedKgFromLogs reads working and warm-up sets of this gym and logs without a gym, and changes nothing', () => {
    const log = (id: string, gymProfileId: string | undefined, kg: number[]): SessionLog => ({
      id, templateId: 't', type: 'strength', completedDate: '2026-11-01', completedAt: '2026-11-01T10:00:00.000Z', variant: 'full', durationMinutes: 50, source: 'manual',
      ...(gymProfileId ? { gymProfileId } : {}),
      strengthData: [{ exerciseName: 'Leg Extension', exerciseId: machine.id, sets: kg.map((w) => ({ reps: 10, weightKg: w })) }],
    }) as SessionLog;
    const logs = [log('a', 'g', [7, 14]), log('b', 'andere', [99]), log('c', undefined, [23, 0])];
    const before = JSON.stringify(logs);
    expect(usedKgFromLogs(logs, machine, 'g')).toEqual([7, 14, 23]);
    expect(usedKgFromLogs(logs, bar, 'g')).toEqual([]);
    expect(JSON.stringify(logs)).toBe(before);
  });
});

describe('Standen onthouden off: the behaviour of now', () => {
  it('read in nothing and remember nothing, existing positions keep working', () => {
    const start: StrengthSettings = { activeProfileId: 'g', profiles: [withLearned([7, 14])] };
    expect(learnedAfterTick(start, machine, 20, { remember: false, usedKg: [7, 14, 20] })).toEqual({ kind: 'none', reason: 'off' });
    expect(seedOnOpen(start, machine, { remember: false, usedKg: [7] })).toBeUndefined();
    expect(learnedWeightsFor(withLearned([7, 14]), machine)?.kg).toEqual([7, 14]);
  });
});

describe('a position only comes from a weight you typed yourself', () => {
  const row = (id: string, over: object) => ({ id, kind: 'work', target: { weightKg: 50, repsLow: 8, repsHigh: 10 }, done: false, ...over }) as never;
  const exercise = (rows: unknown[]) => ({ slot: 's', exerciseId: machine.id, name: 'x', known: true, rows, restSec: 90 }) as never;
  it('Alles afvinken never remembers a proposed target weight', () => {
    const before = exercise([row('a', { edited: true, weightKg: 23 }), row('b', {}), row('c', { weightKg: 50 })]);
    const na = exercise([row('a', { edited: true, weightKg: 23, done: true }), row('b', { weightKg: 50, done: true }), row('c', { weightKg: 50, done: true })]);
    expect(ownWeightsTickedAll(before, na)).toEqual([23]);
    expect(ownWeightsTickedAll(undefined, na)).toEqual([]);
  });
  it('a ticked weight Forge filled in counts for nothing, a typed one does', () => {
    expect(typedWeightKg(row('a', { weightKg: 50 }))).toBeUndefined();
    // A weight Forge adjusted during the training is its own too.
    expect(typedWeightKg(row('a', { weightKg: 57, forgeKg: 57 }))).toBeUndefined();
    expect(typedWeightKg(row('a', { weightKg: 55, forgeKg: 57, edited: true }))).toBe(55);
    // Reps you typed do not make the weight yours.
    expect(typedWeightKg(row('a', { weightKg: 50, reps: 12, edited: true }))).toBeUndefined();
    // Without a proposal the weight can only come from you.
    expect(typedWeightKg(row('a', { target: { repsLow: 8, repsHigh: 10 }, weightKg: 23, edited: true }))).toBe(23);
    // A set that moved along with a weight you typed elsewhere holds a number of Forge.
    expect(typedWeightKg(row('a', { weightKg: 59 }))).toBeUndefined();
  });
  it('a machine you never type on keeps the same weights to choose from', () => {
    const stored = withLearned([20], false, { stackStepKg: 7 });
    const raw: StrengthSettings = { activeProfileId: stored.id, profiles: [stored] };
    const out = learnedAfterTick(raw, machine, typedWeightKg(row('a', { target: { weightKg: 34, repsLow: 8, repsHigh: 10 }, weightKg: 34 })), { remember: true });
    expect(out).toEqual({ kind: 'none', reason: 'zero' });
    // The proposal came out of this list and the step of the gym, so it is still among them.
    expect(gymCandidates(machine, stored, { usedKg: [20] })!.map((c) => c.externalKg)).toContain(34);
  });
  it('a damaged list does not stay silently empty: the machine is read in again', () => {
    const broken = gym({ exerciseStandsKg: { [machine.id]: { kg: ['x'] as unknown as number[] } } });
    expect(learnedWeightsFor(broken, machine)?.stored).toBe(false);
    expect(seedLearnedWeights(broken, machine, [7])?.exerciseStandsKg?.[machine.id]).toEqual({ kg: [7] });
    expect(learnedWeightsFor(withLearned([]), machine)?.stored).toBe(true);
  });
  it('an old list of more than 40 weights stays as it was with Terugdraaien', () => {
    const long = gym({ exerciseWeightRanges: { [machine.id]: [{ startKg: 1, endKg: 60, stepKg: 1 }] } });
    expect(forgetMachineWeight(long, machine, 5)).toBeUndefined();
  });
});
