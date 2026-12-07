import { describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { InjuryNote } from '../models/injury';
import type { PlannedSession, SessionLog } from '../models/training';
import { computeAdvice } from './adviceEngine';
import { complaintsFromLog, complaintsMadeBy } from './painComplaint';
import { painNoteIdOf, painProposalId, painSpotAdvice, PAIN_SPOT_RULE } from './painProposal';
import type { AdviceInputs } from './adviceShared';

// I-243, nagemaakt profiel: za 2 jan heuvelintervallen met pijn, zo 3 jan lange duurloop, di 5 jan rustige duurloop,
// wo 6 jan bovenlichaam A.
// Het standaardprogramma begint op de dag van nu; zonder vaste dag schuiven de minuten met de kalender mee (6 december 2026).
vi.useFakeTimers({ toFake: ['Date'] });
vi.setSystemTime(new Date('2026-12-06T12:00:00'));
const { templates, program } = buildDefaultProgramData();
vi.useRealTimers();
const ps = (id: string, templateId: string, d: string, week = '2026-12-28'): PlannedSession => ({ id, templateId, scheduledDate: d, weekStartDate: week, status: 'planned', order: 0 });
const planned = [ps('hs', 'tpl_hill_intervals', '2027-01-02'), ps('lr', 'tpl_long_run', '2027-01-03'), ps('er', 'tpl_easy_run', '2027-01-05', '2027-01-04'), ps('ua', 'tpl_upper_a', '2027-01-06', '2027-01-04'), ps('hs2', 'tpl_hill_intervals', '2027-01-07', '2027-01-04')];
const runLog = (painReports: SessionLog['painReports']): SessionLog => ({ id: 'l1', plannedSessionId: 'hs', templateId: 'tpl_hill_intervals', type: 'cardio', completedDate: '2027-01-02', completedAt: '2027-01-02T10:00:00Z', variant: 'full', durationMinutes: 38, rpe: 9, source: 'manual', painReports });
const inputs = (logs: SessionLog[], injuries: InjuryNote[], extra: Partial<AdviceInputs> = {}): AdviceInputs => ({ logs, plannedSessions: planned, templates, injuries, program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2027-01-02', ...extra });
const fromLog = (log: SessionLog) => complaintsFromLog(log, []).add;
const changes = (a: { proposal?: { changes: { action: string; plannedSessionId?: string; newSessionDraft?: { templateId: string } }[] } }) =>
  a.proposal?.changes.map((c) => `${c.action}:${c.plannedSessionId ?? c.newSessionDraft?.templateId}`);

describe('PAIN-SPOT: pijn stuurt de planning bij, met Akkoord', () => {
  it('knie 9 na een loop: de lange duurloop morgen vervalt, wat later komt wordt lichter; bovenlichaam blijft', () => {
    const log = runLog([{ area: 'Knie', score: 9 }]);
    const advice = computeAdvice(inputs([log], fromLog(log)));
    const pain = advice.find((a) => a.ruleId === PAIN_SPOT_RULE)!;
    expect(pain).toBeTruthy();
    expect(changes(pain)).toEqual(['remove:lr', 'keep:er', 'remove:hs2', 'add:tpl_easy_run']);
    expect(pain.proposal?.changes.find((c) => c.plannedSessionId === 'er')).toMatchObject({ fromMinutes: 39, toMinutes: 25 });
    // Eén stem per log: geen "rustig houden" over dezelfde loop ernaast.
    expect(advice.some((a) => a.ruleId === 'HARD-THEN-SPACE')).toBe(false);
    expect(advice.some((a) => a.proposal?.changes.some((c) => c.plannedSessionId === 'ua'))).toBe(false);
  });

  it('achillespees 4 (Matig): geen rust, de intervallen worden een rustige duurloop en de lange loop korter', () => {
    const log = runLog([{ area: 'Achillespees', score: 4 }]);
    const pain = painSpotAdvice(inputs([log], fromLog(log)))[0];
    expect(changes(pain)).toEqual(['keep:lr', 'keep:er', 'remove:hs2', 'add:tpl_easy_run']);
    expect(pain.proposal?.changes.find((c) => c.action === 'add')).toMatchObject({ replacesSessionId: 'hs2' });
  });

  it('pijn 0 tot 2 geeft geen klacht en geen voorstel', () => {
    const log = runLog([{ area: 'Knie', score: 2 }]);
    expect(fromLog(log)).toEqual([]);
    expect(computeAdvice(inputs([log], [])).some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(false);
  });

  it('schouder ernstig uit Lichaam: bovenlichaam A vervalt, lopen blijft', () => {
    const note: InjuryNote = { id: 'inj_s', date: '2027-01-02', bodyPart: 'Schouder', severity: 'ernstig' };
    const pain = painSpotAdvice(inputs([], [note]))[0];
    expect(changes(pain)).toEqual(['remove:ua']);
  });

  it('schouder matig: kracht krijgt geen wijziging, dus geen voorstel', () => {
    const note: InjuryNote = { id: 'inj_s', date: '2027-01-02', bodyPart: 'Schouder', severity: 'matig' };
    expect(painSpotAdvice(inputs([], [note]))).toEqual([]);
  });

  it('nooit stil: zonder Akkoord verandert niets, en een beantwoord voorstel komt niet terug', () => {
    const log = runLog([{ area: 'Knie', score: 9 }]);
    const [pain] = painSpotAdvice(inputs([log], fromLog(log)));
    expect(pain.proposal?.changes.length).toBeGreaterThan(0);
    expect(painSpotAdvice(inputs([log], fromLog(log), { respondedIds: new Set([pain.id]) }))).toEqual([]);
  });

  it('spierpijn, een opgeloste klacht of een klacht ouder dan 14 dagen geeft niets', () => {
    const base: InjuryNote = { id: 'inj_k', date: '2027-01-02', bodyPart: 'Knie', severity: 'ernstig' };
    expect(painSpotAdvice(inputs([], [{ ...base, kind: 'spierpijn' }]))).toEqual([]);
    expect(painSpotAdvice(inputs([], [{ ...base, resolvedDate: '2027-01-02' }]))).toEqual([]);
    expect(painSpotAdvice(inputs([], [{ ...base, date: '2026-12-15' }]))).toEqual([]);
  });

  it('INJURY-LEGS wijkt voor dezelfde klacht', () => {
    const note: InjuryNote = { id: 'inj_k', date: '2027-01-02', bodyPart: 'Knie', severity: 'ernstig' };
    const advice = computeAdvice(inputs([], [note]));
    expect(advice.some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(true);
    expect(advice.some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
  });

  it('I-263: na antwoord op PAIN-SPOT komt INJURY-LEGS niet terug voor dezelfde klacht', () => {
    const note: InjuryNote = { id: 'inj_k', date: '2027-01-02', bodyPart: 'Knie', severity: 'ernstig' };
    const first = computeAdvice(inputs([], [note]));
    const pain = first.find((a) => a.ruleId === PAIN_SPOT_RULE)!;
    const after = computeAdvice(inputs([], [note], { respondedIds: new Set([pain.id]) }));
    expect(after.some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(false);
    expect(after.some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
    // Wordt dezelfde klacht ernstiger (ander pain-id), dan is het antwoord van toen niet meer van toen: INJURY-LEGS komt terug.
    const matig: InjuryNote = { ...note, severity: 'matig' };
    const answeredMatig = computeAdvice(inputs([], [note], { respondedIds: new Set([painProposalId(matig)]) }));
    expect(answeredMatig.some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(true);
    expect(answeredMatig.some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
    // Een andere, onbeantwoorde klacht aan de benen houdt zijn eigen hint.
    const other: InjuryNote = { id: 'inj_e', date: '2027-01-01', bodyPart: 'Enkel', severity: 'licht' };
    const both = computeAdvice(inputs([], [note, other], { respondedIds: new Set([pain.id]) }));
    expect(both.filter((a) => a.ruleId === 'INJURY-LEGS').map((a) => a.id)).toEqual(['injury:inj_e']);
  });

  it('een klacht die ernstiger werd telt vanaf het log met die pijn, niet vanaf zijn oude datum (Warden M1)', () => {
    // Matig uit een loop van 20 dagen terug, vandaag bij de heuvelintervallen 8: dezelfde klacht, nu Ernstig.
    const old: SessionLog = { ...runLog([{ area: 'Knie', score: 4 }]), id: 'l0', plannedSessionId: undefined, completedDate: '2026-12-13', completedAt: '2026-12-13T10:00:00Z' };
    const [matig] = complaintsFromLog(old, []).add;
    expect(matig.date).toBe('2026-12-13');
    const today = runLog([{ area: 'Knie', score: 8 }]);
    const { add, raise } = complaintsFromLog(today, [matig]);
    expect(add).toEqual([]);
    expect(raise[0]).toMatchObject({ severity: 'ernstig', date: '2026-12-13' });
    const pain = painSpotAdvice(inputs([old, today], raise))[0];
    expect(pain).toBeTruthy();
    // Rust de komende 2 dagen: de lange duurloop morgen vervalt.
    expect(changes(pain)).toEqual(['remove:lr', 'keep:er', 'remove:hs2', 'add:tpl_easy_run']);
    // Zonder het log valt hij terug op de datum van de klacht: te oud, geen voorstel.
    expect(painSpotAdvice(inputs([], raise))).toEqual([]);
  });

  it('een verwijderd log laat geen klacht en geen voorstel achter (Warden M2)', () => {
    const log = runLog([{ area: 'Knie', score: 8 }]);
    const notes = fromLog(log);
    expect(painSpotAdvice(inputs([log], notes))).toHaveLength(1);
    const left = notes.filter((n) => !complaintsMadeBy(log.id, notes).includes(n));
    expect(left).toEqual([]);
    expect(computeAdvice(inputs([], left)).some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(false);
  });

  it('het id van een voorstel geeft de klacht terug, ook met een dubbele punt erin', () => {
    expect(painNoteIdOf(painProposalId({ id: 'inj:x', severity: 'matig' }))).toBe('inj:x');
    expect(painNoteIdOf('injury:inj_1')).toBeUndefined();
  });
});
