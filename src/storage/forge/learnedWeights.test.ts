import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionLogsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { clearLearnedWeightsNow, forgetMachineWeightNow, rememberMachineWeight, restoreLearnedWeightsNow, saveLearnedWeightsNow, savePlateLoadingNow, seedLearnedWeightsNow, type LearnedWeightsIo } from './learnedWeights';
import { exerciseById } from '../../data/exercises';
import { DEFAULT_PROFILE, type GymProfile } from '../../engine/forge/program/strengthSettings/gymProfile';
import { resolveStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { ownWeightsFor } from '../../engine/forge/exercises/machineWeights';
import type { SessionLog } from '../../models/training';

const machine = exerciseById('leg-extension')!;
const gym = (patch: Partial<GymProfile> = {}): GymProfile => ({ ...DEFAULT_PROFILE, id: 'g', name: 'Proefzaal', stackStepKg: 2.5, ...patch });
const stored = async () => (await SettingsRepo.get()).strengthModel;
const learnedNow = async () => resolveStrengthSettings(await stored()).profile.exerciseStandsKg?.[machine.id];

async function importEnvelope(payload: unknown) {
  const backup = normalizeBackupToCurrentModel(payload);
  const categorySelections = defaultActionsForMode('full_restore');
  const planPolicy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, categorySelections, planPolicy);
  const snapshot = await createPreImportSnapshot();
  const conflicts = preview.diffByCategory.flatMap((d) => d.conflicts);
  await applyImportPlan(backup, createImportPlan(backup, 'full_restore', categorySelections, planPolicy, conflicts, snapshot.id));
}

const strengthLog: SessionLog = {
  id: 'kracht-1', templateId: 'tpl', type: 'strength', completedDate: '2026-11-01', completedAt: '2026-11-01T10:00:00.000Z', variant: 'full', durationMinutes: 50, source: 'manual',
  gymProfileId: 'g',
  exercises: [{ exerciseName: 'Leg Extension', exerciseId: machine.id, sets: [{ reps: 10, weightKg: 77 }, { reps: 10, weightKg: 7 }] }],
} as SessionLog;

describe('writing away machine weights', () => {
  beforeEach(async () => {
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: { activeProfileId: 'g', profiles: [gym()] } });
  });

  it('remembers a machine weight, and a training you close and open still has it', async () => {
    expect(await rememberMachineWeight({ exercise: machine, weightKg: 20, remember: true })).toEqual({ kind: 'learned', kg: 20 });
    expect(await learnedNow()).toEqual({ kg: [20] });
  });

  it('Terugdraaien removes only that machine weight', async () => {
    await rememberMachineWeight({ exercise: machine, weightKg: 14, remember: true });
    await rememberMachineWeight({ exercise: machine, weightKg: 20, remember: true });
    expect(await forgetMachineWeightNow({ exercise: machine, weightKg: 20 })).toEqual({ kind: 'forgotten', kg: 20 });
    expect(await learnedNow()).toEqual({ kg: [14] });
    expect(await forgetMachineWeightNow({ exercise: machine, weightKg: 20 })).toEqual({ kind: 'none', reason: 'gone' });
  });

  it('the way of loading is stored for this gym next to a machine weight of the same moment, and a hanging write says so', async () => {
    const input = { gymId: 'g', exerciseId: 'hack-squat', today: '2026-12-10' };
    await Promise.all([rememberMachineWeight({ exercise: machine, weightKg: 14, remember: true }), savePlateLoadingNow({ ...input, oneTotal: true })]);
    const gymNow = resolveStrengthSettings(await stored()).profile;
    expect(gymNow.exerciseMachine).toEqual({ 'hack-squat': [{ since: '2026-12-10', loading: 'one_total' }] });
    expect(gymNow.exerciseStandsKg?.[machine.id]).toEqual({ kg: [14] });
    await Promise.all([savePlateLoadingNow({ ...input, oneTotal: false }), savePlateLoadingNow({ ...input, oneTotal: true }), savePlateLoadingNow({ ...input, oneTotal: false })]);
    expect(resolveStrengthSettings(await stored()).profile.exerciseMachine).toBeUndefined();
    const broken: LearnedWeightsIo = { read: stored, write: async () => { throw new Error('vol'); } };
    expect(await savePlateLoadingNow({ ...input, oneTotal: true }, broken)).toEqual({ kind: 'failed' });
    expect(await savePlateLoadingNow({ ...input, gymId: 'weg', oneTotal: true })).toMatchObject({ kind: 'too_many' });
  });

  it('two taps shortly after each other: no machine weight is lost', async () => {
    await Promise.all([rememberMachineWeight({ exercise: machine, weightKg: 14, remember: true }), rememberMachineWeight({ exercise: machine, weightKg: 23, remember: true })]);
    expect(await learnedNow()).toEqual({ kg: [14, 23] });
  });

  it('an error halfway through writing leaves everything as it was', async () => {
    await SettingsRepo.set({ strengthModel: { activeProfileId: 'g', profiles: [gym({ exerciseWeightsKg: { [machine.id]: [10, 20] } })] } });
    const before = await stored();
    const failing: LearnedWeightsIo = { read: stored, write: () => Promise.reject(new Error('schijf vol')) };
    expect(await rememberMachineWeight({ exercise: machine, weightKg: 25, remember: true }, failing)).toEqual({ kind: 'failed' });
    expect(await stored()).toEqual(before);
    expect(ownWeightsFor(resolveStrengthSettings(await stored()).profile, machine)).toEqual([10, 20]);
    expect(await rememberMachineWeight({ exercise: machine, weightKg: 25, remember: true })).toEqual({ kind: 'learned', kg: 25 });
  });

  it('a write that hangs has a limit in time', async () => {
    const hanging: LearnedWeightsIo = { read: stored, write: () => new Promise(() => undefined) };
    vi.useFakeTimers();
    try {
      const pending = rememberMachineWeight({ exercise: machine, weightKg: 30, remember: true }, hanging);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await pending).toEqual({ kind: 'failed' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('reading from your trainings once; a struck-off machine weight does not come back; the log stays the same', async () => {
    await SessionLogsRepo.put(strengthLog);
    const logBefore = JSON.stringify(await SessionLogsRepo.getAll());
    expect(await seedLearnedWeightsNow({ exercise: machine, remember: true, usedKg: [77, 7] })).toEqual({ kind: 'seeded' });
    expect(await learnedNow()).toEqual({ kg: [7, 77] });
    await forgetMachineWeightNow({ exercise: machine, weightKg: 77 });
    expect(await seedLearnedWeightsNow({ exercise: machine, remember: true, usedKg: [77, 7] })).toEqual({ kind: 'none', reason: 'known' });
    expect(await learnedNow()).toEqual({ kg: [7] });
    expect(JSON.stringify(await SessionLogsRepo.getAll())).toBe(logBefore);
  });

  it('a training without a machine and the setting off write nothing', async () => {
    const before = await stored();
    expect(await rememberMachineWeight({ exercise: exerciseById('back-squat'), weightKg: 60, remember: true })).toEqual({ kind: 'none', reason: 'no_stack' });
    expect(await rememberMachineWeight({ exercise: machine, weightKg: 20, remember: false, usedKg: [7] })).toEqual({ kind: 'none', reason: 'off' });
    expect(await stored()).toEqual(before);
  });
});

describe('machine weights in the back-up', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('go there and back', async () => {
    const mine: StrengthSettings = { activeProfileId: 'g', profiles: [gym({ exerciseStandsKg: { [machine.id]: { kg: [7, 14, 23, 32], only: true }, 'cable-fly': { kg: [] } } })] };
    await SettingsRepo.set({ strengthModel: mine });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await wipeAllData();
    await importEnvelope(envelope);
    expect(resolveStrengthSettings(await stored()).profile.exerciseStandsKg).toEqual({ [machine.id]: { kg: [7, 14, 23, 32], only: true }, 'cable-fly': { kg: [] } });
  });

  it('an old back-up without machine weights, with list and range (also in pounds), reads as before', async () => {
    await SettingsRepo.set({ strengthModel: { activeProfileId: 'g', profiles: [gym()] } });
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    const oldProfile = { id: 'g', name: 'Proefzaal', barsKg: [20], platesKg: [5], dumbbells: { startKg: 2, stepKg: 2, upToKg: 10, thenStepKg: 2.5, maxKg: 50 }, stackStepKg: 2.5,
      exerciseWeightsKg: { [machine.id]: [4.5, 9] }, exerciseWeightRanges: { 'cable-fly': [{ startKg: 10, endKg: 30, stepKg: 10, unit: 'lb' }] } };
    envelope.payload.settings.strengthModel = { activeProfileId: 'g', profiles: [oldProfile] };
    await wipeAllData();
    await importEnvelope(envelope);
    const profile = resolveStrengthSettings(await stored()).profile;
    expect(profile.exerciseStandsKg).toBeUndefined();
    expect(profile.stackStepKg).toBe(2.5);
    expect(ownWeightsFor(profile, machine)).toEqual([4.5, 9]);
    expect(ownWeightsFor(profile, exerciseById('cable-fly'))).toEqual([4.5, 9.1, 13.6]);
  });
});

describe('the sheet: saving and clearing', () => {
  beforeEach(async () => {
    await wipeAllData();
    await SettingsRepo.set({ strengthModel: { activeProfileId: 'g', profiles: [gym()] } });
  });

  it('saves the machine weights and passes on the new settings', async () => {
    const out = await saveLearnedWeightsNow({ exercise: machine, kg: [23, 7, 14], only: true });
    expect(out.kind).toBe('saved');
    expect(await learnedNow()).toEqual({ kg: [7, 14, 23], only: true });
  });

  it('Standen wissen leaves an empty list, and reading from your logs does not come back', async () => {
    await saveLearnedWeightsNow({ exercise: machine, kg: [7, 14], only: false });
    expect((await clearLearnedWeightsNow({ exercise: machine })).kind).toBe('saved');
    expect(await learnedNow()).toEqual({ kg: [] });
    expect(await seedLearnedWeightsNow({ exercise: machine, remember: true, usedKg: [7, 77] })).toEqual({ kind: 'none', reason: 'known' });
  });

  it('Standen wissen and then Terugdraaien puts the machine weights back; a failed attempt leaves everything as it was', async () => {
    await saveLearnedWeightsNow({ exercise: machine, kg: [7, 14], only: true });
    const out = await clearLearnedWeightsNow({ exercise: machine });
    if (out.kind !== 'saved') throw new Error('wissen lukte niet');
    expect(await learnedNow()).toEqual({ kg: [] });
    const wiped = await stored();
    const failing: LearnedWeightsIo = { read: stored, write: () => Promise.reject(new Error('schijf vol')) };
    expect(await restoreLearnedWeightsNow({ before: out.before }, failing)).toEqual({ kind: 'failed' });
    expect(await stored()).toEqual(wiped);
    expect((await restoreLearnedWeightsNow({ before: out.before })).kind).toBe('saved');
    expect(await learnedNow()).toEqual({ kg: [7, 14], only: true });
  });

  it('more than 40 machine weights is not saved', async () => {
    const before = await stored();
    expect(await saveLearnedWeightsNow({ exercise: machine, kg: Array.from({ length: 41 }, (_, i) => i + 1), only: false })).toEqual({ kind: 'too_many' });
    expect(await stored()).toEqual(before);
  });

  it('a read that hangs does not hold the queue: Opslaan and Standen wissen get their turn after it', async () => {
    vi.useFakeTimers();
    try {
      const hangingRead: LearnedWeightsIo = { read: () => new Promise(() => undefined), write: () => Promise.resolve() };
      const first = rememberMachineWeight({ exercise: machine, weightKg: 20, remember: true }, hangingRead);
      const second = saveLearnedWeightsNow({ exercise: machine, kg: [7, 14], only: false });
      await vi.advanceTimersByTimeAsync(5000);
      expect(await first).toEqual({ kind: 'failed' });
      await vi.advanceTimersByTimeAsync(100);
      expect((await second).kind).toBe('saved');
    } finally {
      vi.useRealTimers();
    }
    expect(await learnedNow()).toEqual({ kg: [7, 14] });
  });

  it('a failed write, or a write that hangs, gives a clear outcome and leaves everything as it was', async () => {
    await saveLearnedWeightsNow({ exercise: machine, kg: [7, 14], only: false });
    const before = await stored();
    const failing: LearnedWeightsIo = { read: stored, write: () => Promise.reject(new Error('schijf vol')) };
    expect(await saveLearnedWeightsNow({ exercise: machine, kg: [7], only: false }, failing)).toEqual({ kind: 'failed' });
    expect(await clearLearnedWeightsNow({ exercise: machine }, failing)).toEqual({ kind: 'failed' });
    vi.useFakeTimers();
    try {
      const hanging: LearnedWeightsIo = { read: stored, write: () => new Promise(() => undefined) };
      const pending = saveLearnedWeightsNow({ exercise: machine, kg: [7], only: false }, hanging);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await pending).toEqual({ kind: 'failed' });
    } finally {
      vi.useRealTimers();
    }
    expect(await stored()).toEqual(before);
  });
});
