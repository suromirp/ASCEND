// Both the availability step and "Geen tijd vandaag" pick a later day only when it is open and not next to a test.
// When no day works the session is visibly skipped, and what is fixed stays.
import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { TrainingAvailability } from '../../models/goalEngineConfig';
import { computeForecastReplan } from './adaptiveReplanner';
import { proposeNoTimeToday } from './scheduleProposals';

const { templates } = buildDefaultProgramData();
const ASOF = '2026-09-09';
// A week in the forecast.
const MON = '2026-09-21';
const TUE = '2026-09-22';
const WED = '2026-09-23';
const THU = '2026-09-24';
const FRI = '2026-09-25';
const SAT = '2026-09-26';
const SUN = '2026-09-27';

const row = (id: string, templateId: string, scheduledDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MON, status: 'planned', order: 0 });
const availability = (allowedDays: TrainingAvailability['allowedDays']): TrainingAvailability => ({ allowedDays, dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] });
const weekdays = availability(['mon', 'tue', 'wed', 'thu', 'fri']);

describe('computeForecastReplan: only to an open day', () => {
  it('a system row of a closed Saturday does not go to the closed Sunday, and not next to the test', () => {
    const tempo = row('tempo', 'tpl_tempo_run', SAT);
    const test = row('test', 'tpl_test_run', THU);
    const { proposal } = computeForecastReplan({ plannedSessions: [tempo, test], templates, availability: weekdays, asOf: ASOF });
    const item = proposal.changes.find((c) => c.plannedSessionId === 'tempo');
    expect(item?.action).toBe('move');
    // Sunday is closed, Thursday is the test and Friday is the day after it, so no hard run there.
    expect([SAT, SUN, FRI, THU]).not.toContain(item?.toDate);
    expect([MON, TUE, WED]).toContain(item?.toDate);
    expect(proposal.changes.some((c) => c.plannedSessionId === 'test')).toBe(false);
  });

  it('without a free open day the row lapses visibly: an item and the notice, the test stays', () => {
    const tempo = row('tempo', 'tpl_tempo_run', SAT);
    const full = [MON, TUE, WED, FRI].map((d, i) => row(`vol${i}`, 'tpl_easy_run', d));
    const test = row('test', 'tpl_test_run', THU);
    const result = computeForecastReplan({ plannedSessions: [tempo, test, ...full], templates, availability: weekdays, asOf: ASOF });
    const item = result.proposal.changes.find((c) => c.plannedSessionId === 'tempo');
    expect(item?.action).toBe('remove');
    expect(result.passiveSummary).toMatch(/overgeslagen/);
    expect(result.proposal.changes.map((c) => c.plannedSessionId)).toEqual(['tempo']);
  });

  it('a row on a closed day that would move a fixed row tries the next day', () => {
    // Saturday is closed and Friday holds a row with your lock, so this one goes to another open day.
    const tempo = row('tempo', 'tpl_tempo_run', SAT);
    const mine: PlannedSession = { ...row('mine', 'tpl_easy_run', FRI), lock: { by: 'user', at: '2026-09-01T10:00:00.000Z' } };
    const { proposal } = computeForecastReplan({ plannedSessions: [tempo, mine], templates, availability: weekdays, asOf: ASOF });
    expect(proposal.changes.some((c) => c.plannedSessionId === 'mine')).toBe(false);
    const item = proposal.changes.find((c) => c.plannedSessionId === 'tempo');
    expect([MON, TUE, WED, THU]).toContain(item?.toDate);
  });

  it('a logged row on a closed day stays: lockLevel gets the logs', () => {
    const done = row('done', 'tpl_easy_run', SAT);
    const log: SessionLog = { id: 'l1', plannedSessionId: 'done', templateId: 'tpl_easy_run', type: 'cardio', completedAt: `${SAT}T10:00:00.000Z`, completedDate: SAT, variant: 'full', durationMinutes: 35, source: 'manual' } as SessionLog;
    const without = computeForecastReplan({ plannedSessions: [done], templates, availability: weekdays, asOf: ASOF });
    expect(without.proposal.changes.map((c) => c.plannedSessionId)).toEqual(['done']);
    const withLogs = computeForecastReplan({ plannedSessions: [done], templates, availability: weekdays, asOf: ASOF, logs: [log] });
    expect(withLogs.proposal.changes).toEqual([]);
  });
});

describe('proposeNoTimeToday: a later day must be open', () => {
  const THIS_MON = '2026-09-07';
  const at = (id: string, templateId: string, date: string): PlannedSession => ({ ...row(id, templateId, date), weekStartDate: THIS_MON });

  it('skips a closed day', () => {
    const run = at('run', 'tpl_easy_run', '2026-09-09');
    const [p] = proposeNoTimeToday([run], templates, '2026-09-09', [], null, undefined, undefined, { isOpen: (d) => d !== '2026-09-10' });
    expect(p.changes[0]).toMatchObject({ sessionId: 'run', toDate: '2026-09-11' });
  });

  it('picks no day next to a test if there is another free day, and does not move the test', () => {
    // No time on Wednesday and the test on Thursday: Friday is the day after the test, so Saturday.
    const tempo = at('tempo', 'tpl_tempo_run', '2026-09-09');
    const test = at('test', 'tpl_test_run', '2026-09-10');
    const [p] = proposeNoTimeToday([tempo, test], templates, '2026-09-09');
    expect(p.changes.map((c) => c.sessionId)).toEqual(['tempo']);
    expect(p.changes[0].toDate).toBe('2026-09-12');
  });

  it('only days next to a test left: no fallback to such a day, visibly skip', () => {
    // No time on Friday, the test on Saturday and the day after it on Sunday: no day is left.
    const tempo = at('tempo', 'tpl_tempo_run', '2026-09-11');
    const test = at('test', 'tpl_test_run', '2026-09-12');
    const [p, ...rest] = proposeNoTimeToday([tempo, test], templates, '2026-09-11');
    expect(rest).toEqual([]);
    expect(p.resolved).toBe(false);
    expect(p.changes).toEqual([expect.objectContaining({ sessionId: 'tempo', fromDate: '2026-09-11', toDate: '2026-09-11' })]);
  });

  it('a fixed row on the day itself gets no proposal, not to the day next to the test either', () => {
    const mine: PlannedSession = { ...at('mine', 'tpl_tempo_run', '2026-09-11'), lock: { by: 'user', at: '2026-09-01T10:00:00.000Z' } };
    const test = at('test', 'tpl_test_run', '2026-09-12');
    expect(proposeNoTimeToday([mine, test], templates, '2026-09-11', [], null, undefined, undefined, { stays: (s) => !!s.lock })).toEqual([]);
  });

  it('no open day left: visibly skip', () => {
    const run = at('run', 'tpl_easy_run', '2026-09-11');
    const [p] = proposeNoTimeToday([run], templates, '2026-09-11', [], null, undefined, undefined, { isOpen: () => false });
    expect(p.resolved).toBe(false);
    expect(p.changes[0]).toMatchObject({ fromDate: '2026-09-11', toDate: '2026-09-11' });
    expect(p.reason).toMatch(/overgeslagen/);
  });
});
