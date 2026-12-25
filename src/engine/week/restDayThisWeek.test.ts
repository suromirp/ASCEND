import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { restDayThisWeek } from './restDayThisWeek';
import { emptyDayText } from './restDayBack';
import { weekConcerns } from './weekConcerns';
import { planWeekFix } from './weekFixProposal';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));

// The fixed rest day is Monday.
const planned = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: '2026-11-02', status: 'planned', order: 0, ...over });
const log = (id: string, templateId: string, date: string, plannedSessionId?: string): SessionLog => ({
  id, templateId, plannedSessionId, type: byId.get(templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

// A full week with the test run on Monday and only Saturday free.
const testOnMonday = (): PlannedSession[] => [
  planned('test', 'tpl_test_run', '2026-11-02'),
  planned('upA', 'tpl_upper_a', '2026-11-03'),
  planned('easy', 'tpl_easy_run', '2026-11-04'),
  planned('legs', 'tpl_lower_a', '2026-11-05'),
  planned('upB', 'tpl_upper_b', '2026-11-06'),
  planned('long', 'tpl_long_run', '2026-11-08'),
];
const input = (over: Partial<Parameters<typeof restDayThisWeek>[0]> = {}) => ({
  anyDay: '2026-11-04', restDay: 1, sessions: testOnMonday(), logs: [] as SessionLog[], templateById: byId, today: '2026-11-04', ...over,
});

describe('Rustdag deze week: the fixed rest day is taken', () => {
  it('chooses the free day when your test run was on your rest day', () => {
    expect(restDayThisWeek(input())).toEqual({ date: '2026-11-07', fixedDay: '2026-11-02', reason: 'je rustdag op maandag is bezet' });
  });

  it('counts a logged training on the rest day as taken too', () => {
    const sessions = testOnMonday().filter((s) => s.id !== 'test');
    expect(restDayThisWeek(input({ sessions, logs: [log('l1', 'tpl_test_run', '2026-11-02')] }))?.date).toBe('2026-11-07');
  });

  it('says nothing when the fixed rest day is free', () => {
    const sessions = testOnMonday().filter((s) => s.id !== 'test');
    expect(restDayThisWeek(input({ sessions }))).toBeNull();
    // A skipped training on Monday is gone, so the day is free.
    expect(restDayThisWeek(input({ sessions: [...sessions, { ...testOnMonday()[0], status: 'skipped' }] }))).toBeNull();
  });

  it('says nothing when the rest of the week is already on another day', () => {
    const sessions = testOnMonday().map((s) => (s.id === 'upB' ? { ...s, templateId: 'tpl_herstel' } : s));
    expect(restDayThisWeek(input({ sessions }))).toBeNull();
  });

  it('gives nothing when no free day is left (then the report REST-DAY speaks)', () => {
    const sessions = [...testOnMonday(), planned('sat', 'tpl_easy_run', '2026-11-07')];
    expect(restDayThisWeek(input({ sessions }))).toBeNull();
  });

  it('takes the first free day, also just before a heavy day when there is no choice', () => {
    // Tuesday and Saturday are free, both before a heavy day (Benen A on Wednesday, the long run on Sunday), so the
    // first.
    const sessions = [
      planned('test', 'tpl_test_run', '2026-11-02'),
      planned('legs', 'tpl_lower_a', '2026-11-04'),
      planned('upA', 'tpl_upper_a', '2026-11-05'),
      planned('easy', 'tpl_easy_run', '2026-11-06'),
      planned('long', 'tpl_long_run', '2026-11-08'),
    ];
    expect(restDayThisWeek(input({ sessions, today: '2026-11-02' }))?.date).toBe('2026-11-03');
    // Without a heavy day after it, the first free day is the answer too.
    const light = sessions.map((s) => (s.id === 'legs' ? { ...s, templateId: 'tpl_upper_b' } : s));
    expect(restDayThisWeek(input({ sessions: light, today: '2026-11-02' }))?.date).toBe('2026-11-03');
  });

  it('skips a day that is just before a heavy day when there is another', () => {
    const sessions = [
      planned('test', 'tpl_test_run', '2026-11-02'),
      planned('upA', 'tpl_upper_a', '2026-11-03'),
      planned('legs', 'tpl_lower_a', '2026-11-05'),
      planned('upB', 'tpl_upper_b', '2026-11-06'),
      planned('easy', 'tpl_easy_run', '2026-11-08'),
    ];
    // Free are Wednesday, before Benen A, and Saturday, before an easy run, so Saturday.
    expect(restDayThisWeek(input({ sessions, today: '2026-11-02' }))?.date).toBe('2026-11-07');
  });

  it('a missed heavy training in the past does not count as a heavy day', () => {
    const sessions = [
      planned('test', 'tpl_test_run', '2026-11-02'),
      planned('legs', 'tpl_lower_a', '2026-11-04'),
      planned('upA', 'tpl_upper_a', '2026-11-05'),
      planned('upB', 'tpl_upper_b', '2026-11-06'),
      planned('easy', 'tpl_easy_run', '2026-11-08'),
    ];
    // Today is Friday: Benen A of Wednesday was missed, so Tuesday is not before a heavy day.
    expect(restDayThisWeek(input({ sessions, today: '2026-11-06' }))?.date).toBe('2026-11-03');
  });

  it('skips a day with a skipped row, a vacation band or a loose walk', () => {
    const sessions = [...testOnMonday(), planned('sat', 'tpl_upper_a', '2026-11-07', { status: 'skipped' })];
    expect(restDayThisWeek(input({ sessions }))).toBeNull();
    const leave: LeavePeriod[] = [{ id: 'v1', kind: 'trek', startDate: '2026-11-07', endDate: '2026-11-07' } as LeavePeriod];
    expect(restDayThisWeek(input({ leave }))).toBeNull();
  });

  it('a vacation day in the week is rest already', () => {
    const sessions = testOnMonday().filter((s) => s.id !== 'upB');
    const leave: LeavePeriod[] = [{ id: 'v1', kind: 'no_training', startDate: '2026-11-06', endDate: '2026-11-06' } as LeavePeriod];
    expect(restDayThisWeek(input({ sessions, leave }))).toBeNull();
  });

  it('without a fixed rest day it says nothing', () => {
    expect(restDayThisWeek(input({ restDay: undefined }))).toBeNull();
  });
});

describe('Week: the empty day that is your rest day this week', () => {
  it('is called Rustdag deze week, with the reason', () => {
    const extra = { logs: [], today: '2026-11-04' };
    expect(emptyDayText('2026-11-07', 1, testOnMonday(), byId, extra)).toEqual({ rest: true, title: 'Rustdag deze week', line: 'je rustdag op maandag is bezet' });
    expect(emptyDayText('2026-11-03', 1, testOnMonday().filter((s) => s.id !== 'upA'), byId, extra)).toMatchObject({ rest: true, title: 'Rustdag deze week' });
  });

  it('another empty day stays Vrij', () => {
    const sessions = testOnMonday().filter((s) => s.id !== 'upA');
    expect(emptyDayText('2026-11-07', 1, sessions, byId, { logs: [], today: '2026-11-04' })).toEqual({ rest: false, title: 'Vrij', line: 'niets gepland' });
  });

  it('without the extra data it stays as it was', () => {
    expect(emptyDayText('2026-11-07', 1, testOnMonday(), byId)).toEqual({ rest: false, title: 'Vrij', line: 'niets gepland' });
  });
});

describe('No free day left: the existing report REST-DAY with a proposal', () => {
  it('your test run on your rest day in a full week: "Deze week heeft geen rustdag." and a proposal with Akkoord', () => {
    const sessions = [...testOnMonday(), planned('sat', 'tpl_easy_run', '2026-11-07', { lock: { by: 'user', at: '2026-10-30T08:00:00Z' } })];
    const check = { sessions, logs: [], templates, today: '2026-11-01', restDay: 1, goalDay: '2027-08-01' };
    expect(restDayThisWeek(input({ sessions, today: '2026-11-01' }))).toBeNull();
    const rest = weekConcerns(check, '2026-11-02').find((c) => c.rule === 'REST-DAY')!;
    expect(rest.headline).toBe('Deze week heeft geen rustdag.');
    const advice = planWeekFix(check, rest, '2026-11-02');
    expect(advice?.ruleId).toBe('WEEK-CHECK');
    // It is a proposal: nothing changes until Akkoord.
    expect(advice?.proposal?.changes.length).toBeGreaterThan(0);
  });
});
