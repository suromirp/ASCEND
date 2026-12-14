import { describe, it, expect } from 'vitest';
import { dayHasRoomFor } from './scheduler';
import { computeScheduleFit } from './scheduleFit';
import { validateWeeks } from './weekValidator';
import { effectiveTimeBudget, planningAvailability, isMinutesOff, countedBudget, timeBudgetOn } from './timeBudget';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession } from '../models/training';
import type { DailyTimeBudget, TrainingAvailability, Weekday } from '../models/goalEngineConfig';

// I-442: Trainingstijd per dag meetellen aan of uit. De nagemaakte week is de aanleiding: op zaterdag
// Heuvelsprints en afdalen plus Upper B, terwijl donderdag vrij is.
describe('Trainingstijd per dag aan of uit', () => {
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

  // Zaterdag heeft al Heuvelsprints; de rest van de week is gevuld behalve donderdag.
  const weekWithThursdayFree = [
    s('herstel', 'tpl_herstel', MON),
    s('lowerA', 'tpl_lower_a', '2026-09-29'),
    s('easy', 'tpl_easy_run', '2026-09-30'),
    s('upperA', 'tpl_upper_a', '2026-10-02'),
    s('hills', 'tpl_hill_intervals', SAT),
    s('long', 'tpl_long_run', '2026-10-04'),
  ];
  const weekFull = [...weekWithThursdayFree, s('tue2', 'tpl_easy_run', THU)];

  it('Aan geeft het budget ongewijzigd door (golden A en C bewegen niet)', () => {
    const a = availability();
    expect(effectiveTimeBudget(a, 1)).toBe(a.dailyTimeBudget);
    expect(planningAvailability(a, 1)).toBe(a);
    expect(timeBudgetOn(a)).toBe(true);
    expect(timeBudgetOn({ dailyTimeBudgetEnabled: true })).toBe(true);
    expect(timeBudgetOn({ dailyTimeBudgetEnabled: false })).toBe(false);
  });

  it('Aan: twee trainingen op zaterdag blijven mogen als de minuten passen, ook met donderdag vrij', () => {
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, budget, 'automatic')).toBe(true);
  });

  it('Uit: een lege dag mag, met zaterdag erbij niet zolang donderdag vrij is', () => {
    const b = off();
    expect(isMinutesOff(b.sat)).toBe(true);
    expect(dayHasRoomFor(THU, upperB, weekWithThursdayFree, byId, program, b, 'automatic')).toBe(true);
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, b, 'automatic')).toBe(false);
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, b, 'always')).toBe(false);
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, b, 'only_if_useful')).toBe(false);
  });

  it('Uit: zonder andere vrije toegestane dag mag een tweede training, nooit een derde', () => {
    const b = off();
    expect(dayHasRoomFor(SAT, upperB, weekFull, byId, program, b, 'automatic')).toBe(true);
    const three = [...weekFull, s('x', 'tpl_easy_run', SAT)];
    expect(dayHasRoomFor(SAT, upperB, three, byId, program, b, 'automatic')).toBe(false);
  });

  it('Uit met een niet toegestane dag: die dag telt niet als vrije dag en blijft gesloten', () => {
    const b = off({ allowedDays: all.filter((d) => d !== 'thu') });
    expect(b.thu).toBeUndefined();
    expect(dayHasRoomFor(SAT, upperB, weekWithThursdayFree, byId, program, b, 'automatic')).toBe(true);
    // De gesloten dag zelf krijgt geen teken: één training per dag, zoals zonder budget.
    expect(dayHasRoomFor(THU, upperB, [s('o', 'tpl_easy_run', THU)], byId, program, b, 'automatic')).toBe(false);
  });

  it('Uit: de rustdag is geen uitweg, anders kon er nooit een tweede training komen', () => {
    const b = off();
    expect(b.mon).toBeUndefined();
    const noRestSession = weekFull.filter((x) => x.id !== 'herstel');
    expect(dayHasRoomFor(SAT, upperB, noRestSession, byId, program, b, 'automatic')).toBe(true);
  });

  it('Uit: een vrije dag die al voorbij is telt niet als uitweg', () => {
    const b = off();
    // Maandag is rustdag, dinsdag is leeg en voorbij: alleen met asOf weten we dat.
    const tue = weekFull.filter((x) => x.id !== 'lowerA');
    expect(dayHasRoomFor(SAT, upperB, tue, byId, program, b, 'automatic')).toBe(false);
    expect(dayHasRoomFor(SAT, upperB, tue, byId, program, b, 'automatic', '2026-09-30')).toBe(true);
  });

  it('Nooit blijft één per dag, ook bij Uit', () => {
    expect(dayHasRoomFor(SAT, upperB, weekFull, byId, program, off(), 'never')).toBe(false);
  });

  it('countedBudget ziet een Uit-dag als geen budget', () => {
    expect(countedBudget(off(), 'sat')).toBeUndefined();
    expect(countedBudget(budget, 'sat')).toEqual(budget.sat);
  });

  it('Aan, Uit, Aan: het budget gaat niet verloren', () => {
    const a = availability();
    const after = { ...a, dailyTimeBudgetEnabled: false };
    expect(effectiveTimeBudget(after, 1)).not.toBe(a.dailyTimeBudget);
    expect(after.dailyTimeBudget).toEqual(budget);
    const back = { ...after, dailyTimeBudgetEnabled: true };
    expect(effectiveTimeBudget(back, 1)).toEqual(budget);
  });

  it('de planning kijkt bij Uit niet meer naar de minuten: een voorstel haalt zaterdag leeg naar donderdag', () => {
    // Vrijdag een rustige loop in plaats van Upper A: donderdag ligt anders een dag voor Upper A, en dat houdt de
    // 48 uur van de weekcontrole niet (I-446, test hieronder).
    const thuClean = weekWithThursdayFree.map((x) => (x.id === 'upperA' ? { ...x, templateId: 'tpl_easy_run' } : x));
    const fit = (b: Partial<Record<Weekday, DailyTimeBudget>>, week = thuClean) => computeScheduleFit({
      plannedSessions: [...week, s('upperB', 'tpl_upper_b', SAT)], templates, sessionLogs: [], program, dailyTimeBudget: b, sameDayPairingPreference: 'automatic', asOf: MON, settingLabel: 'Trainingstijd per dag meetellen',
    }).proposal;
    const uit = fit(off());
    const moved = uit.changes.filter((c) => c.action === 'move');
    expect(moved.some((c) => c.fromDate === SAT)).toBe(true);
    expect(moved.every((c) => c.toDate !== SAT)).toBe(true);
    // Bij Aan blijft zaterdag zoals het was: er past nog een training bij.
    expect(fit(budget, weekWithThursdayFree).changes.every((c) => c.fromDate !== SAT)).toBe(true);
    // Met Upper A op vrijdag is donderdag geen kandidaat: Upper B komt niet een dag voor Upper A (I-446).
    expect(fit(off(), weekWithThursdayFree).changes.some((c) => c.plannedSessionId === 'upperB' && c.toDate === THU)).toBe(false);
  });

  it('Uit met asOf: een lege maandag eerder in de week (voorbij) houdt een tweede training niet tegen', () => {
    const b = off({ allowedDays: all.filter((d) => d !== 'mon') });
    // Vandaag is donderdag; dinsdag en woensdag zijn voorbij en leeg, vrijdag is gevuld, zondag ook.
    const week = [s('thu', 'tpl_easy_run', THU), s('fri', 'tpl_upper_a', '2026-10-02'), s('sat', 'tpl_hill_intervals', SAT), s('sun', 'tpl_long_run', '2026-10-04')];
    expect(dayHasRoomFor(SAT, upperB, week, byId, program, b, 'automatic')).toBe(false);
    expect(dayHasRoomFor(SAT, upperB, week, byId, program, b, 'automatic', THU)).toBe(true);
  });

  it('weekValidator meldt bij Uit een derde training op een dag, zoals dayHasRoomFor die weigert', () => {
    const three = [s('a', 'tpl_easy_run', SAT), s('b', 'tpl_upper_b', SAT), s('c', 'tpl_hill_intervals', SAT)];
    expect(dayHasRoomFor(SAT, upperB, three.slice(0, 2), byId, program, off(), 'automatic')).toBe(false);
    const findings = validateWeeks({ sessions: three, templates, logs: [], program, dailyTimeBudget: off(), sameDayPairingPreference: 'automatic', today: MON } as never);
    expect(findings.some((f) => f.rule === 'DAY-FULL')).toBe(true);
  });
});
