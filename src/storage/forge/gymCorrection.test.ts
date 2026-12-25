import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionLogsRepo, wipeAllData } from '../core/database';
import { correctGymNow, undoGymCorrectionNow } from './gymCorrection';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { CURRENT_BACKUP_SCHEMA_VERSION } from '../integrations/backupTypes';
import type { SessionLog } from '../../models/training';

const AT = '2026-12-13T19:00:00.000Z';
const log = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'k1', templateId: 'tpl_strength_a', type: 'strength', completedDate: '2026-12-12', completedAt: '2026-12-12T18:00:00.000Z',
  variant: 'full', durationMinutes: 55, source: 'manual', gymProfileId: 'a',
  strengthData: [{ exerciseId: 'seated-cable-row', exerciseName: 'Seated Cable Row', sets: [{ reps: 10, weightKg: 45, rir: 2 }] }],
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
    createdAt: '2026-12-13T00:00:00.000Z',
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

describe('correctGymNow and undoGymCorrectionNow', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes only the field, and restoring leaves the log as it was', async () => {
    await SessionLogsRepo.put(log());
    expect(await correctGymNow('k1', 'a', 'b', AT)).toBe(AT);
    expect((await SessionLogsRepo.getAll())[0]).toEqual({ ...log(), gymCorrection: { wasGymProfileId: 'a', nowGymProfileId: 'b', at: AT } });
    expect(await undoGymCorrectionNow('k1', AT)).toBe(true);
    const back = (await SessionLogsRepo.getAll())[0];
    expect(back).toEqual(log());
    expect('gymCorrection' in back).toBe(false);
    expect(await undoGymCorrectionNow('k1', AT)).toBe(false);
  });

  it('a log without a gym can get one', async () => {
    const { gymProfileId: _g, ...plain } = log();
    void _g;
    await SessionLogsRepo.put(plain as SessionLog);
    expect(await correctGymNow('k1', undefined, 'b', AT)).toBe(AT);
    expect((await SessionLogsRepo.getAll())[0].gymCorrection).toEqual({ nowGymProfileId: 'b', at: AT });
  });

  it('fingerprint: if another gym is there meanwhile, it writes nothing', async () => {
    await SessionLogsRepo.put(log());
    expect(await correctGymNow('k1', 'c', 'b', AT)).toBeUndefined();
    expect(await correctGymNow('weg', 'a', 'b', AT)).toBeUndefined();
    expect(await correctGymNow('k1', 'a', 'a', AT)).toBeUndefined();
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('a log without strength data gets no gym', async () => {
    await SessionLogsRepo.put(log({ strengthData: undefined, type: 'cardio' }));
    expect(await correctGymNow('k1', 'a', 'b', AT)).toBeUndefined();
    expect('gymCorrection' in (await SessionLogsRepo.getAll())[0]).toBe(false);
  });

  it('changing again replaces the previous one in the same write', async () => {
    await SessionLogsRepo.put(log());
    await correctGymNow('k1', 'a', 'b', AT);
    await correctGymNow('k1', 'a', 'c', '2026-12-13T19:10:00.000Z');
    expect((await SessionLogsRepo.getAll())[0].gymCorrection).toEqual({ wasGymProfileId: 'a', nowGymProfileId: 'c', at: '2026-12-13T19:10:00.000Z' });
  });

  it('an error halfway leaves the log; after that it just succeeds', async () => {
    await SessionLogsRepo.put(log());
    const spy = failPutNumber(1);
    await expect(correctGymNow('k1', 'a', 'b', AT)).rejects.toThrow();
    spy.mockRestore();
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
    expect(await correctGymNow('k1', 'a', 'b', AT)).toBe(AT);
    const spy2 = failPutNumber(1);
    await expect(undoGymCorrectionNow('k1', AT)).rejects.toThrow();
    spy2.mockRestore();
    expect((await SessionLogsRepo.getAll())[0].gymCorrection).toBeDefined();
    expect(await undoGymCorrectionNow('k1', AT)).toBe(true);
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });
});

describe('export and import', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  const fixed = log({ gymCorrection: { wasGymProfileId: 'a', nowGymProfileId: 'b', at: AT } });

  it('the export is readable JSON with schemaVersion and takes the correction along', async () => {
    await SessionLogsRepo.put(fixed);
    const parsed = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(parsed.backupSchemaVersion).toBe(CURRENT_BACKUP_SCHEMA_VERSION);
    expect(parsed.payload.sessionLogs[0].gymCorrection).toEqual(fixed.gymCorrection);
    expect(parsed.payload.sessionLogs[0].gymProfileId).toBe('a');
  });

  it('an old back-up without the field imports the same', async () => {
    await importAs(backupWith([log()]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('replacing takes the correction along', async () => {
    await importAs(backupWith([fixed]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(fixed);
  });

  it('an edited back-up with junk loses only the field', async () => {
    await importAs(backupWith([log({ gymCorrection: { nowGymProfileId: 7 } as never })]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('merging leaves the existing log (onlyNew), as with an exercise correction', async () => {
    await SessionLogsRepo.put(log());
    await importAs(backupWith([fixed]), 'merge');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });
});
