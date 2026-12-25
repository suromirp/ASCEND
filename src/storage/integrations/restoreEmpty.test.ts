import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData, seedIfEmpty, InjuryNotesRepo, SessionTemplatesRepo, ProgramsRepo, PlannedSessionsRepo, SettingsRepo, StrengthProgramStrategiesRepo } from '../core/database';
import { runBootMigrations } from '../core/bootMigrations';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { restoreSafetyLines } from '../../engine/planning/freshStart';

// Restoring on an empty app removes nothing. A backup of an older version lacks newer templates: those do not count as
// disappearing and stay. On a device with data of the user the count holds.

async function olderBackup() {
  await wipeAllData();
  await seedIfEmpty();
  // An older schema wrote every template whole.
  const envelope = { ...(await buildBackupEnvelope({ wholeState: true })), backupSchemaVersion: 7 };
  const missing = envelope.payload.templates!.find((t) => t.id === 'tpl_easy_run')!;
  envelope.payload.templates = envelope.payload.templates!.filter((t) => t.id !== missing.id);
  return { envelope, missingId: missing.id };
}

describe('restoring on an empty app', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('makes nothing disappear, also when the backup lacks a newer template', async () => {
    const { envelope, missingId } = await olderBackup();
    await wipeAllData();
    await runBootMigrations({ build: 'test-restore-empty' });
    expect((await ProgramsRepo.getAll())).toEqual([]);
    expect((await SessionTemplatesRepo.getAll()).some((t) => t.id === missingId)).toBe(true);

    const backup = normalizeBackupToCurrentModel(envelope);
    const selections = defaultActionsForMode('full_restore');
    const preview = await buildImportPreview(backup, selections, defaultPlanPolicyForMode('full_restore'));
    expect(preview.diffByCategory.every((d) => d.toRemove === 0)).toBe(true);

    // The sentences of the summary mention no disappearing and no deleting.
    const sentences = restoreSafetyLines(true).join(' ');
    expect(sentences).not.toMatch(/verdwijn|verwijder/i);

    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, defaultPlanPolicyForMode('full_restore'), [], snapshot.id));
    expect((await ProgramsRepo.getAll()).length).toBe(1);
    expect((await PlannedSessionsRepo.getAll()).length).toBeGreaterThan(0);
    // The template that the old backup does not know is still there.
    expect((await SessionTemplatesRepo.getAll()).some((t) => t.id === missingId)).toBe(true);
    await SettingsRepo.get();
  });

  it('a complaint of your own on an otherwise empty app does count as disappearing', async () => {
    const { envelope } = await olderBackup();
    await wipeAllData();
    await runBootMigrations({ build: 'test-restore-empty-injury' });
    await InjuryNotesRepo.put({ id: 'inj-nieuw', date: '2026-10-25', bodyPart: 'Knie', severity: 'licht' });
    const backup = normalizeBackupToCurrentModel(envelope);
    const preview = await buildImportPreview(backup, defaultActionsForMode('full_restore'), defaultPlanPolicyForMode('full_restore'));
    const injuries = preview.diffByCategory.find((d) => d.category === 'injuries');
    expect(injuries?.toRemove).toBe(1);
    expect(preview.diffByCategory.filter((d) => d.category !== 'injuries').every((d) => d.toRemove === 0)).toBe(true);
  });

  it('on a device with a programme the template the backup lacks still counts', async () => {
    const { envelope, missingId } = await olderBackup();
    const backup = normalizeBackupToCurrentModel(envelope);
    const preview = await buildImportPreview(backup, defaultActionsForMode('full_restore'), defaultPlanPolicyForMode('full_restore'));
    const entry = preview.diffByCategory.find((d) => d.category === 'program_and_templates')!;
    expect(entry.toRemove).toBe(1);
    expect(missingId).toBe('tpl_easy_run');
  });

  it('a restore on a new installation does not get the standard strength block unasked at the next version', async () => {
    const { envelope } = await olderBackup();
    delete (envelope.payload as unknown as Record<string, unknown>).strengthProgramStrategies;
    await wipeAllData();
    await runBootMigrations({ build: 'build-1' });
    const backup = normalizeBackupToCurrentModel(envelope);
    const selections = defaultActionsForMode('full_restore');
    const policy = defaultPlanPolicyForMode('full_restore');
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(backup, createImportPlan(backup, 'full_restore', selections, policy, [], snapshot.id));
    expect((await ProgramsRepo.getAll()).length).toBe(1);
    await runBootMigrations({ build: 'build-1' });
    await runBootMigrations({ build: 'build-2' });
    expect(await StrengthProgramStrategiesRepo.getAll()).toEqual([]);
  });
});
