import { describe, it, expect, beforeEach } from 'vitest';
import { wipeAllData, seedIfEmpty, syncProgramHorizon, PlannedSessionsRepo, SessionLogsRepo, PlanChangeProposalsRepo } from './database';
import type { PlannedSession, SessionLog } from '../models/training';
import type { PlanChangeProposal } from '../models/planChange';
import { addDays, mondayOfWeek, todayISO } from '../utils/dates';

// I-351 en I-356: een training die het plan verving (een nieuw krachtblok, een voorstel met Akkoord) en die niet
// gedaan is, verdwijnt bij de planningsronde uit de opslag. Wat je zelf oversloeg of deed blijft. Nagemaakte gegevens.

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
    await SessionLogsRepo.put({ id: 'log-g', plannedSessionId: 'gelogd', templateId: 'tpl_upper_a', type: 'strength', completedDate: todayISO(), completedAt: new Date().toISOString(), variant: 'full', durationMinutes: 45, source: 'manual' } as SessionLog);
    await PlanChangeProposalsRepo.put(accepted('p-blok', ['vervangen-blok', 'gelogd', 'zelf']));
    await PlanChangeProposalsRepo.put(accepted('p-akkoord', ['vervangen-akkoord'], { trigger: 'schedule_anomaly_detected' }));

    const result = await syncProgramHorizon();
    const ids = (await PlannedSessionsRepo.getAll()).map((s) => s.id);
    expect(ids).not.toContain('vervangen-blok');
    expect(ids).not.toContain('vervangen-akkoord');
    expect(ids).toContain('gelogd');
    expect(ids).toContain('zelf');
    // Ongedaan maken van de melding ziet dat de ronde de rij weghaalde (engine/undoGuard.ts#refreshWritten).
    expect(result.touched?.find((t) => t.id === 'vervangen-blok')).toMatchObject({ after: null });
    // De ronde zegt er niets over: een overgeslagen rij die weggaat is geen nieuws.
    expect(result.repairs).toBeUndefined();
  });
});
