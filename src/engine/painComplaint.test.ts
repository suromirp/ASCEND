import { describe, expect, it } from 'vitest';
import type { InjuryNote } from '../models/injury';
import type { SessionLog } from '../models/training';
import { complaintsFromLog, complaintsMadeBy, painComplaintId, painSeverity } from './painComplaint';
import { migrateInjuryNote } from '../storage/migrationsBody';

// I-243: pijn die je bij een training meldt wordt een open klacht op Lichaam. Nagemaakte data.
const log = (painReports: SessionLog['painReports'], id = 'log_a'): Pick<SessionLog, 'id' | 'completedDate' | 'painAreas' | 'painReports'> => ({ id, completedDate: '2027-01-02', painReports });

describe('pijn uit een log wordt een klacht (G13)', () => {
  it('0 tot 2 blijft, 3 tot 5 is Matig, boven 5 Ernstig, erger of op het bot ook Ernstig', () => {
    expect(painSeverity({ area: 'Knie', score: 2 })).toBeUndefined();
    expect(painSeverity({ area: 'Knie', score: 3 })).toBe('matig');
    expect(painSeverity({ area: 'Knie', score: 5 })).toBe('matig');
    expect(painSeverity({ area: 'Knie', score: 6 })).toBe('ernstig');
    expect(painSeverity({ area: 'Knie', score: 3, worseDuring: true })).toBe('ernstig');
  });

  it('knie 9 wordt een open, ernstige klacht met een verwijzing naar het log', () => {
    const { add, raise } = complaintsFromLog(log([{ area: 'Knie', score: 9 }]), []);
    expect(raise).toEqual([]);
    expect(add).toHaveLength(1);
    expect(add[0]).toMatchObject({ id: painComplaintId('log_a', 'Knie'), bodyPart: 'Knie', severity: 'ernstig', kind: 'pijn', fromLogId: 'log_a', date: '2027-01-02' });
    expect(add[0].resolvedDate).toBeUndefined();
  });

  it('pijn 2 geeft geen klacht', () => {
    expect(complaintsFromLog(log([{ area: 'Achillespees', score: 2 }]), []).add).toEqual([]);
  });

  it('opnieuw opslaan maakt geen tweede klacht; een later toegevoegde plek komt er wel bij', () => {
    const first = complaintsFromLog(log([{ area: 'Knie', score: 4 }]), []).add;
    expect(complaintsFromLog(log([{ area: 'Knie', score: 4 }]), first).add).toEqual([]);
    const later = complaintsFromLog(log([{ area: 'Knie', score: 4 }, { area: 'Schouder', score: 7 }]), first).add;
    expect(later.map((n) => [n.bodyPart, n.severity])).toEqual([['Schouder', 'ernstig']]);
  });

  it('een open klacht uit een eerder log wordt ernstiger, nooit lichter, en blijft één klacht', () => {
    const open: InjuryNote = { id: painComplaintId('log_0', 'Knie'), date: '2026-12-30', bodyPart: 'Knie', severity: 'matig', kind: 'pijn', fromLogId: 'log_0' };
    const out = complaintsFromLog(log([{ area: 'Knie', score: 8 }]), [open]);
    expect(out.add).toEqual([]);
    expect(out.raise).toEqual([{ ...open, severity: 'ernstig' }]);
    expect(complaintsFromLog(log([{ area: 'Knie', score: 3 }]), [{ ...open, severity: 'ernstig' }])).toEqual({ add: [], raise: [] });
  });

  it('een klacht die je zelf op Lichaam zette blijft zoals hij is; een ernstigere pijn komt ernaast (Warden M2)', () => {
    const own: InjuryNote = { id: 'inj_1', date: '2026-12-30', bodyPart: 'Knie', severity: 'matig', kind: 'pijn' };
    const out = complaintsFromLog(log([{ area: 'Knie', score: 8 }]), [own]);
    expect(out.raise).toEqual([]);
    expect(out.add).toHaveLength(1);
    expect(out.add[0]).toMatchObject({ severity: 'ernstig', fromLogId: 'log_a', date: '2027-01-02' });
    // Even erg of lichter dan je eigen klacht: niets erbij.
    expect(complaintsFromLog(log([{ area: 'Knie', score: 4 }]), [own])).toEqual({ add: [], raise: [] });
    // Een volgend log met dezelfde ernst maakt geen derde klacht.
    expect(complaintsFromLog(log([{ area: 'Knie', score: 8 }], 'log_b'), [own, ...out.add])).toEqual({ add: [], raise: [] });
  });

  it('wat een log maakte is terug te vinden, wat je zelf zette niet', () => {
    const own: InjuryNote = { id: 'inj_1', date: '2026-12-30', bodyPart: 'Knie', severity: 'matig' };
    const made = complaintsFromLog(log([{ area: 'Knie', score: 8 }, { area: 'Schouder', score: 4 }]), [own]).add;
    expect(complaintsMadeBy('log_a', [own, ...made]).map((n) => n.bodyPart)).toEqual(['Knie', 'Schouder']);
    expect(complaintsMadeBy('log_b', [own, ...made])).toEqual([]);
  });

  it('op het bot of erger tijdens het doorgaan is Ernstig, ook bij 1 of 2', () => {
    expect(painSeverity({ area: 'Scheenbeen', score: 1, onBone: true })).toBe('ernstig');
    expect(painSeverity({ area: 'Knie', score: 2, worseDuring: true })).toBe('ernstig');
  });

  it('Heup of lies heet op Lichaam Heup', () => {
    expect(complaintsFromLog(log([{ area: 'Heup of lies', score: 5 }]), []).add[0].bodyPart).toBe('Heup');
  });
});

describe('fromLogId in een back-up', () => {
  it('blijft bewaard, en een kapotte waarde laat alleen dat veld vallen', () => {
    const base: InjuryNote = { id: 'inj_1', date: '2027-01-02', bodyPart: 'Knie', severity: 'ernstig' };
    expect(migrateInjuryNote({ ...base, fromLogId: 'log_a' })).toMatchObject({ fromLogId: 'log_a' });
    const bad = migrateInjuryNote({ ...base, fromLogId: 42 } as unknown as InjuryNote);
    expect(bad).toBeTruthy();
    expect(bad && 'fromLogId' in bad).toBe(false);
    expect(migrateInjuryNote(base)).toMatchObject({ bodyPart: 'Knie' });
  });
});
