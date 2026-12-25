import { describe, it, expect } from 'vitest';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { computeScheduleFit } from '../planning/scheduleFit';
import { validateWeeks } from './weekValidator';
import { effectiveTimeBudget, planningAvailability, isMinutesOff, countedBudget, timeBudgetOn } from './timeBudget';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import type { DailyTimeBudget, TrainingAvailability, Weekday } from '../../models/goalEngineConfig';

// Counting the training time per day, on or off. Saturday has hill sprints with descending plus Upper B, while Thursday
// is free.
describe('Trainingstijd per dag on or off', () => {
  const { templates, program } = buildDefaultProgramData();
  const byId = new Map(templates.map((t) => [t.id, t]));
  const MON = '2026-09-28';
  const THU = '2026-10-01';
  const SAT = '2026-10-03';
  const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession =>
    ({ id, templateId, scheduledDate: date, weekStartDate: MON, status: 'planned', order: 0, ...extra });
  const day = (m: number): DailyTimeBudget => ({ preferredMinutes: m, softFlexMinutes: Math.max(15, Math.round(m * 0.15)) });
  const budget: Partial<Record<Weekday, DailyTimeBudget>> = { mon: day(75), tue: day(90), wed: day(75), thu: day(90), fri: day(120), sat: day(200), sun: day(200) };
  const all: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const availability = (extra: Partial<TrainingAvailability> = {}): TrainingAvailability =>
    ({ allowedDays: all, dailyTimeBudget: budget, longSessionDays: [], temporaryExceptions: [], ...extra });
  const off = (extra: Partial<TrainingAvailability> = {}) => effectiveTimeBudget(availability({ dailyTimeBudgetEnabled: false, ...extra }), 1);
  const upperB = byId.get('tpl_upper_b')!;

  // Saturday already has the hill sprints, and the rest of the week is filled except Thursday.
  const weekWithThursdayFree = [
    s('herstel', 'tpl_herstel', MON),
    s('lowerA', 'tpl_lower_a', '2026-09-29'),
    s('easy', 'tpl_easy_run', '2026-09-30'),
    s('upperA', 'tpl_upper_a', '2026-10-02'),
    s('hills', 'tpl_hill_intervals', SAT),
    s('long', 'tpl_long_run', '2026-10-04'),
  ];
  const weekFull = [...weekWithThursdayFree, s('tue2', 'tpl_easy_run', THU)];

  it('Aan passes the budget on unchanged (golden A and C do not move)', () => {
    const a = availability();
    expect(effectiveTimeBudget(a, 1)).toBe(a.dailyTimeBudget);
    expect(planningAvailability(a, 1)).toBe(a);
    expect(timeBudgetOn(a)).toBe(true);
    expect(timeBudgetOn({ dailyTimeBudgetEnabled: true })).toBe(true);
    expect(timeBudgetOn({ dailyTimeBudgetEnabled: false })).toBe(false);
  });

  it('Aan: two trainings on Saturday stay possible when the minutes fit, also with Thursday free', () => {
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, budget, 'automatic')).toBe(true);
  });

  it('Uit: an empty day is allowed, with Saturday added not as long as Thursday is free', () => {
    const b = off();
    expect(isMinutesOff(b.sat)).toBe(true);
    expect(dayHasRoomFor(THU, upperB, weekWithThursdayFree, byId, program, b, 'automatic')).toBe(true);
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, b, 'automatic')).toBe(false);
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, b, 'always')).toBe(false);
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, b, 'only_if_useful')).toBe(false);
  });

  it('Uit: without another free allowed day a second training is allowed, never a third', () => {
    const b = off();
    expect(dayHasRoomFor(SAT, upperB, weekFull, byId, program, b, 'automatic')).toBe(true);
    const three = [...weekFull, s('x', 'tpl_easy_run', SAT)];
    expect(dayHasRoomFor(SAT, upperB, three, byId, program, b, 'automatic')).toBe(false);
  });

  it('Uit with a day that is not allowed: that day does not count as a free day and stays closed', () => {
    const b = off({ allowedDays: all.filter((d) => d !== 'thu') });
    expect(b.thu).toBeUndefined();
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, b, 'automatic')).toBe(true);
    // The closed day itself gets no mark: one training a day, as without a budget.
    expect(dayHasRoomFor(THU, upperB, [s('o', 'tpl_easy_run', THU)], byId, program, b, 'automatic')).toBe(false);
  });

  it('Uit: the rest day is no way out, or a second training could never come', () => {
    const b = off();
    expect(b.mon).toBeUndefined();
    const noRestSession = weekFull.filter((x) => x.id !== 'herstel');
    expect(dayHasRoomFor(SAT, upperB, noRestSession, byId, program, b, 'automatic')).toBe(true);
  });

  it('Uit: a free day that is already past does not count as a way out', () => {
    const b = off();
    // Monday is the rest day, and Tuesday is empty and past, which only `asOf` tells.
    const tue = weekFull.filter((x) => x.id !== 'lowerA');
    expect(dayHasRoomFor(SAT, upperB, tue, byId, program, b, 'automatic')).toBe(false);
    expect(dayHasRoomFor(SAT, upperB, tue, byId, program, b, 'automatic', '2026-09-30')).toBe(true);
  });

  it('Nooit stays one per day, also with Uit', () => {
    expect(dayHasRoomFor(SAT, upperB, weekFull, byId, program, off(), 'never')).toBe(false);
  });

  it('countedBudget sees an Uit day as no budget', () => {
    expect(countedBudget(off(), 'sat')).toBeUndefined();
    expect(countedBudget(budget, 'sat')).toEqual(budget.sat);
  });

  it('Aan, Uit, Aan: the budget does not get lost', () => {
    const a = availability();
    const after = { ...a, dailyTimeBudgetEnabled: false };
    expect(effectiveTimeBudget(after, 1)).not.toBe(a.dailyTimeBudget);
    expect(after.dailyTimeBudget).toEqual(budget);
    const back = { ...after, dailyTimeBudgetEnabled: true };
    expect(effectiveTimeBudget(back, 1)).toEqual(budget);
  });

  it('the planning no longer looks at the minutes with Uit: a proposal empties Saturday to Thursday', () => {
    // An easy run on Friday instead of Upper A, because otherwise Thursday is a day before Upper A and does not keep
    // the 48 hours of the week check.
    const thuClean = weekWithThursdayFree.map((x) => (x.id === 'upperA' ? { ...x, templateId: 'tpl_easy_run' } : x));
    const fit = (b: Partial<Record<Weekday, DailyTimeBudget>>, week = thuClean) => computeScheduleFit({
      plannedSessions: [...week, s('upperB', 'tpl_upper_b', SAT)], templates, sessionLogs: [], program, dailyTimeBudget: b, sameDayPairingPreference: 'automatic', asOf: MON, settingLabel: 'Trainingstijd per dag meetellen',
    }).proposal;
    const timeOff = fit(off());
    const moved = timeOff.changes.filter((c) => c.action === 'move');
    expect(moved.some((c) => c.fromDate === SAT)).toBe(true);
    expect(moved.every((c) => c.toDate !== SAT)).toBe(true);
    // With the setting on, Saturday stays as it was, because another training still fits.
    expect(fit(budget, weekWithThursdayFree).changes.every((c) => c.fromDate !== SAT)).toBe(true);
    // With Upper A on Friday, Thursday is no candidate: Upper B does not come a day before Upper A.
    expect(fit(off(), weekWithThursdayFree).changes.some((c) => c.plannedSessionId === 'upperB' && c.toDate === THU)).toBe(false);
  });

  it('Uit with asOf: an empty Monday earlier in the week (past) does not stop a second training', () => {
    const b = off({ allowedDays: all.filter((d) => d !== 'mon') });
    // Today is Thursday. Tuesday and Wednesday are past and empty, and Friday and Sunday are filled.
    const week = [s('thu', 'tpl_easy_run', THU), s('fri', 'tpl_upper_a', '2026-10-02'), s('sat', 'tpl_hill_intervals', SAT), s('sun', 'tpl_long_run', '2026-10-04')];
    expect(dayHasRoomFor(SAT, upperB, week, byId, program, b, 'automatic')).toBe(false);
    expect(dayHasRoomFor(SAT, upperB, week, byId, program, b, 'automatic', THU)).toBe(true);
  });

  it('weekValidator reports a third training on a day with Uit, as dayHasRoomFor refuses it', () => {
    const three = [s('a', 'tpl_easy_run', SAT), s('b', 'tpl_upper_b', SAT), s('c', 'tpl_hill_intervals', SAT)];
    expect(dayHasRoomFor(SAT, upperB, three.slice(0, 2), byId, program, off(), 'automatic')).toBe(false);
    const findings = validateWeeks({ sessions: three, templates, logs: [], program, dailyTimeBudget: off(), sameDayPairingPreference: 'automatic', today: MON } as never);
    expect(findings.some((f) => f.rule === 'DAY-FULL')).toBe(true);
  });
});
