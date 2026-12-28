import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { DailyTimeBudget, Weekday } from '../../models/goalEngineConfig';
import type { PlannedSession } from '../../models/training';
import { weekConcerns } from './weekConcerns';
import { planWeekFix } from './weekFixProposal';
import { repairWeeks } from './weekRepair';

const { templates, program: made } = buildDefaultProgramData();
const program = { ...made, startDate: '2026-09-07' };
const MONDAY = '2026-10-05';
const row = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: MONDAY, status: 'planned', order: 0, ...extra });
const time = (minutes: number): DailyTimeBudget => ({ preferredMinutes: minutes, softFlexMinutes: 0 });
const days = (tue: number, thu: number): Partial<Record<Weekday, DailyTimeBudget>> => ({ mon: time(150), tue: time(tue), wed: time(45), thu: time(thu), fri: time(45), sat: time(45), sun: time(45) });
const check = (sessions: PlannedSession[], dailyTimeBudget: Partial<Record<Weekday, DailyTimeBudget>>) => ({ sessions, logs: [], templates, today: MONDAY, program, restDay: 1, dailyTimeBudget });
const long = (extra: Partial<PlannedSession> = {}) => row('long', 'tpl_long_run', MONDAY, { plannedMinutes: 90, ...extra });

describe('a long run that has to move', () => {
  it('goes to the nearest day with the time for it', () => {
    expect(repairWeeks(check([long()], days(45, 120))).repairs).toMatchObject([{ sessionId: 'long', to: '2026-10-08' }]);
    expect(repairWeeks(check([long()], days(120, 120))).repairs).toMatchObject([{ sessionId: 'long', to: '2026-10-06' }]);
    // No day has the time: then the nearest, because the rest day stays free.
    expect(repairWeeks(check([long()], days(45, 45))).repairs).toMatchObject([{ sessionId: 'long', to: '2026-10-06' }]);
  });

  it('never joins another training on a day without a set time while an empty day helps', () => {
    const { sat: _sat, sun: _sun, ...weekdays } = days(60, 60);
    const plan = [long(), row('upper', 'tpl_upper_a', '2026-10-10')];
    expect(repairWeeks(check(plan, weekdays)).repairs).toMatchObject([{ sessionId: 'long', to: '2026-10-11' }]);
  });

  it('and so does the proposal for one you put there yourself', () => {
    const yours = { lock: { by: 'user' as const, at: MONDAY } };
    const input = { ...check([row('legs', 'tpl_lower_a', MONDAY, yours), long({ ...yours, scheduledDate: '2026-10-06' })], { ...days(120, 45), fri: time(120) }), restDay: 7 };
    const concern = weekConcerns(input, MONDAY).find((c) => c.rule === 'LEG-SPACING')!;
    const moves = planWeekFix(input, concern, MONDAY)?.proposal?.changes.filter((c) => c.action === 'move');
    expect(moves).toMatchObject([{ plannedSessionId: 'long', toDate: '2026-10-09' }]);
  });
});
