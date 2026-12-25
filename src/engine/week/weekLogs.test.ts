import { describe, it, expect } from 'vitest';
import { looseLogsOfWeek, weekDoneMinutes, weekLogsOf } from './weekLogs';
import { buildWeekReview } from './weekReview';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const program: Program = { id: 'p', name: 'P', startDate: '2026-09-28', phases: [{ id: 'phase_1', name: 'BASISFASE', order: 1, weekCount: 4 }, { id: 'phase_2', name: 'OPBOUW', order: 2, weekCount: 4 }] };
// A Monday.
const W = '2026-10-05';
const ps = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: W, status: 'planned', order: 0, ...extra });
let n = 0;
const log = (templateId: string, date: string, minutes: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: byId.get(templateId)!.type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual', ...extra,
});

const week = [
  ps('rest', 'tpl_herstel', '2026-10-05'), ps('ua', 'tpl_upper_a', '2026-10-06'), ps('er', 'tpl_easy_run', '2026-10-08'), ps('lr', 'tpl_long_run', '2026-10-11'),
];

describe('weekLogsOf: what was done in a week', () => {
  it('counts on the day of doing, with or without a plan, and no rest day', () => {
    const logs = [
      log('tpl_upper_a', '2026-10-06', 50, { plannedSessionId: 'ua' }),
      // Loose.
      log('tpl_easy_run', '2026-10-07', 40),
      // A rest day does not count.
      log('tpl_herstel', '2026-10-05', 30),
      // The week before.
      log('tpl_easy_run', '2026-10-04', 20),
      // The next week.
      log('tpl_easy_run', '2026-10-12', 20),
    ];
    expect(weekLogsOf(logs, byId, W).map((l) => l.completedDate)).toEqual(['2026-10-06', '2026-10-07']);
    expect(weekDoneMinutes(logs, byId, W)).toBe(90);
  });
});

describe('looseLogsOfWeek: logs without a planned session on Week', () => {
  it('takes a log without plannedSessionId, and one whose plan no longer exists', () => {
    const own = log('tpl_upper_a', '2026-10-06', 50, { plannedSessionId: 'ua' });
    const loose = log('tpl_easy_run', '2026-10-09', 45);
    const orphan = log('tpl_easy_run', '2026-10-07', 30, { plannedSessionId: 'weg' });
    expect(looseLogsOfWeek([own, loose, orphan], week, W)).toEqual([orphan, loose]);
  });

  it('only those of this week, in order of day and time', () => {
    const a = log('tpl_easy_run', '2026-10-08', 30, { completedAt: '2026-10-08T18:00:00Z' });
    const b = log('tpl_easy_run', '2026-10-08', 30, { completedAt: '2026-10-08T07:00:00Z' });
    const other = log('tpl_easy_run', '2026-10-13', 30);
    expect(looseLogsOfWeek([a, other, b], week, W)).toEqual([b, a]);
  });

  it('a done planned session in another week is not loose', () => {
    const next = ps('volgende', 'tpl_upper_b', '2026-10-12', { weekStartDate: '2026-10-12' });
    const doneEarly = log('tpl_upper_b', '2026-10-11', 40, { plannedSessionId: 'volgende' });
    expect(looseLogsOfWeek([doneEarly], [...week, next], W)).toEqual([]);
  });

  it('a rest day without a plan is included too: it was done, even if it does not count', () => {
    const walk = log('tpl_herstel', '2026-10-10', 35);
    expect(looseLogsOfWeek([walk], week, W)).toEqual([walk]);
    expect(weekDoneMinutes([walk], byId, W)).toBe(0);
  });
});

describe('weekTime: the time at the top of Week', () => {
  it('a done session counts with its real duration, a loose session counts too', () => {
    expect(weekDoneMinutes([log('tpl_easy_run', '2026-10-05', 33, { plannedSessionId: 'r' })], byId, W)).toBe(33);
    expect(weekDoneMinutes([log('tpl_easy_run', '2026-10-07', 45)], byId, W)).toBe(45);
  });

  it('the done time is the same as in the week review, also with a loose session', () => {
    const logs = [
      log('tpl_upper_a', '2026-10-06', 52, { plannedSessionId: 'ua' }),
      log('tpl_easy_run', '2026-10-08', 31, { plannedSessionId: 'er' }),
      // Loose, for example an activity from Garmin.
      log('tpl_easy_run', '2026-10-09', 47),
      // A rest day does not count.
      log('tpl_herstel', '2026-10-05', 25),
    ];
    const review = buildWeekReview({ weekStart: W, plannedSessions: week, logs, templates, program, planChangeLog: [], asOf: '2026-10-12' })!;
    expect(review.minutes).toBe(52 + 31 + 47);
    expect(weekDoneMinutes(logs, byId, W)).toBe(review.minutes);
  });
});
