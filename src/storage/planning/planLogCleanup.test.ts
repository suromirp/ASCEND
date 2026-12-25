import { describe, it, expect, beforeEach } from 'vitest';
import {
  wipeAllData,
  PlanChangeProposalsRepo,
  SessionLogsRepo,
  GoalMilestoneProgressRepo,
  GoalMilestonesRepo,
  TrainingGoalsRepo,
  ProgramsRepo,
} from '../core/database';
import { mergeDuplicateWeeklyPrescriptionLines } from './planLogCleanup';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { buildImportPreview } from '../integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan } from '../integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode } from '../integrations/backupMerge';
import type { PlanChangeProposal } from '../../models/planChange';
import type { SessionLog } from '../../models/training';

// Made-up data: a log with the same line written over and over.
function weeklyLine(i: number): PlanChangeProposal {
  const at = new Date(Date.UTC(2026, 9, 1, 4, 0, i)).toISOString();
  return {
    id: `pcp_dup_${i}`,
    trigger: 'weekly_prescription_computed',
    issue: 'Weekprescriptie bijgewerkt',
    changes: [
      { plannedSessionId: 's1', action: 'replace', newPrescriptionId: `prescription_${i}_a`, reason: 'Meer duur', generatedBy: ['engine'] },
      { plannedSessionId: 's2', action: 'replace', newPrescriptionId: `prescription_${i}_b`, reason: 'Meer afstand', generatedBy: ['engine'] },
    ],
    alternatives: [],
    consequences: 'Wordt toegepast op het forecast-bereik.',
    explanation: 'Gebaseerd op actieve doelen.',
    createdAt: at,
    resolvedAt: at,
    resolution: 'accepted',
  };
}

const userMove: PlanChangeProposal = {
  id: 'pcp_user_move',
  trigger: 'session_moved',
  issue: 'Verplaatst naar donderdag',
  changes: [{ plannedSessionId: 's1', action: 'move', fromDate: '2026-10-20', toDate: '2026-10-22' }],
  alternatives: [],
  consequences: '',
  explanation: '',
  createdAt: '2026-10-01T09:30:00.000Z',
  resolvedAt: '2026-10-01T09:30:00.000Z',
  resolution: 'accepted',
};

const fakeLog: SessionLog = {
  id: 'fake_log_a', templateId: 'tpl_easy_run', type: 'cardio', completedDate: '2026-10-01', completedAt: '2026-10-01T18:00:00.000Z', variant: 'full', durationMinutes: 40, source: 'manual',
};

describe('mergeDuplicateWeeklyPrescriptionLines', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  async function seedLogbook() {
    // 110 identical lines with a move of your own in between, and then another 20 of the first kind.
    for (let i = 0; i < 110; i++) await PlanChangeProposalsRepo.put(weeklyLine(i));
    await PlanChangeProposalsRepo.put(userMove);
    for (let i = 200; i < 220; i++) await PlanChangeProposalsRepo.put({ ...weeklyLine(i), createdAt: `2026-10-02T08:${String(i - 200).padStart(2, '0')}:00.000Z` });
  }

  it('merges over a hundred identical lines and leaves your own move', async () => {
    await seedLogbook();
    await SessionLogsRepo.put(fakeLog);
    await TrainingGoalsRepo.put({ id: 'g1', name: 'Doel', requirements: [], createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', status: 'paused' });
    await GoalMilestonesRepo.put({ id: 'm1', goalId: 'g1', order: 1, title: 'Eerste', requirement: { kind: 'manual' } });
    const progress = { id: 'mp1', goalId: 'g1', milestoneId: 'm1', clearedDate: '2026-09-01' };
    await GoalMilestoneProgressRepo.put(progress);

    const removed = await mergeDuplicateWeeklyPrescriptionLines();

    expect(removed).toBe(109 + 19);
    const left = await PlanChangeProposalsRepo.getAll();
    expect(left.map((p) => p.id).sort()).toEqual(['pcp_dup_0', 'pcp_dup_200', 'pcp_user_move'].sort());
    // History stays as it was.
    expect(await SessionLogsRepo.getAll()).toEqual([fakeLog]);
    expect(await GoalMilestoneProgressRepo.getAll()).toEqual([progress]);
  });

  it('is idempotent: a second time changes nothing and writes nothing', async () => {
    await seedLogbook();
    await mergeDuplicateWeeklyPrescriptionLines();
    const after = await PlanChangeProposalsRepo.getAll();
    expect(await mergeDuplicateWeeklyPrescriptionLines()).toBe(0);
    expect(await PlanChangeProposalsRepo.getAll()).toEqual(after);
  });

  it('an empty log book gives nothing to do', async () => {
    expect(await mergeDuplicateWeeklyPrescriptionLines()).toBe(0);
  });

  it('an old backup with the double lines stays importable and is cleaned up at the next start', async () => {
    await ProgramsRepo.put({ id: 'p1', name: 'Test', startDate: '2026-01-05', phases: [] });
    await SessionLogsRepo.put(fakeLog);
    await seedLogbook();
    const oldBackup = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    expect(oldBackup.payload.planChangeProposals).toHaveLength(131);

    await wipeAllData();
    const backup = normalizeBackupToCurrentModel(oldBackup);
    const preview = await buildImportPreview(backup, defaultActionsForMode('full_restore'), defaultPlanPolicyForMode('full_restore'));
    const snapshot = await createPreImportSnapshot();
    await applyImportPlan(
      backup,
      createImportPlan(backup, 'full_restore', defaultActionsForMode('full_restore'), defaultPlanPolicyForMode('full_restore'), preview.diffByCategory.flatMap((d) => d.conflicts), snapshot.id),
    );

    // The import itself changes nothing in the log.
    expect(await PlanChangeProposalsRepo.getAll()).toHaveLength(131);
    expect(await SessionLogsRepo.getAll()).toEqual([fakeLog]);
    // The cleanup step of the next start tidies it.
    await mergeDuplicateWeeklyPrescriptionLines();
    expect(await PlanChangeProposalsRepo.getAll()).toHaveLength(3);
    expect(await SessionLogsRepo.getAll()).toEqual([fakeLog]);
  });
});
