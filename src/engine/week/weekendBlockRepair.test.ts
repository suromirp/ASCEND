import { describe, it, expect, afterEach } from 'vitest';
import { setWeekendBlock } from '../planning/scheduler';
import type { CheckInput } from './weekValidator';
import { repairWeeks } from './weekRepair';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';

// With the weekend block off, the hills look for another day. When that fails, the long run keeps its day and the
// finding stays for Week.

const { templates } = buildDefaultProgramData();
const MONDAY = '2026-10-19';
const SAT = addDays(MONDAY, 5);
const SUN = addDays(MONDAY, 6);
const row = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: MONDAY, status: 'planned', order: 0, ...extra });
const input = (sessions: PlannedSession[], extra: Partial<CheckInput> = {}): CheckInput => ({ sessions, logs: [], templates, today: MONDAY, restDay: 3, goalDay: '2027-08-01', ...extra });
const longRun = (r: ReturnType<typeof repairWeeks>) => r.sessions.find((s) => s.id === 'zo-long');

const day = { preferredMinutes: 240, softFlexMinutes: 30 };
const roomy = { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day };

afterEach(() => setWeekendBlock(true));

describe('weekend block off: the long endurance run keeps its day', () => {
  const open = [row('ma', 'tpl_upper_a', MONDAY), row('wo', 'tpl_easy_run', addDays(MONDAY, 2)), row('za-hills', 'tpl_hill_intervals', SAT), row('zo-long', 'tpl_long_run', SUN)];

  it('with a free day the hills move, the long endurance run stays', () => {
    setWeekendBlock(false);
    const r = repairWeeks(input(open));
    expect(longRun(r)!.scheduledDate).toBe(SUN);
    expect(r.sessions.find((s) => s.id === 'za-hills')!.scheduledDate).not.toBe(SAT);
  });

  it('fixed hills: nothing moves, Week reports it', () => {
    setWeekendBlock(false);
    const pinned = open.map((s) => (s.id === 'za-hills' ? { ...s, lock: { by: 'user' as const, at: '' } } : s));
    const r = repairWeeks(input(pinned));
    expect(longRun(r)!.scheduledDate).toBe(SUN);
    expect(r.sessions.find((s) => s.id === 'za-hills')!.scheduledDate).toBe(SAT);
    expect(r.remaining.some((f) => f.rule === 'LEG-SPACING' && f.sessionIds.includes('zo-long'))).toBe(true);
  });

  it('logged hills: the long endurance run stays on Sunday', () => {
    setWeekendBlock(false);
    const logs: SessionLog[] = [{ id: 'l-hills', plannedSessionId: 'za-hills', templateId: 'tpl_hill_intervals', type: 'cardio', completedDate: SAT, completedAt: '', variant: 'full', durationMinutes: 35, source: 'manual' }];
    // The hills already have a log, so they never move.
    const r = repairWeeks(input(open, { logs, today: addDays(MONDAY, 1), dailyTimeBudget: roomy }));
    expect(longRun(r)!.scheduledDate).toBe(SUN);
    expect(r.repairs.filter((x) => x.sessionId === 'zo-long')).toEqual([]);
  });

  it('a full working week: the long endurance run stays on Sunday (regression)', () => {
    setWeekendBlock(false);
    const full = [
      row('ma', 'tpl_upper_a', MONDAY), row('di', 'tpl_easy_run', addDays(MONDAY, 1)), row('wo', 'tpl_upper_b', addDays(MONDAY, 2)),
      row('do', 'tpl_herstel', addDays(MONDAY, 3)), row('vr', 'tpl_easy_run', addDays(MONDAY, 4)),
      row('za-hills', 'tpl_hill_intervals', SAT), row('zo-long', 'tpl_long_run', SUN),
    ];
    // The long run stays here in any case. Whether the hills can go somewhere depends on the other rules: `relocate`
    // checks the room (`hasRoom`) only for a holiday, free days or a trek.
    const r = repairWeeks(input(full));
    expect(longRun(r)!.scheduledDate).toBe(SUN);
    expect(r.repairs.filter((x) => x.sessionId === 'zo-long')).toEqual([]);
  });
});
