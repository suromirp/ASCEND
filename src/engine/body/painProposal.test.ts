import { describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { InjuryNote } from '../../models/injury';
import type { PlannedSession, SessionLog } from '../../models/training';
import { computeAdvice } from '../today/adviceEngine';
import { complaintsFromLog, complaintsMadeBy } from './painComplaint';
import { painNoteIdOf, painProposalId, painSpotAdvice, PAIN_SPOT_RULE } from './painProposal';
import type { AdviceInputs } from '../today/adviceShared';

// A made-up profile: Saturday hill intervals with pain, Sunday the long run, Tuesday an easy run, Wednesday upper
// body A. The default program starts on the day of now; without a fixed day the minutes move along with the calendar.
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

describe('PAIN-SPOT: pain adjusts the planning, with Akkoord', () => {
  it('knee 9 after a run: the long endurance run tomorrow lapses, what comes later gets lighter; upper body stays', () => {
    const log = runLog([{ area: 'Knie', score: 9 }]);
    const advice = computeAdvice(inputs([log], fromLog(log)));
    const pain = advice.find((a) => a.ruleId === PAIN_SPOT_RULE)!;
    expect(pain).toBeTruthy();
    expect(changes(pain)).toEqual(['remove:lr', 'keep:er', 'remove:hs2', 'add:tpl_easy_run']);
    expect(pain.proposal?.changes.find((c) => c.plannedSessionId === 'er')).toMatchObject({ fromMinutes: 39, toMinutes: 25 });
    // One voice per log: no advice to keep it easy about the same run next to it.
    expect(advice.some((a) => a.ruleId === 'HARD-THEN-SPACE')).toBe(false);
    expect(advice.some((a) => a.proposal?.changes.some((c) => c.plannedSessionId === 'ua'))).toBe(false);
  });

  it('achilles tendon 4 (Matig): no rest, the intervals become an easy endurance run and the long run shorter', () => {
    const log = runLog([{ area: 'Achillespees', score: 4 }]);
    const pain = painSpotAdvice(inputs([log], fromLog(log)))[0];
    expect(changes(pain)).toEqual(['keep:lr', 'keep:er', 'remove:hs2', 'add:tpl_easy_run']);
    expect(pain.proposal?.changes.find((c) => c.action === 'add')).toMatchObject({ replacesSessionId: 'hs2' });
  });

  it('pain 0 to 2 gives no complaint and no proposal', () => {
    const log = runLog([{ area: 'Knie', score: 2 }]);
    expect(fromLog(log)).toEqual([]);
    expect(computeAdvice(inputs([log], [])).some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(false);
  });

  it('severe shoulder from Lichaam: upper body A lapses, running stays', () => {
    const note: InjuryNote = { id: 'inj_s', date: '2027-01-02', bodyPart: 'Schouder', severity: 'ernstig' };
    const pain = painSpotAdvice(inputs([], [note]))[0];
    expect(changes(pain)).toEqual(['remove:ua']);
  });

  it('moderate shoulder: strength gets no change, so no proposal', () => {
    const note: InjuryNote = { id: 'inj_s', date: '2027-01-02', bodyPart: 'Schouder', severity: 'matig' };
    expect(painSpotAdvice(inputs([], [note]))).toEqual([]);
  });

  it('never silent: without Akkoord nothing changes, and an answered proposal does not come back', () => {
    const log = runLog([{ area: 'Knie', score: 9 }]);
    const [pain] = painSpotAdvice(inputs([log], fromLog(log)));
    expect(pain.proposal?.changes.length).toBeGreaterThan(0);
    expect(painSpotAdvice(inputs([log], fromLog(log), { respondedIds: new Set([pain.id]) }))).toEqual([]);
  });

  it('muscle soreness, a resolved complaint or a complaint older than 14 days gives nothing', () => {
    const base: InjuryNote = { id: 'inj_k', date: '2027-01-02', bodyPart: 'Knie', severity: 'ernstig' };
    expect(painSpotAdvice(inputs([], [{ ...base, kind: 'spierpijn' }]))).toEqual([]);
    expect(painSpotAdvice(inputs([], [{ ...base, resolvedDate: '2027-01-02' }]))).toEqual([]);
    expect(painSpotAdvice(inputs([], [{ ...base, date: '2026-12-15' }]))).toEqual([]);
  });

  it('INJURY-LEGS gives way for the same complaint', () => {
    const note: InjuryNote = { id: 'inj_k', date: '2027-01-02', bodyPart: 'Knie', severity: 'ernstig' };
    const advice = computeAdvice(inputs([], [note]));
    expect(advice.some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(true);
    expect(advice.some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
  });

  it('after an answer to PAIN-SPOT, INJURY-LEGS does not come back for the same complaint', () => {
    const note: InjuryNote = { id: 'inj_k', date: '2027-01-02', bodyPart: 'Knie', severity: 'ernstig' };
    const first = computeAdvice(inputs([], [note]));
    const pain = first.find((a) => a.ruleId === PAIN_SPOT_RULE)!;
    const after = computeAdvice(inputs([], [note], { respondedIds: new Set([pain.id]) }));
    expect(after.some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(false);
    expect(after.some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
    // When the same complaint gets more severe it has another pain id, so the old answer no longer covers it and
    // INJURY-LEGS comes back.
    const moderate: InjuryNote = { ...note, severity: 'matig' };
    const answeredModerate = computeAdvice(inputs([], [note], { respondedIds: new Set([painProposalId(moderate)]) }));
    expect(answeredModerate.some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(true);
    expect(answeredModerate.some((a) => a.ruleId === 'INJURY-LEGS')).toBe(false);
    // Another complaint on the legs without an answer keeps its own hint.
    const other: InjuryNote = { id: 'inj_e', date: '2027-01-01', bodyPart: 'Enkel', severity: 'licht' };
    const both = computeAdvice(inputs([], [note, other], { respondedIds: new Set([pain.id]) }));
    expect(both.filter((a) => a.ruleId === 'INJURY-LEGS').map((a) => a.id)).toEqual(['injury:inj_e']);
  });

  it('a complaint that got more severe counts from the log with that pain, not from its old date', () => {
    // Matig from a run of 20 days ago, today an 8 at the hill intervals: the same complaint, now Ernstig.
    const old: SessionLog = { ...runLog([{ area: 'Knie', score: 4 }]), id: 'l0', plannedSessionId: undefined, completedDate: '2026-12-13', completedAt: '2026-12-13T10:00:00Z' };
    const [moderate] = complaintsFromLog(old, []).add;
    expect(moderate.date).toBe('2026-12-13');
    const today = runLog([{ area: 'Knie', score: 8 }]);
    const { add, raise } = complaintsFromLog(today, [moderate]);
    expect(add).toEqual([]);
    expect(raise[0]).toMatchObject({ severity: 'ernstig', date: '2026-12-13' });
    const pain = painSpotAdvice(inputs([old, today], raise))[0];
    expect(pain).toBeTruthy();
    // Rest for the coming 2 days: the long run of tomorrow drops out.
    expect(changes(pain)).toEqual(['remove:lr', 'keep:er', 'remove:hs2', 'add:tpl_easy_run']);
    // Without the log it falls back on the date of the complaint: too old, no proposal.
    expect(painSpotAdvice(inputs([], raise))).toEqual([]);
  });

  it('a deleted log leaves no complaint and no proposal behind', () => {
    const log = runLog([{ area: 'Knie', score: 8 }]);
    const notes = fromLog(log);
    expect(painSpotAdvice(inputs([log], notes))).toHaveLength(1);
    const left = notes.filter((n) => !complaintsMadeBy(log.id, notes).includes(n));
    expect(left).toEqual([]);
    expect(computeAdvice(inputs([], left)).some((a) => a.ruleId === PAIN_SPOT_RULE)).toBe(false);
  });

  it('the id of a proposal gives the complaint back, also with a colon in it', () => {
    expect(painNoteIdOf(painProposalId({ id: 'inj:x', severity: 'matig' }))).toBe('inj:x');
    expect(painNoteIdOf('injury:inj_1')).toBeUndefined();
  });
});
