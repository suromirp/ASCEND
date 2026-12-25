import { describe, expect, it } from 'vitest';
import type { InjuryNote } from '../../models/injury';
import type { SessionLog } from '../../models/training';
import { complaintsFromLog, complaintsMadeBy, painComplaintId, painSeverity } from './painComplaint';
import { migrateInjuryNote } from '../../storage/core/migrationsBody';

// Made-up data.
const log = (painReports: SessionLog['painReports'], id = 'log_a'): Pick<SessionLog, 'id' | 'completedDate' | 'painAreas' | 'painReports'> => ({ id, completedDate: '2027-01-02', painReports });

describe('pain from a log becomes a complaint', () => {
  it('0 to 2 stays, 3 to 5 is Matig, above 5 Ernstig, worse or on the bone also Ernstig', () => {
    expect(painSeverity({ area: 'Knie', score: 2 })).toBeUndefined();
    expect(painSeverity({ area: 'Knie', score: 3 })).toBe('matig');
    expect(painSeverity({ area: 'Knie', score: 5 })).toBe('matig');
    expect(painSeverity({ area: 'Knie', score: 6 })).toBe('ernstig');
    expect(painSeverity({ area: 'Knie', score: 3, worseDuring: true })).toBe('ernstig');
  });

  it('knee 9 becomes an open, severe complaint with a reference to the log', () => {
    const { add, raise } = complaintsFromLog(log([{ area: 'Knie', score: 9 }]), []);
    expect(raise).toEqual([]);
    expect(add).toHaveLength(1);
    expect(add[0]).toMatchObject({ id: painComplaintId('log_a', 'Knie'), bodyPart: 'Knie', severity: 'ernstig', kind: 'pijn', fromLogId: 'log_a', date: '2027-01-02' });
    expect(add[0].resolvedDate).toBeUndefined();
  });

  it('pain 2 gives no complaint', () => {
    expect(complaintsFromLog(log([{ area: 'Achillespees', score: 2 }]), []).add).toEqual([]);
  });

  it('saving again does not make a second complaint; a spot added later is added', () => {
    const first = complaintsFromLog(log([{ area: 'Knie', score: 4 }]), []).add;
    expect(complaintsFromLog(log([{ area: 'Knie', score: 4 }]), first).add).toEqual([]);
    const later = complaintsFromLog(log([{ area: 'Knie', score: 4 }, { area: 'Schouder', score: 7 }]), first).add;
    expect(later.map((n) => [n.bodyPart, n.severity])).toEqual([['Schouder', 'ernstig']]);
  });

  it('an open complaint from an earlier log gets more severe, never lighter, and stays one complaint', () => {
    const open: InjuryNote = { id: painComplaintId('log_0', 'Knie'), date: '2026-12-30', bodyPart: 'Knie', severity: 'matig', kind: 'pijn', fromLogId: 'log_0' };
    const out = complaintsFromLog(log([{ area: 'Knie', score: 8 }]), [open]);
    expect(out.add).toEqual([]);
    expect(out.raise).toEqual([{ ...open, severity: 'ernstig' }]);
    expect(complaintsFromLog(log([{ area: 'Knie', score: 3 }]), [{ ...open, severity: 'ernstig' }])).toEqual({ add: [], raise: [] });
  });

  it('a complaint you set on Lichaam yourself stays as it is; a more severe pain comes beside it', () => {
    const own: InjuryNote = { id: 'inj_1', date: '2026-12-30', bodyPart: 'Knie', severity: 'matig', kind: 'pijn' };
    const out = complaintsFromLog(log([{ area: 'Knie', score: 8 }]), [own]);
    expect(out.raise).toEqual([]);
    expect(out.add).toHaveLength(1);
    expect(out.add[0]).toMatchObject({ severity: 'ernstig', fromLogId: 'log_a', date: '2027-01-02' });
    // As severe as your own complaint or lighter: nothing is added.
    expect(complaintsFromLog(log([{ area: 'Knie', score: 4 }]), [own])).toEqual({ add: [], raise: [] });
    // A next log with the same severity makes no third complaint.
    expect(complaintsFromLog(log([{ area: 'Knie', score: 8 }], 'log_b'), [own, ...out.add])).toEqual({ add: [], raise: [] });
  });

  it('what a log made can be found back, what you set yourself cannot', () => {
    const own: InjuryNote = { id: 'inj_1', date: '2026-12-30', bodyPart: 'Knie', severity: 'matig' };
    const made = complaintsFromLog(log([{ area: 'Knie', score: 8 }, { area: 'Schouder', score: 4 }]), [own]).add;
    expect(complaintsMadeBy('log_a', [own, ...made]).map((n) => n.bodyPart)).toEqual(['Knie', 'Schouder']);
    expect(complaintsMadeBy('log_b', [own, ...made])).toEqual([]);
  });

  it('on the bone or worse while carrying on is Ernstig, also with 1 or 2', () => {
    expect(painSeverity({ area: 'Scheenbeen', score: 1, onBone: true })).toBe('ernstig');
    expect(painSeverity({ area: 'Knie', score: 2, worseDuring: true })).toBe('ernstig');
  });

  it('Heup of lies is called Heup on Lichaam', () => {
    expect(complaintsFromLog(log([{ area: 'Heup of lies', score: 5 }]), []).add[0].bodyPart).toBe('Heup');
  });
});

describe('fromLogId in a back-up', () => {
  it('is kept, and a broken value drops only that field', () => {
    const base: InjuryNote = { id: 'inj_1', date: '2027-01-02', bodyPart: 'Knie', severity: 'ernstig' };
    expect(migrateInjuryNote({ ...base, fromLogId: 'log_a' })).toMatchObject({ fromLogId: 'log_a' });
    const bad = migrateInjuryNote({ ...base, fromLogId: 42 } as unknown as InjuryNote);
    expect(bad).toBeTruthy();
    expect(bad && 'fromLogId' in bad).toBe(false);
    expect(migrateInjuryNote(base)).toMatchObject({ bodyPart: 'Knie' });
  });
});
