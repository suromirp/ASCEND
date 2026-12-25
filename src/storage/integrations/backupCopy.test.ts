// Made-up data. A pre-import copy never puts "Laatste back-up" back in time, and one in the future becomes now.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BackupSnapshotsRepo, InjuryNotesRepo, MetaRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, listSnapshots, restoreSnapshot } from './backupApply';
import { settingsUndo } from './backupUndo';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { straightenBackupTime } from './backupTime';
import { runBootMigrations } from '../core/bootMigrations';
import { backupMadeSettings, logsNotInLastBackup } from '../../engine/integrations/backupSince';
import { isAutoBackupDue } from '../../engine/integrations/autoBackup';
import { backupAge } from '../../engine/settings/settingsAttention';
import { addDays, localDateOf } from '../../utils/dates';
import type { SessionLog } from '../../models/training';
import type { AscendBackupEnvelope } from './backupTypes';

const NOV8 = '2026-11-08T19:00:00.000Z';
const NOV15 = '2026-11-15T19:00:00.000Z';
const FUTURE = '2099-11-20T12:00:00.000Z';

const log = (id: string, completedAt: string): SessionLog => ({
  id, templateId: 'tpl', type: 'cardio', completedDate: completedAt.slice(0, 10), completedAt, variant: 'full', durationMinutes: 40, source: 'manual',
});
const pair = async () => {
  const s = await SettingsRepo.get();
  return { lastExportedAt: s.lastExportedAt, lastBackupLogs: s.lastBackupLogs };
};
const logIds = async () => (await SessionLogsRepo.getAll()).map((l) => l.id).sort();
const unsaved = async () => {
  const [logs, settings] = [await SessionLogsRepo.getAll(), await SettingsRepo.get()];
  return logs.filter((l) => logsNotInLastBackup([l], settings) === 1).map((l) => l.id).sort();
};
// "Laatste back-up" is not later than now and not earlier than `start`.
const expectNow = (at: string | undefined, start: number) => {
  const ms = Date.parse(at ?? '');
  expect(ms).toBeGreaterThanOrEqual(start);
  expect(ms).toBeLessThanOrEqual(Date.now());
};

async function plan(file: unknown) {
  const backup = normalizeBackupToCurrentModel(structuredClone(file));
  const categorySelections = defaultActionsForMode('full_restore');
  const planPolicy = defaultPlanPolicyForMode('full_restore');
  const preview = await buildImportPreview(backup, categorySelections, planPolicy);
  const snapshot = await createPreImportSnapshot();
  return { backup, snapshot, plan: createImportPlan(backup, 'full_restore', categorySelections, planPolicy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id) };
}

// A backup as an older app wrote it (schema 5), with only "Laatste back-up" in the settings.
const oldBackup = (createdAt: string, logs: SessionLog[], settings: Record<string, unknown> = {}) => ({
  backupSchemaVersion: 5,
  createdAt,
  payload: { version: 5, program: null, templates: [], plannedSessions: [], sessionLogs: logs, trainingGoals: [], goalMilestones: [], goalMilestoneProgress: [], capabilityEvidence: [], injuryNotes: [], settings },
});

beforeEach(async () => {
  await wipeAllData();
});

describe('restoring a copy from before an import: the newest pair stays', () => {
  it('a copy of 8 November after a backup of 15 November: Laatste back-up stays 15 November, no log changes', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await SettingsRepo.set(backupMadeSettings(NOV8, ['a']));
    const copy = await createPreImportSnapshot();
    await SessionLogsRepo.put(log('b', '2026-11-10T10:00:00.000Z'));
    await SettingsRepo.set(backupMadeSettings(NOV15, ['a', 'b']));
    // A Forge session of an earlier day, finished only after the backup: it must keep counting.
    await SessionLogsRepo.put(log('forge', '2026-11-07T18:00:00.000Z'));
    const before = await SessionLogsRepo.getAll();

    await restoreSnapshot(copy.id);

    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });
    expect(await unsaved()).toEqual(['forge']);
    expect(await SessionLogsRepo.getAll()).toEqual(before);
  });

  it('a copy that is newer than the device: timestamp and list of the copy come back together', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await SessionLogsRepo.put(log('b', '2026-11-10T10:00:00.000Z'));
    await SettingsRepo.set(backupMadeSettings(NOV15, ['a', 'b']));
    const copy = await createPreImportSnapshot();
    // After that the device lags behind, as when an older file went over the settings.
    await SettingsRepo.set(backupMadeSettings(NOV8, ['a']));

    await restoreSnapshot(copy.id);

    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });
    expect(await unsaved()).toEqual([]);
  });

  it('equally old: the list of the device stays', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await SettingsRepo.set(backupMadeSettings(NOV15, ['a']));
    const copy = await createPreImportSnapshot();
    await SettingsRepo.set(backupMadeSettings(NOV15, ['a', 'x']));

    await restoreSnapshot(copy.id);

    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'x'] } });
  });

  it('another setting from the copy does come back: only the pair follows the rule', async () => {
    await SettingsRepo.set({ ...backupMadeSettings(NOV8, []), restDayMode: 'active' });
    const copy = await createPreImportSnapshot();
    await SettingsRepo.set({ ...backupMadeSettings(NOV15, []), restDayMode: 'rest' });

    await restoreSnapshot(copy.id);

    const settings = await SettingsRepo.get();
    expect(settings.restDayMode).toBe('active');
    expect(settings.lastExportedAt).toBe(NOV15);
  });

  it('a copy with a Laatste back-up in the future: it becomes now, with its list', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await SettingsRepo.set(backupMadeSettings(FUTURE, ['a']));
    const copy = await createPreImportSnapshot();
    await SettingsRepo.set(backupMadeSettings(NOV8, []));
    const start = Date.now();

    await restoreSnapshot(copy.id);

    const p = await pair();
    expectNow(p.lastExportedAt, start);
    expect(p.lastBackupLogs).toEqual({ at: p.lastExportedAt, ids: ['a'] });
    expect(await unsaved()).toEqual([]);
  });

  it('an error halfway through restoring a copy: all or nothing, and Ongedaan maken stays', async () => {
    await InjuryNotesRepo.put({ id: 'n1', date: '2026-11-01', bodyPart: 'Knie', severity: 'licht', note: 'nagemaakt' });
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await SettingsRepo.set(backupMadeSettings(NOV15, ['a']));
    const copy = await createPreImportSnapshot();
    // The device lags behind the copy, so that an attempt that succeeded would change the pair.
    await SettingsRepo.set({ ...backupMadeSettings(NOV8, []), restDayMode: 'active' });
    await SessionLogsRepo.put(log('b', '2026-11-10T10:00:00.000Z'));
    const before = { settings: await SettingsRepo.get(), logs: await SessionLogsRepo.getAll(), notes: await InjuryNotesRepo.getAll() };

    // The same way as restoreSnapshot, with a row that storage cannot write.
    const backup = normalizeBackupToCurrentModel(copy.envelope);
    const own = await createPreImportSnapshot();
    (backup.injuryNotes[0] as unknown as Record<string, unknown>).note = () => 'geen kloon';
    const p = createImportPlan(backup, 'full_restore', defaultActionsForMode('full_restore'), 'restore_backup_plan', [], own.id);
    await expect(applyImportPlan(backup, p, { undo: [settingsUndo(copy)] })).rejects.toThrow('Er is niets gewijzigd');

    expect(await SettingsRepo.get()).toEqual(before.settings);
    expect(await SessionLogsRepo.getAll()).toEqual(before.logs);
    expect(await InjuryNotesRepo.getAll()).toEqual(before.notes);
    // Both copies are still there, and restoring works after this.
    expect((await listSnapshots()).map((s) => s.id).sort()).toEqual([copy.id, own.id].sort());
    await restoreSnapshot(own.id);
    expect(await SettingsRepo.get()).toEqual(before.settings);
    expect(await SessionLogsRepo.getAll()).toEqual(before.logs);
    await restoreSnapshot(copy.id);
    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a'] } });
    expect(await logIds()).toEqual(['a', 'b']);
  });

  it('a copy that an older app kept (schema 5, without a list): restoring succeeds and the newest pair stays', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await SessionLogsRepo.put(log('b', '2026-11-10T10:00:00.000Z'));
    await SettingsRepo.set(backupMadeSettings(NOV15, ['a', 'b']));
    const envelope = oldBackup('2026-11-08T18:00:00.000Z', [log('a', '2026-11-01T10:00:00.000Z')], { lastExportedAt: NOV8, restDayMode: 'active' }) as unknown as AscendBackupEnvelope;
    await BackupSnapshotsRepo.put({ id: 'snapshot_oud', createdAt: '2026-11-08T18:00:00.000Z', envelope, reason: 'pre_import' });

    await restoreSnapshot('snapshot_oud');

    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });
    expect((await SettingsRepo.get()).restDayMode).toBe('active');
    expect(await logIds()).toEqual(['a', 'b']);

    // When the device lags behind, the time of that old copy comes back; without a list the app counts by time.
    await SettingsRepo.set(backupMadeSettings('2026-11-05T19:00:00.000Z', []));
    await restoreSnapshot('snapshot_oud');
    expect((await pair()).lastExportedAt).toBe(NOV8);
    expect(await unsaved()).toEqual(['b']);
  });
});

describe('Laatste back-up in the future on the device becomes now', () => {
  it('a future date: corrected with the list, and the automatic backup and the reminder run again', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await SessionLogsRepo.put(log('nieuw', '2026-11-18T10:00:00.000Z'));
    await SettingsRepo.set({ ...backupMadeSettings(FUTURE, ['a']), restDayMode: 'active' });
    const logs = await SessionLogsRepo.getAll();
    const start = Date.now();

    expect(await straightenBackupTime()).toBe('straightened');

    const settings = await SettingsRepo.get();
    expectNow(settings.lastExportedAt, start);
    expect(settings.lastBackupLogs).toEqual({ at: settings.lastExportedAt, ids: ['a'] });
    expect(settings.restDayMode).toBe('active');
    // Counts by id, so nothing is counted too few; no log is touched.
    expect(await unsaved()).toEqual(['nieuw']);
    expect(await SessionLogsRepo.getAll()).toEqual(logs);
    const day = new Date(Date.parse(settings.lastExportedAt!));
    const tomorrow = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 23, 59);
    expect(isAutoBackupDue({ frequency: 'daily', now: tomorrow, lastBackupAt: FUTURE, hasData: true })).toBe(false);
    expect(isAutoBackupDue({ frequency: 'daily', now: tomorrow, lastBackupAt: settings.lastExportedAt, hasData: true })).toBe(true);
    expect(backupAge(settings.lastExportedAt, addDays(localDateOf(settings.lastExportedAt!), 35)).level).toBe('old');
    // A second time does nothing.
    expect(await straightenBackupTime()).toBe('ok');
    expect((await SettingsRepo.get()).lastExportedAt).toBe(settings.lastExportedAt);
  });

  it('the day itself: a backup from earlier today or from exactly now stays, without writing', async () => {
    const now = Date.parse('2026-11-20T12:00:00.000Z');
    const write = vi.spyOn(MetaRepo, 'update');
    try {
      for (const at of ['2026-11-20T00:00:01.000Z', '2026-11-20T11:59:59.000Z', '2026-11-20T12:00:00.000Z']) {
        await SettingsRepo.set(backupMadeSettings(at, ['a']));
        write.mockClear();
        expect(await straightenBackupTime(now)).toBe('ok');
        expect(write).not.toHaveBeenCalled();
        expect(await pair()).toEqual({ lastExportedAt: at, lastBackupLogs: { at, ids: ['a'] } });
      }
    } finally {
      write.mockRestore();
    }
  });

  it('the day itself: later today is also the future and becomes now', async () => {
    const nowAt = '2026-11-20T12:00:00.000Z';
    await SettingsRepo.set(backupMadeSettings('2026-11-20T21:00:00.000Z', ['a']));
    expect(await straightenBackupTime(Date.parse(nowAt))).toBe('straightened');
    expect(await pair()).toEqual({ lastExportedAt: nowAt, lastBackupLogs: { at: nowAt, ids: ['a'] } });
  });

  it('never a backup yet, or an unreadable timestamp: nothing changes', async () => {
    expect(await straightenBackupTime()).toBe('ok');
    expect(await MetaRepo.get('settings')).toBeUndefined();
    await SettingsRepo.set({ lastExportedAt: 'geen datum' });
    expect(await straightenBackupTime()).toBe('ok');
    expect((await SettingsRepo.get()).lastExportedAt).toBe('geen datum');
  });

  it('a storage that does not answer: the step does not throw', async () => {
    const read = vi.spyOn(MetaRepo, 'get').mockRejectedValue(new Error('opslag dicht'));
    try {
      expect(await straightenBackupTime()).toBe('failed');
    } finally {
      read.mockRestore();
    }
  });

  it('at app start, also when all steps for this version have already run', async () => {
    await runBootMigrations({ build: 'test' });
    await SettingsRepo.set(backupMadeSettings(FUTURE, []));
    const start = Date.now();
    await runBootMigrations({ build: 'test' });
    expectNow((await pair()).lastExportedAt, start);
  });

  it('a device in the future and a file of an older schemaVersion: importing succeeds, the pair is at most now', async () => {
    await SessionLogsRepo.put(log('eigen', '2026-11-18T10:00:00.000Z'));
    await SettingsRepo.set(backupMadeSettings(FUTURE, ['eigen']));
    const start = Date.now();
    const p = await plan(oldBackup('2026-11-10T19:00:00.000Z', [log('a', '2026-11-09T10:00:00.000Z')], { lastExportedAt: '2026-11-09T19:00:00.000Z' }));

    await applyImportPlan(p.backup, p.plan);

    // The device was corrected to now and is newer than the file, so its pair stays.
    const after = await pair();
    expectNow(after.lastExportedAt, start);
    expect(after.lastBackupLogs).toEqual({ at: after.lastExportedAt, ids: ['eigen'] });
    expect(await logIds()).toEqual(['a', 'eigen']);
    // The log `a` is in the file but not in the list, so it counts: too many, never too few.
    expect(await unsaved()).toEqual(['a']);
  });

  it('an error halfway through an import on a device in the future: nothing changes, not the timestamp either', async () => {
    await InjuryNotesRepo.put({ id: 'n1', date: '2026-11-01', bodyPart: 'Knie', severity: 'licht', note: 'nagemaakt' });
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    const file = JSON.parse(JSON.stringify(await buildBackupEnvelope())) as { createdAt: string };
    file.createdAt = NOV15;
    await SettingsRepo.set(backupMadeSettings(FUTURE, ['a']));
    const before = await SettingsRepo.get();

    const p = await plan(file);
    (p.backup.injuryNotes[0] as unknown as Record<string, unknown>).note = () => 'geen kloon';
    await expect(applyImportPlan(p.backup, p.plan)).rejects.toThrow('Er is niets gewijzigd');

    expect(await SettingsRepo.get()).toEqual(before);
    // Undoing stays possible: the copy from before the import is there and can be restored.
    expect((await listSnapshots()).some((s) => s.id === p.snapshot.id)).toBe(true);
    const start = Date.now();
    await restoreSnapshot(p.snapshot.id);
    expectNow((await pair()).lastExportedAt, start);
    expect(await logIds()).toEqual(['a']);
  });
});
