import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionLogsRepo, PlanChangeProposalsRepo, SessionTemplatesRepo, MetaRepo } from '../core/database';
import { buildBackupEnvelope } from '../integrations/backupExport';
import { normalizeBackupToCurrentModel } from '../integrations/backupNormalize';
import { REPLACED_ROWS_ARCHIVE_KEY, readReplacedArchive } from '../../engine/forge/program/replacedRows';
import { restBackAdvice } from '../../engine/week/restDayBack';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { PlanChangeProposal } from '../../models/planChange';
import { addDays, mondayOfWeek, todayISO } from '../../utils/dates';

// A training that the plan replaced and that is not done leaves the storage in the planning round, with a copy in
// meta and in the backup. What you skipped or did yourself stays, and so does a row that a rule still reads.

const day = () => addDays(mondayOfWeek(todayISO()), 9);
const row = (id: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId: 'tpl_upper_a', scheduledDate: day(), weekStartDate: mondayOfWeek(day()), status: 'skipped', order: 20, ...extra,
});
const accepted = (id: string, ids: string[], extra: Partial<PlanChangeProposal> = {}): PlanChangeProposal => {
  const at = new Date().toISOString();
  return {
    id, trigger: 'strength_program_changed', issue: 'Krachtblok', alternatives: [], consequences: '', explanation: '', createdAt: at, resolvedAt: at, resolution: 'accepted',
    changes: ids.map((plannedSessionId) => ({ plannedSessionId, action: 'remove' as const, generatedBy: ['engine/strengthScheduling.ts'] })), ...extra,
  };
};
const log = (id: string, plannedSessionId: string | undefined, date: string, templateId = 'tpl_upper_a'): SessionLog =>
  ({ id, plannedSessionId, templateId, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 45, source: 'manual' }) as SessionLog;

describe('replaced trainings in the planning round', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
    await syncProgramHorizon();
  });

  it('removes a row replaced by the plan, leaves a logged and a self-skipped row', async () => {
    await PlannedSessionsRepo.put(row('vervangen-blok'));
    await PlannedSessionsRepo.put(row('vervangen-akkoord', { lock: { by: 'proposal', proposalId: 'p-akkoord', at: new Date().toISOString() } }));
    await PlannedSessionsRepo.put(row('gelogd'));
    await PlannedSessionsRepo.put(row('zelf', { lock: { by: 'user', at: new Date().toISOString() } }));
    await SessionLogsRepo.put(log('log-g', 'gelogd', todayISO()));
    await PlanChangeProposalsRepo.put(accepted('p-blok', ['vervangen-blok', 'gelogd', 'zelf']));
    await PlanChangeProposalsRepo.put(accepted('p-akkoord', ['vervangen-akkoord'], { trigger: 'schedule_anomaly_detected' }));

    const result = await syncProgramHorizon();
    const ids = (await PlannedSessionsRepo.getAll()).map((s) => s.id);
    expect(ids).not.toContain('vervangen-blok');
    expect(ids).not.toContain('vervangen-akkoord');
    expect(ids).toContain('gelogd');
    expect(ids).toContain('zelf');
    // Undo of a message has to see that the round took the row away.
    expect(result.touched?.find((t) => t.id === 'vervangen-blok')).toMatchObject({ after: null });
    const archive = readReplacedArchive(await MetaRepo.get(REPLACED_ROWS_ARCHIVE_KEY));
    expect(archive?.flatMap((b) => b.rows.map((r) => r.id)).sort()).toEqual(['vervangen-akkoord', 'vervangen-blok']);
    expect(result.repairs?.lines).toContain('2 vervangen trainingen weggehaald');
    expect(result.repairs?.before.map((s) => s.id).sort()).toEqual(['vervangen-akkoord', 'vervangen-blok']);
  });

  it('a following clean-up is quiet and the copy grows; a returning row is not put in twice', async () => {
    await PlannedSessionsRepo.put(row('eerste'));
    await PlanChangeProposalsRepo.put(accepted('p1', ['eerste']));
    await syncProgramHorizon();
    // An old backup brings the row back; after that one more is replaced.
    await PlannedSessionsRepo.put(row('eerste'));
    await PlannedSessionsRepo.put(row('tweede'));
    await PlanChangeProposalsRepo.put(accepted('p2', ['tweede']));
    const result = await syncProgramHorizon();
    const ids = (await PlannedSessionsRepo.getAll()).map((s) => s.id);
    expect(ids).not.toContain('eerste');
    expect(ids).not.toContain('tweede');
    expect(result.repairs?.lines ?? []).not.toContain('1 vervangen training weggehaald');
    const archive = readReplacedArchive(await MetaRepo.get(REPLACED_ROWS_ARCHIVE_KEY));
    expect(archive?.flatMap((b) => b.rows.map((r) => r.id))).toEqual(['eerste', 'tweede']);
  });

  it('the copy goes into the back-up and comes out again', async () => {
    await PlannedSessionsRepo.put(row('weg'));
    await PlanChangeProposalsRepo.put(accepted('p1', ['weg']));
    await syncProgramHorizon();
    const envelope = await buildBackupEnvelope({ streams: false, mornings: false });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(envelope)));
    expect(back.replacedRowsArchive?.[0].rows.map((r) => r.id)).toEqual(['weg']);
  });

  it('after an Akkoord that let Herstel lapse and a planning round REST-BACK still gives the row', async () => {
    // A Monday, the fixed rest day, two weeks ahead; the Sunday before it has a training.
    const monday = addDays(mondayOfWeek(todayISO()), 14);
    const recovery: PlannedSession = { id: 'herstel-x', templateId: 'tpl_herstel', scheduledDate: monday, weekStartDate: monday, status: 'skipped', order: 30, lock: { by: 'proposal', proposalId: 'p-rust', at: new Date().toISOString() } };
    await PlannedSessionsRepo.put(recovery);
    await PlanChangeProposalsRepo.put(accepted('p-rust', ['herstel-x'], { trigger: 'new_training_data' }));
    await syncProgramHorizon();
    const stored = (await PlannedSessionsRepo.getAll()).find((s) => s.id === 'herstel-x');
    expect(stored).toBeDefined();
    const templates = await SessionTemplatesRepo.getAll();
    const advice = restBackAdvice({ plannedSessions: [stored!], logs: [log('zondag', undefined, addDays(monday, -1), 'tpl_long_run')], templates, today: todayISO(), restDay: 1 });
    expect(advice).toHaveLength(1);
  });
});
