// I-243, Warden M2: Verwijderen van een log haalt de klachten weg die het maakte; je eigen klacht blijft. Nagemaakte data.
import { beforeEach, describe, expect, it } from 'vitest';
import type { InjuryNote } from '../models/injury';
import { InjuryNotesRepo, wipeAllData } from './database';
import { recordPainComplaints, removePainComplaintsOf } from './painComplaints';

describe('klachten uit een log in de opslag', () => {
  beforeEach(async () => { await wipeAllData(); });

  it('log met knie 8, daarna Verwijderen: geen open klacht meer, je eigen klacht staat er nog', async () => {
    const own: InjuryNote = { id: 'inj_own', date: '2026-12-20', bodyPart: 'Knie', severity: 'matig' };
    await InjuryNotesRepo.put(own);
    expect(await recordPainComplaints({ id: 'log_x', completedDate: '2027-01-02', painReports: [{ area: 'Knie', score: 8 }] })).toBe(true);
    const after = await InjuryNotesRepo.getAll();
    expect(after.find((n) => n.id === 'inj_own')?.severity).toBe('matig');
    expect(after.filter((n) => n.fromLogId === 'log_x').map((n) => n.severity)).toEqual(['ernstig']);
    await removePainComplaintsOf('log_x');
    expect(await InjuryNotesRepo.getAll()).toEqual([own]);
  });
});
