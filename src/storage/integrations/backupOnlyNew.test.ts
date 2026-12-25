// An import writes only new or changed rows, never the device's own rows back from the copy that the preview read. The
// device can have changed a log in between (cut, linked, unlinked), and an import must never undo that.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { SessionLogsRepo, InjuryNotesRepo, PlanChangeProposalsRepo, GoalMilestoneProgressRepo, SettingsRepo, applyBackupWrites, wipeAllData } from '../core/database';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { buildImportPreview } from './backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from './backupApply';
import { resolveListCategory } from './backupMerge';
import type { BackupDataCategory, CategoryAction } from './backupTypes';
import type { SessionLog } from '../../models/training';
import type { InjuryNote } from '../../models/injury';
import type { PlanChangeProposal } from '../../models/planChange';

const log = (id: string, extra: Partial<SessionLog> = {}): SessionLog => ({
  id, templateId: 't1', type: 'hiking', completedDate: '2026-08-01',
  completedAt: '2026-08-01T10:00:00.000Z', variant: 'full', durationMinutes: 60, source: 'manual', ...extra,
});

function backupWith(payload: Record<string, unknown>) {
  return normalizeBackupToCurrentModel({
    backupSchemaVersion: 1,
    createdAt: '2026-09-01T00:00:00.000Z',
    payload: { version: 1, program: null, templates: [], plannedSessions: [], sessionLogs: [], objectives: [], milestoneProgress: [], injuryNotes: [], settings: {}, ...payload },
  });
}

// `beforeApply` runs between the preview (and its snapshot) and the writing: what the device does while the user reads
// the preview.
async function importMerge(backup: ReturnType<typeof backupWith>, selections: Partial<Record<BackupDataCategory, CategoryAction>> = { training_history: 'merge' }, beforeApply?: () => void | Promise<void>) {
  const preview = await buildImportPreview(backup, selections, 'keep_current_plan');
  const snapshot = await createPreImportSnapshot();
  await beforeApply?.();
  const plan = createImportPlan(backup, 'custom', selections, 'keep_current_plan', preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id);
  await applyImportPlan(backup, plan);
}

describe('resolveListCategory: what a merge writes', () => {
  const a = { id: 'a', v: 1 };
  const b = { id: 'b', v: 1 };

  it('new: only the row the device does not have yet', () => {
    const r = resolveListCategory('merge', [a, b], [a], false);
    expect(r.writes).toEqual([b]);
    expect(r.final).toEqual([a, b]);
  });

  it('equal: nothing', () => {
    expect(resolveListCategory('merge', [a], [a], false).writes).toEqual([]);
    expect(resolveListCategory('merge', [a], [a], true).writes).toEqual([]);
  });

  it('changed: history writes nothing, a mutable list the new version', () => {
    const a2 = { id: 'a', v: 2 };
    expect(resolveListCategory('merge', [a2], [a], false).writes).toEqual([]);
    expect(resolveListCategory('merge', [a2], [a], true).writes).toEqual([a2]);
  });

  it('leaving alone writes nothing, replacing the whole list', () => {
    expect(resolveListCategory('keep_current', [b], [a], true).writes).toEqual([]);
    expect(resolveListCategory('replace', [b], [a], true).writes).toEqual([b]);
  });
});

describe('import writes only new or changed rows', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  // The preview read the logs before a change on the device: the read in applyImportPlan gives that old copy, while
  // storage has moved on.
  function readStale(logs: SessionLog[]) {
    const real = SessionLogsRepo.getAll;
    vi.spyOn(SessionLogsRepo, 'getAll').mockImplementationOnce(async () => {
      await real();
      return logs;
    });
  }

  it('new: a log from the backup is added, your own log stays', async () => {
    await SessionLogsRepo.put(log('mine'));
    await importMerge(backupWith({ sessionLogs: [log('mine'), log('theirs', { completedDate: '2026-07-01' })] }));
    const ids = (await SessionLogsRepo.getAll()).map((l) => l.id).sort();
    expect(ids).toEqual(['mine', 'theirs']);
  });

  it('equal: a log the device already had like that is not written back from the copy', async () => {
    // A cut on the device after the preview was read.
    const before = log('l1', { durationMinutes: 60 });
    const trimmed = log('l1', { durationMinutes: 45, trim: { at: '2026-09-02T10:00:00.000Z', startSec: 0, endSec: 2700, totalSec: 3600, block: 'cardioData', original: { durationMinutes: 60 } } });
    await SessionLogsRepo.put(trimmed);
    await importMerge(backupWith({ sessionLogs: [before] }), undefined, () => readStale([before]));
    expect(await SessionLogsRepo.getAll()).toEqual([trimmed]);
  });

  it('changed: another log with the same id is never overwritten', async () => {
    await SessionLogsRepo.put(log('l1'));
    await importMerge(backupWith({ sessionLogs: [log('l1', { durationMinutes: 90 })] }));
    expect(await SessionLogsRepo.getAll()).toEqual([log('l1')]);
  });

  it('changed: a mutable list gets the new version, the rest stays untouched', async () => {
    const note: InjuryNote = { id: 'n1', date: '2026-08-01', bodyPart: 'Knie', severity: 'licht', note: 'oud' };
    const other: InjuryNote = { id: 'n2', date: '2026-08-02', bodyPart: 'Enkel', severity: 'licht', note: 'eigen' };
    await InjuryNotesRepo.put(note);
    await InjuryNotesRepo.put(other);
    await importMerge(backupWith({ injuryNotes: [{ ...note, note: 'nieuw' }] }), { injuries: 'merge' });
    const byId = new Map((await InjuryNotesRepo.getAll()).map((n) => [n.id, n]));
    expect(byId.get('n1')?.note).toBe('nieuw');
    expect(byId.get('n2')).toEqual(other);
  });

  it('an exception that was taken back stays taken back: an unlinked log is not linked again', async () => {
    // The backup was made when the log was linked afterwards (linkedLater). On the device it was unlinked after the
    // preview was read.
    const linked = log('l1', { plannedSessionId: 'ps1', linkedLater: { at: '2026-08-02T08:00:00.000Z' } });
    const unlinked = log('l1');
    await SessionLogsRepo.put(unlinked);
    await importMerge(backupWith({ sessionLogs: [linked] }), undefined, () => readStale([linked]));
    expect(await SessionLogsRepo.getAll()).toEqual([unlinked]);
  });

  it('an exception on the device wins over the backup without that exception', async () => {
    const restored = log('l1', { durationMinutes: 50 });
    const withManual = log('l1', { durationMinutes: 50, manualMeasured: { at: '2026-08-03T08:00:00.000Z' } } as Partial<SessionLog>);
    await SessionLogsRepo.put(withManual);
    await importMerge(backupWith({ sessionLogs: [restored] }));
    expect(await SessionLogsRepo.getAll()).toEqual([withManual]);
  });

  it('a proposal that the device closed in the meantime is not opened again', async () => {
    const open: PlanChangeProposal = { id: 'pc1', trigger: 'plan_check', issue: 'Weekcontrole', changes: [], alternatives: [], consequences: '', explanation: '', createdAt: '2026-08-01T00:00:00.000Z' };
    const closed: PlanChangeProposal = { ...open, resolvedAt: '2026-09-02T00:00:00.000Z', resolution: 'accepted' };
    await PlanChangeProposalsRepo.put(closed);
    const real = PlanChangeProposalsRepo.getAll;
    // A file of version 4 and up carries the change log; set it directly on the read file.
    const backup = backupWith({});
    backup.planChangeProposals = [open];
    await importMerge(backup, undefined, () => {
      vi.spyOn(PlanChangeProposalsRepo, 'getAll').mockImplementationOnce(async () => {
        await real();
        return [open];
      });
    });
    expect(await PlanChangeProposalsRepo.getAll()).toEqual([closed]);
  });

  it('a milestone row that is already there stays as it was', async () => {
    const row = { id: 'p1', goalId: 'g1', milestoneId: 'm1', clearedDate: '2026-08-01' };
    await GoalMilestoneProgressRepo.put(row);
    await applyBackupWrites({ goalMilestoneProgress: { clear: false, onlyNew: true, puts: [{ ...row, clearedDate: '2026-07-01' }, { ...row, id: 'p2', milestoneId: 'm2' }] } });
    const byId = new Map((await GoalMilestoneProgressRepo.getAll()).map((p) => [p.id, p]));
    expect(byId.get('p1')).toEqual(row);
    expect(byId.get('p2')?.milestoneId).toBe('m2');
  });
});

describe('what merges with the device, again at writing', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('a weigh-in between preview and Akkoord stays when restoring settings', async () => {
    await SettingsRepo.set({ weightEntries: [{ date: '2026-08-01', kg: 80, source: 'manual' }] });
    const backup = backupWith({ settings: { restDay: 3, weightEntries: [{ date: '2026-07-01', kg: 81, source: 'manual' }] } });
    await importMerge(backup, { app_settings: 'replace' }, async () => {
      // The read in applyImportPlan still sees the settings from before the new weighing.
      const stale = await SettingsRepo.get();
      await SettingsRepo.set({ weightEntries: [{ date: '2026-08-01', kg: 80, source: 'manual' }, { date: '2026-09-02', kg: 79, source: 'manual' }] });
      vi.spyOn(SettingsRepo, 'get').mockResolvedValueOnce(stale);
    });
    vi.restoreAllMocks();
    const s = await SettingsRepo.get();
    expect(s.restDay).toBe(3);
    expect((s.weightEntries ?? []).map((w) => w.date)).toEqual(['2026-07-01', '2026-08-01', '2026-09-02']);
  });

  it('history with Vervangen from an old plan never overwrites a log', async () => {
    await SessionLogsRepo.put(log('l1'));
    await importMerge(backupWith({ sessionLogs: [log('l1', { durationMinutes: 90 }), log('l2')] }), { training_history: 'replace' });
    const byId = new Map((await SessionLogsRepo.getAll()).map((l) => [l.id, l]));
    expect(byId.get('l1')).toEqual(log('l1'));
    expect(byId.has('l2')).toBe(true);
  });

  it('a milestone row from the backup with another id gives no second row', async () => {
    const mine = { id: 'progress_g1_m1', goalId: 'g1', milestoneId: 'm1', clearedDate: '2026-08-01' };
    await GoalMilestoneProgressRepo.put(mine);
    const theirs = [
      { id: 'progress_oud', goalId: 'g1', milestoneId: 'm1', clearedDate: '2026-07-01' },
      { id: 'progress_a', goalId: 'g1', milestoneId: 'm2', clearedDate: '2026-07-02' },
      { id: 'progress_b', goalId: 'g1', milestoneId: 'm2', clearedDate: '2026-07-03' },
    ];
    // A file of version 5 and up carries the goal engine; set it directly on the read file.
    const backup = backupWith({});
    backup.goalMilestoneProgress = theirs;
    backup.present.objectives_and_milestones = true;
    await importMerge(backup, { objectives_and_milestones: 'merge' });
    const rows = await GoalMilestoneProgressRepo.getAll();
    expect(rows.filter((r) => r.milestoneId === 'm1')).toEqual([mine]);
    expect(rows.filter((r) => r.milestoneId === 'm2').map((r) => r.id)).toEqual(['progress_a']);
  });
});

describe('an import that fails halfway', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('writes nothing: not what came before it in the same round either', async () => {
    await SessionLogsRepo.put(log('mine'));
    const broken = { id: 'n1', date: '2026-08-01', bodyPart: 'Knie', severity: 'licht', note: () => 'geen kloon' } as unknown as InjuryNote;
    await expect(applyBackupWrites({
      sessionLogs: { clear: false, onlyNew: true, puts: [log('new1')] },
      injuryNotes: { clear: true, puts: [broken] },
    })).rejects.toThrow();
    expect((await SessionLogsRepo.getAll()).map((l) => l.id)).toEqual(['mine']);
    expect(await InjuryNotesRepo.getAll()).toEqual([]);
  });

  it('writes nothing if a row with only-new fails', async () => {
    await InjuryNotesRepo.put({ id: 'keep', date: '2026-08-01', bodyPart: 'Knie', severity: 'licht', note: 'blijft' });
    const broken = { ...log('bad'), notes: () => 'geen kloon' } as unknown as SessionLog;
    await expect(applyBackupWrites({
      injuryNotes: { clear: true, puts: [] },
      sessionLogs: { clear: false, onlyNew: true, puts: [log('new1'), broken] },
    })).rejects.toThrow();
    expect(await SessionLogsRepo.getAll()).toEqual([]);
    expect((await InjuryNotesRepo.getAll()).map((n) => n.id)).toEqual(['keep']);
  });

  it('reports that nothing has changed', async () => {
    await SessionLogsRepo.put(log('mine'));
    const backup = backupWith({ sessionLogs: [log('theirs')], injuryNotes: [{ id: 'n1', date: '2026-08-01', bodyPart: 'Knie', severity: 'licht', note: 'x' }] });
    // A broken row that shows only while writing.
    (backup.injuryNotes[0] as unknown as Record<string, unknown>).note = () => 'geen kloon';
    await expect(importMerge(backup, { training_history: 'merge', injuries: 'merge' })).rejects.toThrow('Er is niets gewijzigd');
    expect((await SessionLogsRepo.getAll()).map((l) => l.id)).toEqual(['mine']);
    vi.restoreAllMocks();
  });
});
