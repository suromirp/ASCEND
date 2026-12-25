import { beforeEach, describe, expect, it } from 'vitest';
import { SessionLogsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot } from '../integrations/backupApply';
import { defaultActionsForMode } from '../integrations/backupMerge';
import { migrateLogSetSkill } from '../core/migrations';
import type { SessionLog } from '../../models/training';
import type { SetLog } from '../../models/sessionMeasures';

// The fields for calisthenics on a set: seconds, band and clean. The logs are made up.
const log = (id: string, sets: unknown[], kept?: unknown[]): SessionLog => ({
  id, templateId: 'tpl_upper_a', type: 'strength', completedDate: '2026-11-02', completedAt: '2026-11-02T18:00:00.000Z',
  variant: 'full', durationMinutes: 45, source: 'manual',
  strengthData: [{ exerciseId: 'dead-hang', exerciseName: 'Dead Hang', sets: sets as SetLog[] }],
  ...(kept ? { manualMeasured: { at: '2026-11-02T19:00:00.000Z', strength: { strengthData: [{ exerciseId: 'dead-hang', exerciseName: 'Dead Hang', sets: kept as SetLog[] }] } } } as Partial<SessionLog> : {}),
});

describe('migrateLogSetSkill', () => {
  it('leaves an old log without the fields and a good log exactly', () => {
    const old = log('a', [{ reps: 8, weightKg: 0 }, { reps: 6, rir: 2 }]);
    expect(migrateLogSetSkill(old)).toBe(old);
    const good = log('b', [{ reps: 1, seconds: 30, clean: true }, { reps: 8, band: 'middel', clean: false }]);
    expect(migrateLogSetSkill(good)).toBe(good);
  });

  it('drops a broken value and keeps the rest of the set', () => {
    const bad = migrateLogSetSkill(log('c', [
      { reps: 1, seconds: -5, clean: true },
      { reps: 1, seconds: Number.NaN },
      { reps: 1, seconds: '30' },
      { reps: 8, band: 'paars', clean: 'ja' },
      { reps: 8, band: 'zwaar', seconds: 0 },
      { reps: 1, seconds: Number.POSITIVE_INFINITY, band: null },
    ]));
    expect(bad.strengthData![0].sets).toEqual([
      { reps: 1, clean: true },
      { reps: 1 },
      { reps: 1 },
      { reps: 8 },
      { reps: 8, band: 'zwaar' },
      { reps: 1 },
    ]);
  });

  it('also cleans the saved sets (manualMeasured.strength)', () => {
    const next = migrateLogSetSkill(log('d', [{ reps: 1, seconds: 20 }], [{ reps: 1, seconds: -1 }]));
    expect(next.strengthData![0].sets).toEqual([{ reps: 1, seconds: 20 }]);
    expect(next.manualMeasured!.strength!.strengthData![0].sets).toEqual([{ reps: 1 }]);
  });
});

describe('export and import with the new fields', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  async function restore(payload: unknown) {
    const backup = normalizeBackupToCurrentModel(payload);
    const selections = defaultActionsForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, 'restore_backup_plan');
    const snapshot = await createPreImportSnapshot();
    const plan = createImportPlan(backup, 'full_restore', selections, 'restore_backup_plan', preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
    await applyImportPlan(backup, plan);
  }

  it('an old back-up without the fields reads the same', async () => {
    const sets = [{ reps: 8, weightKg: 10 }, { reps: 6, rir: 1, kind: 'work' as const }];
    await SessionLogsRepo.put(log('oud', sets));
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    await wipeAllData();
    await restore(envelope);
    expect((await SessionLogsRepo.getAll())[0].strengthData![0].sets).toEqual(sets);
  });

  it('seconds, band and clean go there and back; a broken value drops on reading', async () => {
    const sets = [{ reps: 1, seconds: 32, clean: true }, { reps: 6, band: 'licht' as const, clean: false }];
    await SessionLogsRepo.put(log('nieuw', sets));
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(envelope.payload.sessionLogs[0].strengthData[0].sets).toEqual(sets);
    envelope.payload.sessionLogs[0].strengthData[0].sets.push({ reps: 1, seconds: -3, band: 'roze' });
    await wipeAllData();
    await restore(envelope);
    expect((await SessionLogsRepo.getAll())[0].strengthData![0].sets).toEqual([...sets, { reps: 1 }]);
  });
});
