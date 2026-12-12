import { beforeEach, describe, expect, it } from 'vitest';
import { PlannedSessionsRepo, wipeAllData } from './database';
import { buildBackupEnvelope } from './backupExport';
import { backupFileText } from './backupFile';
import { normalizeBackupToCurrentModel, parseBackupText } from './backupNormalize';
import { cleanPlannedMerge } from './backupClean';
import type { PlannedSession } from '../models/training';

// I-382 stap 1: PlannedSession.forgeAdd en mergedInto gaan heen en terug door een back-up; een oude back-up zonder de
// velden en een kapotte waarde blijven werken (de rij blijft, alleen het kapotte veld valt weg).

const host: PlannedSession = {
  id: 'la', templateId: 'tpl_lower_a', scheduledDate: '2026-11-12', weekStartDate: '2026-11-09', status: 'planned', order: 0,
  lock: { by: 'proposal', proposalId: 'p1', at: '2026-11-11T09:00:00.000Z' },
  forgeAdd: { kind: 'merge', proposalId: 'p1', at: '2026-11-11T09:00:00.000Z', from: ['ua'], keepOnly: 'compound', add: [{ slot: 'bench', templateId: 'tpl_upper_a', sets: 3 }], minutes: { before: 105, after: 62 } },
};
const guest: PlannedSession = {
  id: 'ua', templateId: 'tpl_upper_a', scheduledDate: '2026-11-10', weekStartDate: '2026-11-09', status: 'planned', order: 0,
  mergedInto: { hostId: 'la', at: '2026-11-11T09:00:00.000Z', proposalId: 'p1' },
};
const plain: PlannedSession = { id: 'ub', templateId: 'tpl_upper_b', scheduledDate: '2026-11-14', weekStartDate: '2026-11-09', status: 'planned', order: 0 };

const v1 = (plannedSessions: unknown[]) => ({
  backupSchemaVersion: 1, createdAt: '2026-11-12T00:00:00.000Z',
  payload: { version: 1, program: null, templates: [], plannedSessions, sessionLogs: [], objectives: [], milestoneProgress: [], injuryNotes: [], settings: {} },
});

describe('samenvoegen in de back-up (I-382)', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('ronde trip: de velden komen ongewijzigd terug', async () => {
    for (const s of [host, guest, plain]) await PlannedSessionsRepo.put(s);
    const text = backupFileText(await buildBackupEnvelope());
    const back = normalizeBackupToCurrentModel(parseBackupText(text));
    const byId = new Map((back.plannedSessions ?? []).map((s) => [s.id, s]));
    expect(byId.get('la')).toEqual(host);
    expect(byId.get('ua')).toEqual(guest);
    expect(byId.get('ub')).toEqual(plain);
  });

  it('een oude back-up zonder de velden importeert zoals eerst', () => {
    const back = normalizeBackupToCurrentModel(v1([plain]));
    expect(back.plannedSessions).toEqual([plain]);
  });

  it('een kapotte waarde valt weg, de rij en het andere veld blijven', () => {
    const broken = [
      { ...host, forgeAdd: { ...host.forgeAdd, kind: 'iets' } },
      { ...guest, mergedInto: { hostId: '' } },
      { ...plain, forgeAdd: 'merge', mergedInto: guest.mergedInto },
      { ...plain, id: 'x', forgeAdd: { ...host.forgeAdd, add: [{ slot: 'bench', templateId: 'tpl_upper_a', sets: 0 }] } },
    ];
    const back = normalizeBackupToCurrentModel(v1(broken));
    const rows = back.plannedSessions ?? [];
    expect(rows.map((s) => s.id)).toEqual(['la', 'ua', 'ub', 'x']);
    const { forgeAdd: _a, ...hostRest } = host;
    expect(rows[0]).toEqual(hostRest);
    const { mergedInto: _b, ...guestRest } = guest;
    expect(rows[1]).toEqual(guestRest);
    expect(rows[2]).toEqual({ ...plain, mergedInto: guest.mergedInto });
    expect('forgeAdd' in rows[3]).toBe(false);
  });

  it('cleanPlannedMerge laat een goede rij precies zoals hij is', () => {
    expect(cleanPlannedMerge(host)).toBe(host);
    expect(cleanPlannedMerge(plain)).toBe(plain);
  });
});
