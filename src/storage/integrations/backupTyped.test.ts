// Made-up data. Notes, rests, gyms and machine weights that you typed survive an old back-up, and survive undoing it.

import { beforeEach, describe, expect, it } from 'vitest';
import { BackupSnapshotsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { DEFAULT_PROFILE, type GymProfile } from '../../engine/forge/program/strengthSettings/gymProfile';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { buildBackupEnvelope } from './backupExport';
import { backupFileText } from './backupFile';
import { openBackupText } from './backupOpen';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';

const gym = (id: string, extra: Partial<GymProfile> = {}): GymProfile => ({ ...DEFAULT_PROFILE, id, name: `Gym ${id}`, ...extra });
const model = async () => (await SettingsRepo.get()).strengthModel;
const gymNow = async (id: string) => (await model())?.profiles?.find((p) => p.id === id);
// The whole model as a screen would leave it: what is not in it is gone.
async function deviceHas(strengthModel: StrengthSettings | undefined) {
  await wipeAllData();
  if (strengthModel) await SettingsRepo.set({ strengthModel });
}
async function change(edit: (now: StrengthSettings) => StrengthSettings) {
  await SettingsRepo.set({ strengthModel: edit(structuredClone((await model()) ?? {})) });
}
async function fileWith(strengthModel: StrengthSettings): Promise<string> {
  await deviceHas(strengthModel);
  return backupFileText(await buildBackupEnvelope());
}
async function importFile(text: string): Promise<string> {
  const backup = await openBackupText(text);
  const selections = defaultActionsForMode('full_restore');
  const policy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot(backup.settings);
  await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id));
  // Copies are ordered by their time in milliseconds.
  await new Promise((resolve) => setTimeout(resolve, 5));
  return snapshot.id;
}

describe('an old back-up keeps what you typed after it', () => {
  beforeEach(wipeAllData);

  it('notes and rests join per exercise, and yours wins on the same one', async () => {
    const file = await fileWith({ exerciseNotes: { squat: 'old', row: 'file' }, restSeconds: { squat: 120 }, restAuto: false });
    await deviceHas({ exerciseNotes: { squat: 'new', curl: 'mine' }, restSeconds: { curl: 60 }, restAuto: true });
    await importFile(file);
    const after = await model();
    expect(after?.exerciseNotes).toEqual({ squat: 'new', row: 'file', curl: 'mine' });
    expect(after?.restSeconds).toEqual({ squat: 120, curl: 60 });
    // A preference still follows the file.
    expect(after?.restAuto).toBe(false);
  });

  it('a gym added since stays, and the gym you train in follows the file', async () => {
    const file = await fileWith({ activeProfileId: 'a', profiles: [gym('a')] });
    await deviceHas({ activeProfileId: 'b', profiles: [gym('b', { platesKg: [10] }), gym('a')] });
    await importFile(file);
    const after = await model();
    expect(after?.profiles?.map((p) => p.id)).toEqual(['a', 'b']);
    expect(after?.activeProfileId).toBe('a');
    expect((await gymNow('b'))?.platesKg).toEqual([10]);
  });

  it('the weights of machines join per machine, with the dated setups', async () => {
    const file = await fileWith({ profiles: [gym('a', {
      barsKg: [20], exerciseStepKg: { x: 2.5 }, exerciseWeightsKg: { x: [5, 10], y: [1, 2] },
      exerciseMachine: { press: [{ since: '2026-10-01', baseKg: 20 }] }, exerciseStandsKg: { w: { kg: [5, 10] } },
    })] });
    await deviceHas({ profiles: [gym('a', {
      barsKg: [15], exerciseStepKg: { z: 5 }, exerciseWeightRanges: { x: [{ startKg: 5, endKg: 50, stepKg: 5 }] },
      exerciseMachine: { press: [{ since: '2026-11-01', baseKg: 25 }] }, exerciseStandsKg: { w: { kg: [10, 15] } },
    })] });
    await importFile(file);
    const after = await gymNow('a');
    expect(after).toMatchObject({
      barsKg: [15], exerciseStepKg: { x: 2.5, z: 5 }, exerciseWeightsKg: { y: [1, 2] }, exerciseWeightRanges: { x: [{ startKg: 5, endKg: 50, stepKg: 5 }] },
      exerciseMachine: { press: [{ since: '2026-10-01', baseKg: 20 }, { since: '2026-11-01', baseKg: 25 }] }, exerciseStandsKg: { w: { kg: [5, 10, 15] } },
    });
    // Two halves of one description never meet.
    expect(after?.exerciseWeightsKg).not.toHaveProperty('x');
  });

  it('a fresh device takes the gym of the file: a value nobody changed never wins', async () => {
    const file = await fileWith({ profiles: [{ ...DEFAULT_PROFILE, name: 'Mine', barsKg: [10] }] });
    await deviceHas({ profiles: [DEFAULT_PROFILE] });
    await importFile(file);
    expect((await model())?.profiles).toEqual([{ ...DEFAULT_PROFILE, name: 'Mine', barsKg: [10] }]);

    const other = await fileWith({ profiles: [gym('a')] });
    await deviceHas({ profiles: [DEFAULT_PROFILE] });
    await importFile(other);
    expect((await model())?.profiles?.map((p) => p.id)).toEqual(['a']);
  });

  it('a file without a strength model leaves all of it alone', async () => {
    const file = await fileWith({});
    const mine = { exerciseNotes: { squat: 'mine' }, activeProfileId: 'a', profiles: [gym('a')] };
    await deviceHas(mine);
    await importFile(file);
    expect(await model()).toMatchObject(mine);
  });

  const machine = async (theirs: Partial<GymProfile>, mine: Partial<GymProfile>) => {
    const file = await fileWith({ profiles: [gym('a', theirs)] });
    await deviceHas({ profiles: [gym('a', mine)] });
    await importFile(file);
    const { exerciseWeightsKg, exerciseWeightRanges, exerciseStandsKg } = (await gymNow('a'))!;
    return { exerciseWeightsKg, exerciseWeightRanges, exerciseStandsKg };
  };
  const range = { exerciseWeightRanges: { x: [{ startKg: 5, endKg: 20, stepKg: 5 }] } };

  it('what you typed for a machine never meets the remembered weights of the other side', async () => {
    expect(await machine({ exerciseStandsKg: { x: { kg: [5, 10] } } }, range)).toEqual(range);
    expect(await machine(range, { exerciseStandsKg: { x: { kg: [10] } } })).toEqual(range);
    expect(await machine(range, { exerciseStandsKg: { x: { kg: [12] } } })).toEqual({ exerciseStandsKg: { x: { kg: [5, 10, 12, 15, 20], only: true } } });
    expect(await machine(range, { exerciseStandsKg: { x: { kg: [12], only: true } } })).toEqual({ exerciseStandsKg: { x: { kg: [12], only: true } } });
  });

  it('of too many remembered weights those of the device stay', async () => {
    const after = await machine({ exerciseStandsKg: { x: { kg: Array.from({ length: 40 }, (_, i) => i + 1) } } }, { exerciseStandsKg: { x: { kg: [100, 110] } } });
    expect(after.exerciseStandsKg?.x.kg).toHaveLength(40);
    expect(after.exerciseStandsKg?.x.kg.slice(-2)).toEqual([100, 110]);
  });

  it('damaged gyms on the device do not stop an import or its undo', async () => {
    const file = await fileWith({ exerciseNotes: { row: 'file' }, profiles: [gym('a')] });
    const broken = [null, { ...gym('b'), exerciseMachine: { p: [null] } }, { ...gym('c'), exerciseMachine: { p: { since: 'x' } } }, { ...gym('d'), exerciseStandsKg: { x: {}, y: null } }];
    await deviceHas({ exerciseNotes: { squat: 7, curl: 'mine' }, profiles: broken } as unknown as StrengthSettings);
    const id = await importFile(file);
    expect((await model())?.exerciseNotes).toEqual({ row: 'file', curl: 'mine' });
    expect((await model())?.profiles?.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
    await restoreSnapshot(id);
    expect((await model())?.exerciseNotes).toEqual({ curl: 'mine' });
    expect((await model())?.profiles?.map((p) => p.id)).toEqual(['b', 'c', 'd']);
  });

  it('more than five gyms survive a back-up', async () => {
    const seven = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => gym(id));
    const file = await fileWith({ profiles: seven });
    await wipeAllData();
    await importFile(file);
    expect((await model())?.profiles).toHaveLength(7);
  });
});

describe('undoing an import takes back what it brought and keeps what you typed since', () => {
  const FILE: StrengthSettings = { exerciseNotes: { row: 'file' }, restSeconds: { row: 90 }, activeProfileId: 'f', profiles: [
    gym('f'), gym('a', { exerciseStepKg: { row: 5 }, exerciseStandsKg: { x: { kg: [5, 10] } } }),
  ] };
  const OWN: StrengthSettings = { exerciseNotes: { squat: 'mine', old: 'to go' }, activeProfileId: 'a', profiles: [gym('a', { exerciseStandsKg: { x: { kg: [20] } } })] };

  it('without a change since: exactly the copy, also with nothing before the import', async () => {
    for (const before of [OWN, undefined]) {
      const file = await fileWith(FILE);
      await deviceHas(before);
      const was = await model();
      await restoreSnapshot(await importFile(file));
      expect(await model()).toEqual(was);
    }
  });

  it('with a note, a rest, a machine and a gym typed since, and a note removed', async () => {
    const file = await fileWith(FILE);
    await deviceHas(OWN);
    const id = await importFile(file);
    await change((now) => {
      delete now.exerciseNotes!.old;
      const a = now.profiles!.find((p) => p.id === 'a')!;
      a.exerciseStepKg = { ...a.exerciseStepKg, curl: 1 };
      a.exerciseStandsKg = { x: { kg: [...a.exerciseStandsKg!.x.kg, 25] } };
      return { ...now, exerciseNotes: { ...now.exerciseNotes, curl: 'since' }, restSeconds: { ...now.restSeconds, curl: 45 }, profiles: [...now.profiles!, gym('new')] };
    });
    await restoreSnapshot(id);
    const after = await model();
    expect(after?.exerciseNotes).toEqual({ squat: 'mine', curl: 'since' });
    expect(after?.restSeconds).toEqual({ curl: 45 });
    expect(after?.profiles?.map((p) => p.id)).toEqual(['a', 'new']);
    expect(after?.activeProfileId).toBe('a');
    expect(await gymNow('a')).toMatchObject({ exerciseStepKg: { curl: 1 }, exerciseStandsKg: { x: { kg: [20, 25] } } });
  });

  it('a range of the file goes again, also after a training turned it into remembered weights', async () => {
    const file = await fileWith({ profiles: [gym('a', { exerciseWeightRanges: { x: [{ startKg: 5, endKg: 20, stepKg: 5 }] } })] });
    for (const mine of [{ kg: [10] }, undefined]) {
      await deviceHas({ profiles: [gym('a', mine ? { exerciseStandsKg: { x: mine } } : {})] });
      const id = await importFile(file);
      await change((now) => ({ ...now, profiles: [gym('a', { exerciseStandsKg: { x: { kg: [5, 10, 15, 20, 60], only: true } } })] }));
      await restoreSnapshot(id);
      expect((await gymNow('a'))?.exerciseStandsKg).toEqual({ x: { kg: [...(mine?.kg ?? []), 60] } });
    }
  });

  it('a range of your own stays when a training turned it into remembered weights', async () => {
    const file = await fileWith({ profiles: [gym('a')] });
    await deviceHas({ profiles: [gym('a', { exerciseWeightRanges: { x: [{ startKg: 5, endKg: 20, stepKg: 5 }] } })] });
    const id = await importFile(file);
    await change((now) => ({ ...now, profiles: [gym('a', { exerciseStandsKg: { x: { kg: [5, 10, 20, 60], only: true } } })] }));
    await restoreSnapshot(id);
    expect(await gymNow('a')).toEqual(gym('a', { exerciseStandsKg: { x: { kg: [5, 10, 20, 60], only: true } } }));
  });

  it('a gym of the file that you changed since stays whole, and a gym you removed stays away', async () => {
    const file = await fileWith(FILE);
    await deviceHas({ ...OWN, profiles: [...OWN.profiles!, gym('b')] });
    const id = await importFile(file);
    await change((now) => ({ ...now, profiles: now.profiles!.filter((p) => p.id !== 'b').map((p) => (p.id === 'f' ? { ...p, addOnKg: [2.5] } : p)) }));
    await restoreSnapshot(id);
    expect((await model())?.profiles?.map((p) => p.id)).toEqual(['a', 'f']);
    expect(await gymNow('f')).toEqual(gym('f', { addOnKg: [2.5] }));
  });

  it('with an empty model before the import only what was typed since is left', async () => {
    const file = await fileWith(FILE);
    await deviceHas(undefined);
    const id = await importFile(file);
    await change((now) => ({ ...now, exerciseNotes: { ...now.exerciseNotes, curl: 'since' } }));
    await restoreSnapshot(id);
    expect(await model()).toEqual({ exerciseNotes: { curl: 'since' } });
  });

  it('two imports undone at once, and that undone again', async () => {
    const file = await fileWith(FILE);
    await deviceHas(OWN);
    const first = await importFile(file);
    await change((now) => ({ ...now, exerciseNotes: { ...now.exerciseNotes, one: '1' } }));
    await importFile(file);
    await change((now) => ({ ...now, exerciseNotes: { ...now.exerciseNotes, two: '2' } }));
    const all = await model();
    await restoreSnapshot(first);
    expect((await model())?.exerciseNotes).toEqual({ squat: 'mine', old: 'to go', one: '1', two: '2' });
    await new Promise((resolve) => setTimeout(resolve, 5));
    await change((now) => ({ ...now, exerciseNotes: { ...now.exerciseNotes, three: '3' } }));
    const newest = (await BackupSnapshotsRepo.getAll()).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    await restoreSnapshot(newest.id);
    expect((await model())?.exerciseNotes).toEqual({ ...all?.exerciseNotes, three: '3' });
    expect((await model())?.profiles?.map((p) => p.id).sort()).toEqual(all?.profiles?.map((p) => p.id).sort());
  });

  it('a copy of an older version gives back a gym that still had its first values', async () => {
    const file = await fileWith({ profiles: [{ ...DEFAULT_PROFILE, name: 'File', barsKg: [10], platesKg: [5], stackStepKg: 7 }] });
    await deviceHas({ profiles: [DEFAULT_PROFILE] });
    const id = await importFile(file);
    const { typedAfter: _typedAfter, ...older } = (await BackupSnapshotsRepo.getAll()).find((s) => s.id === id)!;
    await BackupSnapshotsRepo.put(older);
    await restoreSnapshot(id);
    expect((await model())?.profiles).toEqual([DEFAULT_PROFILE]);
  });

  it('a copy of an older version does not know what came with the import: nothing typed goes', async () => {
    const file = await fileWith(FILE);
    await deviceHas(OWN);
    const id = await importFile(file);
    const { typedAfter: _typedAfter, ...older } = (await BackupSnapshotsRepo.getAll()).find((s) => s.id === id)!;
    await BackupSnapshotsRepo.put(older);
    await change((now) => ({ ...now, exerciseNotes: { ...now.exerciseNotes, squat: 'changed', curl: 'since' } }));
    await restoreSnapshot(id);
    expect((await model())?.exerciseNotes).toEqual({ row: 'file', old: 'to go', squat: 'mine', curl: 'since' });
    expect((await model())?.profiles?.map((p) => p.id).sort()).toEqual(['a', 'f']);
    expect((await model())?.activeProfileId).toBe('a');
  });
});
