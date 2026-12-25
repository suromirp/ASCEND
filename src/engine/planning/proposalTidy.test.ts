import { describe, expect, it } from 'vitest';
import type { PlanChangeProposal } from '../../models/planChange';
import { monthsBefore, proposalsToSummarize, resolveProposalTidyMonths, summarizeProposal, type TidyContext } from './proposalTidy';
import { leftOutOfCount } from '../week/weekLogs';
import { findDuplicateWeeklyLines } from '../history/planLogDedupe';

const NOW = '2026-10-31T08:00:00.000Z';

function proposal(id: string, extra: Partial<PlanChangeProposal> = {}): PlanChangeProposal {
  return {
    id,
    trigger: 'weekly_prescription_computed',
    issue: 'Weekprescriptie bijgewerkt',
    changes: [
      { plannedSessionId: 'ps-oud', action: 'move', fromDate: '2026-05-04', toDate: '2026-05-05', reason: 'Meer tijd op dinsdag', generatedBy: ['engine/weeklyPrescriptionEngine'] },
      { plannedSessionId: 'ps-weg', action: 'remove', fromDate: '2026-05-06', generatedBy: ['engine/weeklyPrescriptionEngine'] },
    ],
    alternatives: [{ label: 'Laten staan', changes: [], consequences: 'Niets verandert' }],
    consequences: 'Twee trainingen anders',
    explanation: 'Een lange uitleg die na een paar maanden niemand meer leest.',
    createdAt: '2026-05-01T07:00:00.000Z',
    resolvedAt: '2026-05-01T07:00:02.000Z',
    resolution: 'accepted',
    ...extra,
  };
}

function ctx(extra: Partial<TidyContext> = {}): TidyContext {
  return {
    plannedSessions: [
      { id: 'ps-oud', scheduledDate: '2026-05-05' },
      { id: 'ps-weg', scheduledDate: '2026-05-06' },
    ],
    leavePeriodIds: [],
    today: '2026-10-31',
    months: 3,
    now: NOW,
    ...extra,
  };
}

describe('monthsBefore', () => {
  it('counts whole months back, across a year boundary and at the end of a month too', () => {
    expect(monthsBefore('2026-10-31', 3)).toBe('2026-07-31');
    expect(monthsBefore('2026-05-31', 3)).toBe('2026-02-28');
    expect(monthsBefore('2026-02-15', 3)).toBe('2025-11-15');
    expect(monthsBefore('2028-05-31', 3)).toBe('2028-02-29');
    expect(monthsBefore('2026-10-31', 12)).toBe('2025-10-31');
  });
});

describe('resolveProposalTidyMonths', () => {
  it('3 months by default, only known choices', () => {
    expect(resolveProposalTidyMonths(undefined)).toBe(3);
    expect(resolveProposalTidyMonths(0)).toBe(0);
    expect(resolveProposalTidyMonths(12)).toBe(12);
    expect(resolveProposalTidyMonths(5)).toBe(3);
    expect(resolveProposalTidyMonths('3')).toBe(3);
  });
});

describe('proposalsToSummarize', () => {
  it('summarises an old, decided proposal and keeps id, date, outcome and title', () => {
    const [s] = proposalsToSummarize([proposal('a')], ctx());
    expect(s).toMatchObject({ id: 'a', issue: 'Weekprescriptie bijgewerkt', createdAt: '2026-05-01T07:00:00.000Z', resolvedAt: '2026-05-01T07:00:02.000Z', resolution: 'accepted', trigger: 'weekly_prescription_computed', summarizedAt: NOW, changeCount: 2 });
    expect(s.alternatives).toEqual([]);
    expect(s.explanation).toBe('');
    // What it took out of the plan stays, without the rest.
    expect(s.changes).toEqual([{ action: 'remove', plannedSessionId: 'ps-weg' }]);
    expect(JSON.stringify(s).length).toBeLessThan(JSON.stringify(proposal('a')).length);
  });

  it('a rejected proposal keeps no changes', () => {
    const [s] = proposalsToSummarize([proposal('a', { resolution: 'rejected' })], ctx());
    expect(s.changes).toEqual([]);
    expect(s.resolution).toBe('rejected');
  });

  it('never an open proposal', () => {
    expect(proposalsToSummarize([proposal('a', { resolution: undefined, resolvedAt: undefined })], ctx())).toEqual([]);
    expect(proposalsToSummarize([proposal('a', { resolvedAt: undefined })], ctx())).toEqual([]);
  });

  it('nothing younger than the limit, and nothing when it is off', () => {
    expect(proposalsToSummarize([proposal('a', { createdAt: '2026-08-15T07:00:00.000Z', resolvedAt: '2026-08-15T07:00:01.000Z' })], ctx())).toEqual([]);
    expect(proposalsToSummarize([proposal('a')], ctx({ months: 0 }))).toEqual([]);
    expect(proposalsToSummarize([proposal('a')], ctx({ months: 6 }))).toEqual([]);
    expect(proposalsToSummarize([proposal('a')], ctx({ months: 12 }))).toEqual([]);
  });

  it('not when a planned training refers to it', () => {
    const sessions = [{ id: 'ps-x', scheduledDate: '2026-05-05', lock: { by: 'proposal' as const, proposalId: 'a', at: NOW } }];
    expect(proposalsToSummarize([proposal('a')], ctx({ plannedSessions: sessions }))).toEqual([]);
  });

  it('not when Terug naar het plan of a training puts back a lock that refers to it', () => {
    const yours = { by: 'user' as const, at: NOW };
    const kindFrom = { templateId: 'tpl_hill_intervals', at: NOW, lock: { by: 'proposal' as const, proposalId: 'a', at: NOW } };
    const sessions = [{ id: 'ps-x', scheduledDate: '2026-05-05', lock: yours, kindFrom }];
    expect(proposalsToSummarize([proposal('a'), proposal('b')], ctx({ plannedSessions: sessions })).map((p) => p.id)).toEqual(['b']);
  });

  it('another kind without a lock from before, or a damaged one, keeps no proposal', () => {
    const plain = { id: 'ps-x', scheduledDate: '2026-05-05', kindFrom: { templateId: 'tpl_hill_intervals', at: NOW } };
    const damaged = { id: 'ps-y', scheduledDate: '2026-05-05', kindFrom: null as never };
    expect(proposalsToSummarize([proposal('a')], ctx({ plannedSessions: [plain, damaged] }))).toHaveLength(1);
  });

  it('not what belongs to an undo', () => {
    const undo = proposal('u', { revertsProposalId: 'a', changes: [], resolution: 'rejected' });
    expect(proposalsToSummarize([proposal('a'), undo], ctx())).toEqual([]);
  });

  it('not when it affected a training that lies after the limit', () => {
    const later = proposal('a', { changes: [{ plannedSessionId: 'ps-later', action: 'remove' }] });
    expect(proposalsToSummarize([later], ctx({ plannedSessions: [{ id: 'ps-later', scheduledDate: '2027-03-01' }] }))).toEqual([]);
    const draft = proposal('b', { changes: [{ action: 'add', newSessionDraft: { templateId: 't', scheduledDate: '2026-09-01', weekStartDate: '2026-08-31' } }] });
    expect(proposalsToSummarize([draft], ctx())).toEqual([]);
  });

  it('not when the free period or trek still exists', () => {
    const leave = proposal('a', { trigger: 'leave_added', leavePeriodId: 'lp-1' });
    expect(proposalsToSummarize([leave], ctx({ leavePeriodIds: ['lp-1'] }))).toEqual([]);
    expect(proposalsToSummarize([leave], ctx())).toHaveLength(1);
  });

  it('running twice gives the same', () => {
    const once = proposalsToSummarize([proposal('a')], ctx());
    expect(proposalsToSummarize(once, ctx())).toEqual([]);
  });

  it('a training that ASCEND removed itself still does not count as missed after summarising', () => {
    const sessions = [{ id: 'ps-weg', scheduledDate: '2026-05-06', status: 'skipped' as const }];
    const before = leftOutOfCount(sessions, [proposal('a')], undefined, '2026-10-31', undefined, { periods: undefined, loggedIds: new Set() });
    const after = leftOutOfCount(sessions, [summarizeProposal(proposal('a'), NOW)], undefined, '2026-10-31', undefined, { periods: undefined, loggedIds: new Set() });
    expect(before('ps-weg')).toBe(true);
    expect(after('ps-weg')).toBe(true);
  });

  it('summarised rules are not merged as duplicates', () => {
    const a = summarizeProposal(proposal('a'), NOW);
    const b = summarizeProposal(proposal('b', { createdAt: '2026-05-02T07:00:00.000Z' }), NOW);
    expect(findDuplicateWeeklyLines([a, b]).removeIds).toEqual([]);
  });
});
