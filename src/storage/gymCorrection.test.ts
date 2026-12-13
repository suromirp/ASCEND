// "Sportschool wijzigen" wegschrijven en terugzetten (I-415): één transactie, alles of niets, en wat een import
// ermee doet. Alles nagemaakt, nooit een echte back-up.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionLogsRepo, wipeAllData } from './database';
import { correctGymNow, undoGymCorrectionNow } from './gymCorrection';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { buildBackupEnvelope } from './backupExport';
import { CURRENT_BACKUP_SCHEMA_VERSION } from './backupTypes';
import type { SessionLog } from '../models/training';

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

describe('correctGymNow en undoGymCorrectionNow', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('schrijft alleen het veld, en terugzetten laat het log achter zoals het was', async () => {
    await SessionLogsRepo.put(log());
    expect(await correctGymNow('k1', 'a', 'b', AT)).toBe(AT);
    expect((await SessionLogsRepo.getAll())[0]).toEqual({ ...log(), gymCorrection: { wasGymProfileId: 'a', nowGymProfileId: 'b', at: AT } });
    expect(await undoGymCorrectionNow('k1', AT)).toBe(true);
    const back = (await SessionLogsRepo.getAll())[0];
    expect(back).toEqual(log());
    expect('gymCorrection' in back).toBe(false);
    expect(await undoGymCorrectionNow('k1', AT)).toBe(false);
  });

  it('een log zonder sportschool kan er een krijgen', async () => {
    const { gymProfileId: _g, ...plain } = log();
    void _g;
    await SessionLogsRepo.put(plain as SessionLog);
    expect(await correctGymNow('k1', undefined, 'b', AT)).toBe(AT);
    expect((await SessionLogsRepo.getAll())[0].gymCorrection).toEqual({ nowGymProfileId: 'b', at: AT });
  });

  it('vingerafdruk: staat er intussen een andere sportschool, dan schrijft hij niets', async () => {
    await SessionLogsRepo.put(log());
    expect(await correctGymNow('k1', 'c', 'b', AT)).toBeUndefined();
    expect(await correctGymNow('weg', 'a', 'b', AT)).toBeUndefined();
    expect(await correctGymNow('k1', 'a', 'a', AT)).toBeUndefined();
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('een log zonder krachtdata krijgt geen sportschool', async () => {
    await SessionLogsRepo.put(log({ strengthData: undefined, type: 'cardio' }));
    expect(await correctGymNow('k1', 'a', 'b', AT)).toBeUndefined();
    expect('gymCorrection' in (await SessionLogsRepo.getAll())[0]).toBe(false);
  });

  it('opnieuw wijzigen vervangt de vorige in dezelfde schrijfactie', async () => {
    await SessionLogsRepo.put(log());
    await correctGymNow('k1', 'a', 'b', AT);
    await correctGymNow('k1', 'a', 'c', '2026-12-13T19:10:00.000Z');
    expect((await SessionLogsRepo.getAll())[0].gymCorrection).toEqual({ wasGymProfileId: 'a', nowGymProfileId: 'c', at: '2026-12-13T19:10:00.000Z' });
  });

  it('een fout halverwege laat het log staan; daarna lukt het gewoon', async () => {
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

describe('export en import', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  const fixed = log({ gymCorrection: { wasGymProfileId: 'a', nowGymProfileId: 'b', at: AT } });

  it('de export is leesbare JSON met schemaVersion en neemt de correctie mee', async () => {
    await SessionLogsRepo.put(fixed);
    const parsed = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(parsed.backupSchemaVersion).toBe(CURRENT_BACKUP_SCHEMA_VERSION);
    expect(parsed.payload.sessionLogs[0].gymCorrection).toEqual(fixed.gymCorrection);
    expect(parsed.payload.sessionLogs[0].gymProfileId).toBe('a');
  });

  it('een oude back-up zonder het veld importeert gelijk', async () => {
    await importAs(backupWith([log()]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('vervangen neemt de correctie mee', async () => {
    await importAs(backupWith([fixed]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(fixed);
  });

  it('een bewerkte back-up met rommel verliest alleen het veld', async () => {
    await importAs(backupWith([log({ gymCorrection: { nowGymProfileId: 7 } as never })]), 'full_restore');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });

  it('samenvoegen laat het bestaande log staan (onlyNew), zoals bij een oefeningcorrectie', async () => {
    await SessionLogsRepo.put(log());
    await importAs(backupWith([fixed]), 'merge');
    expect((await SessionLogsRepo.getAll())[0]).toEqual(log());
  });
});
