import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionLogsRepo, PlanChangeProposalsRepo, SessionTemplatesRepo, MetaRepo } from './database';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { REPLACED_ROWS_ARCHIVE_KEY, readReplacedArchive } from '../engine/replacedRows';
import { restBackAdvice } from '../engine/restDayBack';
import type { PlannedSession, SessionLog } from '../models/training';
import type { PlanChangeProposal } from '../models/planChange';
import { addDays, mondayOfWeek, todayISO } from '../utils/dates';

// I-351 en I-356: een training die het plan verving (een nieuw krachtblok, een voorstel met Akkoord) en die niet
// gedaan is, verdwijnt bij de planningsronde uit de opslag, met een kopie in meta en de back-up. Wat je zelf
// oversloeg of deed blijft, net als een rij die een regel nog leest. Nagemaakte gegevens.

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

describe('vervangen trainingen in de planningsronde', () => {
  beforeEach(async () => {
    await wipeAllData();
    await seedIfEmpty();
    await syncProgramHorizon();
  });

  it('haalt een door het plan vervangen rij weg, laat een gelogde en een zelf overgeslagen rij staan', async () => {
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
    // Ongedaan maken van een melding ziet dat de ronde de rij weghaalde (engine/undoGuard.ts#refreshWritten).
    expect(result.touched?.find((t) => t.id === 'vervangen-blok')).toMatchObject({ after: null });
    // De eerste opruiming: een kopie in meta en één regel in de melding, met de rijen voor Ongedaan maken.
    const archive = readReplacedArchive(await MetaRepo.get(REPLACED_ROWS_ARCHIVE_KEY));
    expect(archive?.flatMap((b) => b.rows.map((r) => r.id)).sort()).toEqual(['vervangen-akkoord', 'vervangen-blok']);
    expect(result.repairs?.lines).toContain('2 vervangen trainingen weggehaald');
    expect(result.repairs?.before.map((s) => s.id).sort()).toEqual(['vervangen-akkoord', 'vervangen-blok']);
  });

  it('een volgende opruiming is stil en de kopie groeit; een terugkerende rij komt er niet dubbel in', async () => {
    await PlannedSessionsRepo.put(row('eerste'));
    await PlanChangeProposalsRepo.put(accepted('p1', ['eerste']));
    await syncProgramHorizon();
    // Een oude back-up terugzetten brengt de rij terug; daarna nog een vervangen rij.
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

  it('de kopie gaat mee in de back-up en komt er weer uit', async () => {
    await PlannedSessionsRepo.put(row('weg'));
    await PlanChangeProposalsRepo.put(accepted('p1', ['weg']));
    await syncProgramHorizon();
    const envelope = await buildBackupEnvelope({ streams: false, mornings: false });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(envelope)));
    expect(back.replacedRowsArchive?.[0].rows.map((r) => r.id)).toEqual(['weg']);
  });

  it('na een Akkoord dat Herstel liet vervallen en een planningsronde geeft REST-BACK de rij nog', async () => {
    // Een maandag (de vaste rustdag) over twee weken; de zondag ervoor is getraind.
    const monday = addDays(mondayOfWeek(todayISO()), 14);
    const herstel: PlannedSession = { id: 'herstel-x', templateId: 'tpl_herstel', scheduledDate: monday, weekStartDate: monday, status: 'skipped', order: 30, lock: { by: 'proposal', proposalId: 'p-rust', at: new Date().toISOString() } };
    await PlannedSessionsRepo.put(herstel);
    await PlanChangeProposalsRepo.put(accepted('p-rust', ['herstel-x'], { trigger: 'new_training_data' }));
    await syncProgramHorizon();
    const stored = (await PlannedSessionsRepo.getAll()).find((s) => s.id === 'herstel-x');
    expect(stored).toBeDefined();
    const templates = await SessionTemplatesRepo.getAll();
    const advice = restBackAdvice({ plannedSessions: [stored!], logs: [log('zondag', undefined, addDays(monday, -1), 'tpl_long_run')], templates, today: todayISO(), restDay: 1 });
    expect(advice).toHaveLength(1);
  });
});
