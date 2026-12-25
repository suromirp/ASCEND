// Made-up data. After a full restore "Laatste back-up" and its list belong to the device and go as a pair.
import { beforeEach, describe, expect, it } from 'vitest';
import { InjuryNotesRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { applyImportPlan, createImportPlan, createPreImportSnapshot, restoreSnapshot } from './backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from './backupMerge';
import { backupMadeSettings, logsNotInLastBackup } from '../../engine/integrations/backupSince';
import { isAutoBackupDue } from '../../engine/integrations/autoBackup';
import { backupAge } from '../../engine/settings/settingsAttention';
import { addDays, localDateOf } from '../../utils/dates';
import type { SessionLog } from '../../models/training';

interface BackupFile { createdAt?: unknown; payload: { settings: { lastExportedAt?: string; lastBackupLogs?: unknown }; sessionLogs: { id: string }[]; injuryNotes: unknown[] } }

const NOV8 = '2026-11-08T19:00:00.000Z';
const NOV15 = '2026-11-15T19:00:00.000Z';

const log = (id: string, completedAt: string): SessionLog => ({
  id, templateId: 'tpl', type: 'cardio', completedDate: completedAt.slice(0, 10), completedAt, variant: 'full', durationMinutes: 40, source: 'manual',
});
const pair = async () => {
  const s = await SettingsRepo.get();
  return { lastExportedAt: s.lastExportedAt, lastBackupLogs: s.lastBackupLogs };
};
const logIds = async () => (await SessionLogsRepo.getAll()).map((l) => l.id).sort();
// Which logs the app counts as missing from the last backup, by name.
const unsaved = async () => {
  const [logs, settings] = [await SessionLogsRepo.getAll(), await SettingsRepo.get()];
  return logs.filter((l) => logsNotInLastBackup([l], settings) === 1).map((l) => l.id).sort();
};

// An ordinary backup at a chosen time. The file still carries "Laatste back-up" of the time before; only after it does
// the app update the pair. `markedAt` is the time the device writes down, which for the automatic backup lies just
// before that of the file.
async function makeBackup(at: string, markedAt = at): Promise<BackupFile> {
  const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope())) as BackupFile;
  envelope.createdAt = at;
  await SettingsRepo.set(backupMadeSettings(markedAt, envelope.payload.sessionLogs.map((l) => l.id)));
  return envelope;
}

async function plan(file: unknown, mode: 'full_restore' | 'merge') {
  const backup = normalizeBackupToCurrentModel(structuredClone(file));
  const categorySelections = defaultActionsForMode(mode);
  const planPolicy = defaultPlanPolicyForMode(mode);
  const preview = await buildImportPreview(backup, categorySelections, planPolicy);
  const snapshot = await createPreImportSnapshot();
  return { backup, snapshot, plan: createImportPlan(backup, mode, categorySelections, planPolicy, preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id) };
}
async function restore(file: unknown, mode: 'full_restore' | 'merge' = 'full_restore') {
  const p = await plan(file, mode);
  await applyImportPlan(p.backup, p.plan);
  return p.snapshot;
}

// The log `a`, a backup, the log `b` and a second backup a week later.
async function twoBackups() {
  await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
  const first = await makeBackup(NOV8);
  await SessionLogsRepo.put(log('b', '2026-11-10T10:00:00.000Z'));
  const second = await makeBackup(NOV15);
  return { first, second };
}

describe('full restore: Laatste back-up and the list go as a pair', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('your own backup on the same device: what is in the backup counts as saved, a log from after it counts', async () => {
    const { second } = await twoBackups();
    // The file holds the time of the backup before it.
    expect(second.payload.settings.lastExportedAt).toBe(NOV8);
    // A Forge session with an earlier last set, finished only after the second backup.
    await SessionLogsRepo.put(log('forge', '2026-11-07T18:00:00.000Z'));
    expect(await unsaved()).toEqual(['forge']);
    const before = await SessionLogsRepo.getAll();

    await restore(second);

    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });
    expect(await unsaved()).toEqual(['forge']);
    // No log is touched.
    expect(await SessionLogsRepo.getAll()).toEqual(before);
  });

  it('your own automatic backup, where the device noted a moment earlier than the file: the file becomes the pair, the count stays the same', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    const file = await makeBackup('2026-11-15T19:00:02.000Z', NOV15);
    await SessionLogsRepo.put(log('forge', '2026-11-07T18:00:00.000Z'));

    await restore(file);

    expect(await pair()).toEqual({ lastExportedAt: '2026-11-15T19:00:02.000Z', lastBackupLogs: { at: '2026-11-15T19:00:02.000Z', ids: ['a'] } });
    expect(await unsaved()).toEqual(['forge']);
  });

  it('an empty device: the file is the last backup and everything in it counts as saved', async () => {
    const { second } = await twoBackups();
    await wipeAllData();
    expect((await pair()).lastExportedAt).toBeUndefined();

    await restore(second);

    expect(await logIds()).toEqual(['a', 'b']);
    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });
    expect(await unsaved()).toEqual([]);
    // A training with a time from before the backup counts after this too.
    await SessionLogsRepo.put(log('forge', '2026-11-07T18:00:00.000Z'));
    expect(await unsaved()).toEqual(['forge']);
  });

  it('a file older than the last backup of the device: the pair of the device stays', async () => {
    const { first } = await twoBackups();
    const before = await pair();
    expect(before).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });

    await restore(first);

    expect(await pair()).toEqual(before);
    expect(await unsaved()).toEqual([]);
  });

  it('a file with exactly the timestamp of the device: the pair of the device stays', async () => {
    const { second } = await twoBackups();
    // The list of the device differs from the file, so that it shows which of the two stays.
    await SettingsRepo.set(backupMadeSettings(NOV15, ['a', 'b', 'x']));

    await restore(second);

    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b', 'x'] } });
  });

  it('a file without a timestamp: the pair of the device stays', async () => {
    const { second } = await twoBackups();
    await SettingsRepo.set(backupMadeSettings(NOV8, ['a']));
    delete second.createdAt;

    await restore(second);

    expect(await pair()).toEqual({ lastExportedAt: NOV8, lastBackupLogs: { at: NOV8, ids: ['a'] } });
    expect(await unsaved()).toEqual(['b']);
  });

  it('a file with a broken timestamp: the pair of the device stays, also when that is empty', async () => {
    const { second } = await twoBackups();
    for (const broken of ['geen datum', '', 20261115, null]) {
      await SettingsRepo.set(backupMadeSettings(NOV8, ['a']));
      await restore({ ...second, createdAt: broken });
      expect(await pair()).toEqual({ lastExportedAt: NOV8, lastBackupLogs: { at: NOV8, ids: ['a'] } });
    }
    // An empty device: no backup was ever made, and the file does not say when it is from.
    await wipeAllData();
    await restore({ ...second, createdAt: 'geen datum' });
    expect(await pair()).toEqual({ lastExportedAt: undefined, lastBackupLogs: undefined });
    expect(await unsaved()).toEqual(['a', 'b']);
  });

  it('an error halfway: nothing changes, the pair stays as it was and Ongedaan maken still works', async () => {
    await InjuryNotesRepo.put({ id: 'n1', date: '2026-11-01', bodyPart: 'Knie', severity: 'licht', note: 'nagemaakt' });
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await SessionLogsRepo.put(log('b', '2026-11-10T10:00:00.000Z'));
    const file = await makeBackup(NOV15);
    // The device lags behind the file, so that an import that succeeded would change the pair.
    await SettingsRepo.set(backupMadeSettings(NOV8, ['a']));
    const before = { pair: await pair(), logs: await SessionLogsRepo.getAll(), settings: await SettingsRepo.get() };

    const p = await plan(file, 'full_restore');
    // Broken in the last store that is written: everything before it is in the queue already.
    (p.backup.injuryNotes[0] as unknown as Record<string, unknown>).note = () => 'geen kloon';
    await expect(applyImportPlan(p.backup, p.plan)).rejects.toThrow('Er is niets gewijzigd');

    expect(await pair()).toEqual(before.pair);
    expect(await SettingsRepo.get()).toEqual(before.settings);
    expect(await SessionLogsRepo.getAll()).toEqual(before.logs);
    // Undoing restores the pre-import copy: the same pair.
    await restoreSnapshot(p.snapshot.id);
    expect(await pair()).toEqual(before.pair);
    expect(await SessionLogsRepo.getAll()).toEqual(before.logs);
  });

  it('merging: the settings of the device stay, the pair too', async () => {
    const { second } = await twoBackups();
    await SettingsRepo.set(backupMadeSettings(NOV8, ['a']));
    await SessionLogsRepo.put(log('forge', '2026-11-07T18:00:00.000Z'));

    await restore(second, 'merge');

    expect(await pair()).toEqual({ lastExportedAt: NOV8, lastBackupLogs: { at: NOV8, ids: ['a'] } });
    expect(await unsaved()).toEqual(['b', 'forge']);
  });

  it('merging on a device without a backup: no Laatste back-up is added', async () => {
    const { second } = await twoBackups();
    await wipeAllData();

    await restore(second, 'merge');

    expect(await pair()).toEqual({ lastExportedAt: undefined, lastBackupLogs: undefined });
  });

  it('Ongedaan maken after a successful import: the newest pair stays, Laatste back-up does not jump back, logs stay', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    const first = await makeBackup(NOV8);
    // A newer file from another device, with two more trainings.
    const newer: BackupFile = { ...structuredClone(first), createdAt: NOV15 };
    newer.payload.sessionLogs = [log('a', '2026-11-01T10:00:00.000Z'), log('b', '2026-11-10T10:00:00.000Z'), log('c', '2026-11-12T10:00:00.000Z')];

    const copy = await restore(newer);
    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b', 'c'] } });
    expect(await unsaved()).toEqual([]);

    await restoreSnapshot(copy.id);

    // The copy carries the first backup with [a] and the device the second one with [a, b, c]: the device is newer.
    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b', 'c'] } });
    // History only grows, so b and c stay. They are in the newer file, so they count as saved.
    expect(await logIds()).toEqual(['a', 'b', 'c']);
    expect(await unsaved()).toEqual([]);
  });

  it('a copy from before an import, made before the last backup: the pair of the device stays', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await makeBackup(NOV8);
    // The copy holds the first backup with [a].
    const copy = await createPreImportSnapshot();
    await SessionLogsRepo.put(log('b', '2026-11-10T10:00:00.000Z'));
    await makeBackup(NOV15);
    expect(await unsaved()).toEqual([]);

    await restoreSnapshot(copy.id);

    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });
    expect(await logIds()).toEqual(['a', 'b']);
    expect(await unsaved()).toEqual([]);
  });

  it('a downloaded copy on another device: the list of the first device does not come along, the file itself counts', async () => {
    await SessionLogsRepo.put(log('a', '2026-11-01T10:00:00.000Z'));
    await makeBackup(NOV8);
    await SessionLogsRepo.put(log('b', '2026-11-10T10:00:00.000Z'));
    const copy = await createPreImportSnapshot();
    // What the download puts in a file: the envelope, with the list of the first device in it.
    const file = { ...(JSON.parse(JSON.stringify(copy.envelope)) as BackupFile), createdAt: NOV15 };
    expect(file.payload.settings.lastBackupLogs).toEqual({ at: NOV8, ids: ['a'] });
    await wipeAllData();

    await restore(file);

    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });
    expect(await unsaved()).toEqual([]);
  });

  it('a file with a timestamp in the future: Laatste back-up is now, and the automatic backup and the reminder keep running', async () => {
    const { second } = await twoBackups();
    const start = Date.now();

    await restore({ ...second, createdAt: '2099-11-20T12:00:00.000Z' });

    const p = await pair();
    const at = Date.parse(p.lastExportedAt!);
    expect(at).toBeGreaterThanOrEqual(start);
    expect(at).toBeLessThanOrEqual(Date.now());
    expect(p.lastBackupLogs).toEqual({ at: p.lastExportedAt, ids: ['a', 'b'] });
    expect(await unsaved()).toEqual([]);
    // The next day the daily backup is due again, and a month later the backup is old.
    const day = new Date(at);
    const tomorrow = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, 23, 59);
    expect(isAutoBackupDue({ frequency: 'daily', now: tomorrow, lastBackupAt: '2099-11-20T12:00:00.000Z', hasData: true })).toBe(false);
    expect(isAutoBackupDue({ frequency: 'daily', now: tomorrow, lastBackupAt: p.lastExportedAt, hasData: true })).toBe(true);
    expect(backupAge(p.lastExportedAt, addDays(localDateOf(p.lastExportedAt!), 35)).days).toBe(35);
  });

  it('the preview before Akkoord: your own backup on the same device shows no updated setting', async () => {
    await twoBackups();
    // A file from between the two backups, further equal to the device.
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope())) as BackupFile;
    envelope.createdAt = '2026-11-12T19:00:00.000Z';
    envelope.payload.settings.lastExportedAt = NOV8;
    const backup = normalizeBackupToCurrentModel(envelope);
    const preview = await buildImportPreview(backup, defaultActionsForMode('full_restore'), defaultPlanPolicyForMode('full_restore'));
    expect(preview.settingsChanges).toEqual([]);
    expect(preview.diffByCategory.find((d) => d.category === 'app_settings')?.toReplace).toBe(0);
  });

  it('the preview does not count the pair either when the file carries the list itself (a downloaded copy)', async () => {
    await twoBackups();
    const copy = await createPreImportSnapshot();
    const envelope = JSON.parse(JSON.stringify(copy.envelope)) as BackupFile;
    envelope.payload.settings.lastExportedAt = NOV8;
    envelope.payload.settings.lastBackupLogs = { at: NOV8, ids: ['a'] };
    const preview = await buildImportPreview(normalizeBackupToCurrentModel(envelope), defaultActionsForMode('full_restore'), defaultPlanPolicyForMode('full_restore'));
    expect(preview.settingsChanges.map((c) => c.key)).toEqual([]);
  });

  it('Ongedaan maken on a device that had no backup before the import: the pair of the import stays', async () => {
    const { second } = await twoBackups();
    await wipeAllData();
    const copy = await restore(second);
    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });

    await restoreSnapshot(copy.id);

    // The copy lacks the two fields, and a missing field means do not touch. The trainings stay on the device and are
    // in that file, so it is right.
    expect(await pair()).toEqual({ lastExportedAt: NOV15, lastBackupLogs: { at: NOV15, ids: ['a', 'b'] } });
    expect(await logIds()).toEqual(['a', 'b']);
    expect(await unsaved()).toEqual([]);
  });
});
