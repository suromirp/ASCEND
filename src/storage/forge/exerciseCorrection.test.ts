import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionLogsRepo, wipeAllData } from '../core/database';
import { correctExerciseNow, undoExerciseCorrectionNow } from './exerciseCorrection';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import type { SessionLog } from '../../models/training';

const AT = '2026-11-30T19:00:00.000Z';
const log = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'k1', templateId: 'tpl_strength_a', type: 'strength', completedDate: '2026-11-28', completedAt: '2026-11-28T18:00:00.000Z',
  variant: 'full', durationMinutes: 55, source: 'manual',
  strengthData: [
    { exerciseId: 'machine-chest-press', exerciseName: 'Machine Chest Press', sets: [{ reps: 8, weightKg: 40, rir: 2 }] },
    { exerciseId: 'lat-pulldown', exerciseName: 'Lat Pulldown', sets: [{ reps: 10, weightKg: 50, rir: 2 }] },
  ],
  ...over,
});

function failPutNumber(n: number) {
  const proto = (globalThis as unknown as { IDBObjectStore: { prototype: { put: (...a: unknown[]) => unknown } } }).IDBObjectStore.prototype;
  const original = proto.put;
  let calls = 0;
  return vi.spyOn(proto, 'put').mockImplementation(function (this: unknown, ...args: unknown[]) {
    calls++;
    if (calls === n) throw new Error('nagemaakte schrijffout');
    return original.apply(this, args);
  });
}

function backupWith(sessionLogs: SessionLog[]) {
  return normalizeBackupToCurrentModel({
    backupSchemaVersion: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    payload: { version: 1, program: null, templates: [], plannedSessions: [], sessionLogs, objectives: [], milestoneProgress: [], injuryNotes: [], settings: {} },
  });
}

async function importAs(backup: ReturnType<typeof backupWith>, mode: 'full_restore' | 'merge') {
  const selections = mode === 'merge' ? { training_history: 'merge' as const } : defaultActionsForMode('full_restore');
  const policy = mode === 'merge' ? 'keep_current_plan' as const : defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, selections, policy);
  const snapshot = await createPreImportSnapshot();
  const plan = createImportPlan(backup, mode === 'merge' ? 'custom' : 'full_restore', selections, policy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
  await applyImportPlan(backup, plan);
}

describe('correctExerciseNow and undoExerciseCorrectionNow', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes only the field, and restoring leaves the log as it was', async () => {
    await SessionLogsRepo.put(log());
    expect(await correctExerciseNow('k1', 0, 'machine-chest-press', 'bench-press', AT)).toBe(AT);
    const stored = (await SessionLogsRepo.getAll())[0];
    expect(stored).toEqual({ ...log(), exerciseCorrections: [{ entryIndex: 0, wasExerciseId: 'machine-chest-press', nowExerciseId: 'bench-press', at: AT }] });
    expect(await undoExerciseCorrectionNow('k1', 0, AT)).toBe(true);
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
    expect(await undoExerciseCorrectionNow('k1', 0, AT)).toBe(false);
  });

  it('fingerprint: if something else is in the place meanwhile, it writes nothing', async () => {
    await SessionLogsRepo.put(log());
    expect(await correctExerciseNow('k1', 0, 'dumbbell-bench-press', 'bench-press', AT)).toBeUndefined();
    expect(await correctExerciseNow('weg', 0, 'machine-chest-press', 'bench-press', AT)).toBeUndefined();
    expect(await correctExerciseNow('k1', 0, 'machine-chest-press', 'bestaat-niet', AT)).toBeUndefined();
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('correcting again replaces the previous one in the same write', async () => {
    await SessionLogsRepo.put(log());
    await correctExerciseNow('k1', 0, 'machine-chest-press', 'bench-press', AT);
    await correctExerciseNow('k1', 0, 'machine-chest-press', 'dumbbell-bench-press', '2026-11-30T19:10:00.000Z');
    expect((await SessionLogsRepo.getAll())[0].exerciseCorrections).toEqual([{ entryIndex: 0, wasExerciseId: 'machine-chest-press', nowExerciseId: 'dumbbell-bench-press', at: '2026-11-30T19:10:00.000Z' }]);
  });

  it('an error halfway leaves the log; after that it just succeeds', async () => {
    await SessionLogsRepo.put(log());
    const spy = failPutNumber(1);
    await expect(correctExerciseNow('k1', 0, 'machine-chest-press', 'bench-press', AT)).rejects.toThrow();
    spy.mockRestore();
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
    expect(await correctExerciseNow('k1', 0, 'machine-chest-press', 'bench-press', AT)).toBe(AT);
    const spy2 = failPutNumber(1);
    await expect(undoExerciseCorrectionNow('k1', 0, AT)).rejects.toThrow();
    spy2.mockRestore();
    expect((await SessionLogsRepo.getAll())[0].exerciseCorrections).toHaveLength(1);
    expect(await undoExerciseCorrectionNow('k1', 0, AT)).toBe(true);
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });
});

describe('import', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  const fixed = log({ exerciseCorrections: [{ entryIndex: 0, wasExerciseId: 'machine-chest-press', nowExerciseId: 'bench-press', at: AT }] });

  it('an old back-up without the field imports the same', async () => {
    await importAs(backupWith([log()]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('replacing takes the correction along', async () => {
    await importAs(backupWith([fixed]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(fixed);
  });

  it('an edited back-up with junk loses only the field', async () => {
    await importAs(backupWith([log({ exerciseCorrections: [{ entryIndex: 'nul' }] as never })]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('merging leaves the log on the device (onlyNew), as with trimming', async () => {
    await SessionLogsRepo.put(log());
    await importAs(backupWith([fixed]), 'merge');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });
});
