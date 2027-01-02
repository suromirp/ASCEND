import { describe, it, expect } from 'vitest';
import { computeScheduleFit, restDatesOfWeek } from '../planning/scheduleFit';
import { repairWeeks } from './weekRepair';
import { effectiveTimeBudget } from './timeBudget';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import type { DailyTimeBudget, TrainingAvailability, Weekday } from '../../models/goalEngineConfig';

// A training that leaves a double day goes to another free day, and only then to the rest day. The week starts on
// Monday the 28th and Friday is the rest day.
describe('Ontdubbelen: a free day goes before the rest day', () => {
  const { templates, program } = buildDefaultProgramData();
  const MON = '2026-09-28';
  const [, TUE, WED, THU, FRI, SAT, SUN] = ['2026-09-28', '2026-09-29', '2026-09-30', '2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'];
  const s = (id: string, templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession =>
    ({ id, templateId, scheduledDate: date, weekStartDate: MON, status: 'planned', order: 0, ...extra });
  const day = (m: number): DailyTimeBudget => ({ preferredMinutes: m, softFlexMinutes: Math.max(15, Math.round(m * 0.15)) });
  const budget: Partial<Record<Weekday, DailyTimeBudget>> = { mon: day(75), tue: day(90), wed: day(75), thu: day(90), fri: day(120), sat: day(200), sun: day(200) };
  const all: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const availability = (): TrainingAvailability => ({ allowedDays: all, dailyTimeBudget: budget, longSessionDays: [], temporaryExceptions: [], dailyTimeBudgetEnabled: false });
  const fit = (plannedSessions: PlannedSession[], restDay: number | undefined, pairing: 'automatic' | 'never' = 'automatic', restDayForBudget = 5) => computeScheduleFit({
    plannedSessions, templates, sessionLogs: [], program, dailyTimeBudget: effectiveTimeBudget(availability(), restDayForBudget),
    sameDayPairingPreference: pairing, asOf: MON, settingLabel: 'Trainingstijd per dag meetellen', restDay,
  });
  const moveOf = (r: ReturnType<typeof fit>, id: string) => r.proposal.changes.find((c) => c.plannedSessionId === id && c.action === 'move');

  // Saturday has hill sprints and Upper B, Thursday is free, and Friday is a rest day without a row because it was
  // given up.
  const week = [
    s('lowerA', 'tpl_lower_a', MON),
    s('easy', 'tpl_easy_run', TUE),
    s('upperA', 'tpl_upper_a', WED),
    s('hills', 'tpl_hill_intervals', SAT),
    s('upperB', 'tpl_upper_b', SAT, { order: 1 }),
    s('long', 'tpl_long_run', SUN),
  ];

  it('without the rule (restDay unknown) the rest day wins on load: the mistake', () => {
    expect(moveOf(fit(week, undefined), 'upperB')?.toDate).toBe(FRI);
  });

  // The same week with Upper A on Tuesday and the easy run on Wednesday, so Thursday is 48 hours after Upper A.
  const cleanThu = week.map((w) => (w.id === 'upperA' ? { ...w, scheduledDate: TUE } : w.id === 'easy' ? { ...w, scheduledDate: WED } : w));

  it('with the rule Upper B goes to the free Thursday, not to the rest day', () => {
    const r = fit(cleanThu, 5);
    expect(moveOf(r, 'upperB')?.fromDate).toBe(SAT);
    expect(moveOf(r, 'upperB')?.toDate).toBe(THU);
    expect(r.stuck).toEqual([]);
  });

  it('also when the rest day has a left-out rest row (status skipped) it counts as a rest day', () => {
    const withSkipped = [...cleanThu, s('rest', 'tpl_herstel', FRI, { status: 'skipped' })];
    expect(moveOf(fit(withSkipped, undefined), 'upperB')?.toDate).toBe(THU);
    expect(moveOf(fit(withSkipped, 5), 'upperB')?.toDate).toBe(THU);
  });

  it('an ordinary Wandeling does not make a day a rest day, a Herstelwandeling does', () => {
    const byId = new Map(templates.map((t) => [t.id, t]));
    expect([...restDatesOfWeek(MON, undefined, [s('w', 'tpl_walk', THU)], byId)]).toEqual([]);
    expect([...restDatesOfWeek(MON, undefined, [s('r', 'tpl_herstel', THU)], byId)]).toEqual([THU]);
  });

  it('Thursday directly after Upper A on Wednesday breaks a rule: then the clean rest day is the way out', () => {
    // Placing it on Thursday would give Upper B a lock after Akkoord, and then the week check would move Upper A to
    // Monday outside the sheet.
    const r = fit(week, 5);
    expect(moveOf(r, 'upperB')?.toDate).toBe(FRI);
    expect(r.stuck).toEqual([]);
    // The sheet names the rest day and the reason, because the planning is never silent.
    expect(r.proposal.consequences).toContain('Bovenlichaam B gaat naar je lege dag (vr 2 okt): donderdag ligt te dicht op Bovenlichaam A (woensdag) voor dezelfde spieren, je lege dag is de enige dag die past.');
  });

  it('to a free day without a rest day: no sentence about the rest day', () => {
    expect(fit(cleanThu, 5).proposal.consequences).not.toContain('lege dag');
  });

  it('replay I-446: after Akkoord the week check moves nothing anymore (easy run Monday, Upper A Wednesday)', () => {
    const lookout = [
      s('easy', 'tpl_easy_run', MON), s('lowerA', 'tpl_lower_a', TUE), s('upperA', 'tpl_upper_a', WED),
      s('hills', 'tpl_hill_intervals', SAT), s('upperB', 'tpl_upper_b', SAT, { order: 1 }), s('long', 'tpl_long_run', SUN),
    ];
    for (const pairing of ['automatic', 'never'] as const) {
      const r = fit(lookout, 5, pairing);
      expect(moveOf(r, 'upperB')?.toDate).toBe(FRI);
      // Akkoord: a moved row gets the status moved and with it your lock, and the week check runs after it.
      const after = lookout.map((w) => { const c = moveOf(r, w.id); return c?.toDate ? { ...w, scheduledDate: c.toDate, status: 'moved' as const } : w; });
      const repaired = repairWeeks({ sessions: after, logs: [], templates, today: MON, restDay: 5, program, dailyTimeBudget: effectiveTimeBudget(availability(), 5), sameDayPairingPreference: pairing });
      expect(repaired.repairs).toEqual([]);
    }
  });

  it('the rest day stays the way out when there is no other free day (one per day)', () => {
    const thuTaken = [...week, s('thu', 'tpl_easy_run', THU)];
    const r = fit(thuTaken, 5, 'never');
    // Monday to Thursday and Sunday are filled. Only Friday, the rest day, is empty.
    expect(moveOf(r, 'upperB')?.toDate).toBe(FRI);
    expect(r.stuck).toEqual([]);
  });

  it('a week without a free day: nothing moves and it is in stuck, with and without rest day preference', () => {
    const full = [...week, s('thu', 'tpl_easy_run', THU), s('fri', 'tpl_bodyweight', FRI)];
    for (const rest of [5, undefined]) {
      const r = fit(full, rest, 'never');
      expect(moveOf(r, 'upperB')).toBeUndefined();
      expect(r.stuck).toEqual(['Bovenlichaam B']);
      expect(r.proposal.consequences).toContain('geen andere dag vrij');
    }
  });

  it('when a training stays because of the 48 hours, the proposal says that, not "geen andere dag vrij"', () => {
    // Only Thursday is free, a day after Upper A, and there is no rest day.
    const r = fit([...week, s('fri', 'tpl_easy_run', FRI)], undefined, 'never');
    expect(r.stuck).toEqual(['Bovenlichaam B']);
    expect(r.proposal.consequences).toContain('de vrije dagen liggen te dicht op een zware training voor dezelfde spieren');
    expect(r.proposal.consequences).not.toContain('geen andere dag vrij');
  });

  it('with Uit and a week without a free day a double day stays: no shift from double to double', () => {
    const thuTaken = [...week, s('thu', 'tpl_easy_run', THU)];
    const r = fit(thuTaken, 5);
    expect(r.proposal.changes).toEqual([]);
    expect(r.stuck).toEqual([]);
  });

  it('a tempo run on a double Monday goes to the free Thursday, not to the rest day (the two moves of January)', () => {
    const doubleMon = [
      s('tempo', 'tpl_tempo_run', MON, { order: 1 }),
      s('upperA', 'tpl_upper_a', MON),
      s('easy', 'tpl_easy_run', TUE),
      s('intervals', 'tpl_intervals', WED),
      s('upperB', 'tpl_upper_b', SAT),
      s('recovery', 'tpl_recovery_run', SUN),
    ];
    expect(moveOf(fit(doubleMon, undefined), 'tempo')?.toDate).toBe(FRI);
    expect(moveOf(fit(doubleMon, 5), 'tempo')?.toDate).toBe(THU);
  });

  it('withdrawing does not put an ordinary training on the rest day', () => {
    // Upper B belongs on Friday (`defaultDayOfWeek` 5) and stands on Sunday. Friday is the rest day and Saturday is
    // full.
    const late = [s('upperB', 'tpl_upper_b', SUN), s('easyS', 'tpl_easy_run', SAT)];
    // Without a known rest day it is pulled back to Friday. With it, it goes to the Saturday that the run clears.
    expect(moveOf(fit(late, undefined, 'never'), 'upperB')?.toDate).toBe(FRI);
    const withRule = fit(late, 5, 'never').proposal.changes;
    expect(withRule.every((c) => c.toDate !== FRI)).toBe(true);
    expect(withRule.find((c) => c.plannedSessionId === 'upperB')?.toDate).toBe(SAT);
  });

  it('restDatesOfWeek: day of the setting plus every day with a rest row', () => {
    const byId = new Map(templates.map((t) => [t.id, t]));
    expect([...restDatesOfWeek(MON, 5, [], byId)]).toEqual([FRI]);
    expect([...restDatesOfWeek(MON, undefined, [s('r', 'tpl_herstel', THU)], byId)]).toEqual([THU]);
    expect([...restDatesOfWeek(MON, undefined, [], byId)]).toEqual([]);
  });
});
