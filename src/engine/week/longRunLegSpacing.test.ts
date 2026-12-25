import { describe, it, expect, afterEach } from 'vitest';
import { findHeavyConflicts, isLongRunThenLegsAllowed, legSpacingDays, respectsHeavySpacing, setLongRunThenLegs, withLongRunThenLegs } from '../planning/scheduler';
import { validateWeeks, type CheckInput } from './weekValidator';
import { repairWeeks } from './weekRepair';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays } from '../../utils/dates';

// 48 hours between heavy leg strength and the long run, in both orders.

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const t = (id: string) => byId.get(id)!;
const ps = (templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({ id: `p-${templateId}-${date}`, templateId, scheduledDate: date, weekStartDate: '2026-10-12', status: 'planned', order: 0, ...extra });
// the 12th is a Monday, so the 17th and 18th are the weekend.
const fits = (templateId: string, date: string, others: PlannedSession[], logs: SessionLog[] = []) => respectsHeavySpacing(date, t(templateId), others, byId, logs);
const log = (session: PlannedSession, rpe: number): SessionLog => ({ id: `l-${session.id}`, plannedSessionId: session.id, templateId: session.templateId, type: 'cardio', completedDate: session.scheduledDate, completedAt: '', variant: 'full', durationMinutes: 90, source: 'manual', rpe });

afterEach(() => setLongRunThenLegs(false));

describe('heavy leg strength and the long run: 48 hours', () => {
  it('long run first: Benen A the day after clashes, two days after is allowed', () => {
    const long = [ps('tpl_long_run', '2026-10-18')];
    expect(fits('tpl_lower_a', '2026-10-19', long)).toBe(false);
    expect(fits('tpl_lower_a', '2026-10-20', long)).toBe(true);
  });

  it('Benen A first: the long run the day after clashes, two days after is allowed', () => {
    const legs = [ps('tpl_lower_a', '2026-10-16')];
    expect(fits('tpl_long_run', '2026-10-17', legs)).toBe(false);
    expect(fits('tpl_long_run', '2026-10-18', legs)).toBe(true);
  });

  it('seen from the other side too: placing the long run next to Benen A', () => {
    expect(fits('tpl_long_run', '2026-10-18', [ps('tpl_lower_a', '2026-10-19')])).toBe(false);
    expect(fits('tpl_lower_a', '2026-10-17', [ps('tpl_long_run', '2026-10-18')])).toBe(false);
  });

  it('legSpacingDays gives 1 in both orders', () => {
    expect(legSpacingDays(t('tpl_long_run'), t('tpl_lower_a'))).toBe(1);
    expect(legSpacingDays(t('tpl_lower_a'), t('tpl_long_run'))).toBe(1);
    expect(legSpacingDays(t('tpl_long_run'), t('tpl_lower_b'))).toBe(1);
  });
});

describe('what stays as it was', () => {
  it('the weekend block: hills Saturday, long run Sunday, only in that order', () => {
    expect(fits('tpl_long_run', '2026-10-18', [ps('tpl_hill_intervals', '2026-10-17')])).toBe(true);
    expect(fits('tpl_hill_intervals', '2026-10-17', [ps('tpl_long_run', '2026-10-18')])).toBe(true);
    // The other way round, the long run on Saturday and hills on Sunday, is two heavy leg days in a row.
    expect(fits('tpl_hill_intervals', '2026-10-18', [ps('tpl_long_run', '2026-10-17')])).toBe(false);
  });

  it('72 hours after a mountain trek, also for the long run', () => {
    const hike = [ps('tpl_mountain_hike', '2026-10-12')];
    expect(fits('tpl_lower_a', '2026-10-14', hike)).toBe(false);
    expect(fits('tpl_lower_a', '2026-10-15', hike)).toBe(true);
    expect(legSpacingDays(t('tpl_mountain_hike'), t('tpl_long_run'))).toBe(2);
  });

  it('48 hours between hills with descending and strength, and between two strength days for the legs', () => {
    expect(fits('tpl_lower_a', '2026-10-13', [ps('tpl_hills_descent', '2026-10-12')])).toBe(false);
    expect(fits('tpl_lower_a', '2026-10-14', [ps('tpl_hills_descent', '2026-10-12')])).toBe(true);
    expect(fits('tpl_lower_b', '2026-10-13', [ps('tpl_lower_a', '2026-10-12')])).toBe(false);
    expect(fits('tpl_lower_b', '2026-10-14', [ps('tpl_lower_a', '2026-10-12')])).toBe(true);
  });

  it('a logged RPE of 9 on the long run makes it 72 hours', () => {
    const long = ps('tpl_long_run', '2026-10-18');
    expect(fits('tpl_lower_a', '2026-10-20', [long], [log(long, 9)])).toBe(false);
    expect(fits('tpl_lower_a', '2026-10-21', [long], [log(long, 9)])).toBe(true);
    expect(fits('tpl_lower_a', '2026-10-20', [long], [log(long, 7)])).toBe(true);
  });
});

describe('setting: Beenkracht de dag na de lange duurloop', () => {
  it('is off by default', () => {
    expect(isLongRunThenLegsAllowed()).toBe(false);
  });

  it('on: long run Sunday, Benen A Monday is allowed', () => {
    setLongRunThenLegs(true);
    expect(fits('tpl_lower_a', '2026-10-19', [ps('tpl_long_run', '2026-10-18')])).toBe(true);
    expect(legSpacingDays(t('tpl_long_run'), t('tpl_lower_a'))).toBe(0);
  });

  it('on: the other order stays 48 hours', () => {
    setLongRunThenLegs(true);
    expect(fits('tpl_long_run', '2026-10-17', [ps('tpl_lower_a', '2026-10-16')])).toBe(false);
    expect(fits('tpl_lower_a', '2026-10-17', [ps('tpl_long_run', '2026-10-18')])).toBe(false);
    expect(legSpacingDays(t('tpl_lower_a'), t('tpl_long_run'))).toBe(1);
  });

  it('on: not when the day before the long run is already heavy on the legs, so that there are never three in a row', () => {
    setLongRunThenLegs(true);
    const weekend = [ps('tpl_hill_intervals', '2026-10-17'), ps('tpl_long_run', '2026-10-18')];
    expect(fits('tpl_lower_a', '2026-10-19', weekend)).toBe(false);
    // Also when the long run itself is placed, with hills before it and Benen A after it.
    expect(fits('tpl_long_run', '2026-10-18', [ps('tpl_hill_intervals', '2026-10-17'), ps('tpl_lower_a', '2026-10-19')])).toBe(false);
    // And from the other side: placing hills before a long run with Benen A the day after.
    expect(fits('tpl_hill_intervals', '2026-10-17', [ps('tpl_long_run', '2026-10-18'), ps('tpl_lower_a', '2026-10-19')])).toBe(false);
    expect(respectsHeavySpacing('2026-10-16', t('tpl_hills_descent'), [ps('tpl_long_run', '2026-10-17'), ps('tpl_lower_a', '2026-10-18')], byId)).toBe(false);
    const clash = findHeavyConflicts('nieuw', t('tpl_hill_intervals'), '2026-10-17', [ps('tpl_long_run', '2026-10-18'), ps('tpl_lower_a', '2026-10-19')], byId);
    expect(clash.map((c) => c.templateId)).toEqual(['tpl_lower_a']);
    // Without the setting, Benen A already clashes with the long run there, and the hills themselves are clear of Benen
    // A.
    setLongRunThenLegs(false);
    expect(fits('tpl_hill_intervals', '2026-10-17', [ps('tpl_long_run', '2026-10-18'), ps('tpl_lower_a', '2026-10-19')])).toBe(true);
    setLongRunThenLegs(true);
    // A light day before it does not count.
    expect(fits('tpl_lower_a', '2026-10-19', [ps('tpl_easy_run', '2026-10-17'), ps('tpl_long_run', '2026-10-18')])).toBe(true);
    // A skipped hill session does not count either.
    expect(fits('tpl_lower_a', '2026-10-19', [ps('tpl_hill_intervals', '2026-10-17', { status: 'skipped' }), ps('tpl_long_run', '2026-10-18')])).toBe(true);
  });

  it('on: a logged RPE of 9 keeps the extra day', () => {
    setLongRunThenLegs(true);
    const long = ps('tpl_long_run', '2026-10-18');
    expect(fits('tpl_lower_a', '2026-10-19', [long], [log(long, 9)])).toBe(false);
    expect(fits('tpl_lower_a', '2026-10-20', [long], [log(long, 9)])).toBe(true);
  });

  it('on: two strength days and a mountain trek do not change', () => {
    setLongRunThenLegs(true);
    expect(fits('tpl_lower_b', '2026-10-13', [ps('tpl_lower_a', '2026-10-12')])).toBe(false);
    expect(fits('tpl_lower_a', '2026-10-14', [ps('tpl_mountain_hike', '2026-10-12')])).toBe(false);
  });

  it('withLongRunThenLegs applies for only one call', () => {
    expect(withLongRunThenLegs(true, () => isLongRunThenLegsAllowed())).toBe(true);
    expect(isLongRunThenLegsAllowed()).toBe(false);
    expect(withLongRunThenLegs(undefined, () => isLongRunThenLegsAllowed())).toBe(false);
    expect(() => withLongRunThenLegs(true, () => { throw new Error('x'); })).toThrow();
    expect(isLongRunThenLegsAllowed()).toBe(false);
  });
});

describe('a week with Benen A on Monday after the long run', () => {
  // Seen on Monday: the long run of yesterday is past, Benen A is today and Wednesday is free.
  const SUNDAY = '2026-10-25';
  const MONDAY = '2026-10-26';
  const TODAY = MONDAY;
  const DAYS = ['tpl_lower_a', 'tpl_upper_a', null, 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
  const week: PlannedSession[] = [
    { id: 'zo-long', templateId: 'tpl_long_run', scheduledDate: SUNDAY, weekStartDate: '2026-10-19', status: 'planned', order: 0 },
    { id: 'za-hills', templateId: 'tpl_hill_intervals', scheduledDate: addDays(SUNDAY, -1), weekStartDate: '2026-10-19', status: 'planned', order: 0 },
    ...DAYS.flatMap((templateId, i): PlannedSession[] => (templateId ? [{ id: `w-${i}`, templateId, scheduledDate: addDays(MONDAY, i), weekStartDate: MONDAY, status: 'planned', order: i }] : [])),
  ];
  const budget = { preferredMinutes: 90, softFlexMinutes: 15 };
  const dailyTimeBudget = { mon: budget, tue: budget, wed: budget, thu: { preferredMinutes: 10, softFlexMinutes: 15 }, fri: budget, sat: { preferredMinutes: 200, softFlexMinutes: 30 }, sun: { preferredMinutes: 200, softFlexMinutes: 30 } };
  const input = (list: PlannedSession[]): CheckInput => ({ sessions: list, logs: [], templates, today: TODAY, restDay: 4, goalDay: '2027-08-01', dailyTimeBudget });
  const legSpacing = (list: PlannedSession[]) => validateWeeks(input(list)).filter((f) => f.rule === 'LEG-SPACING');

  it('the week check sees Benen A too close to the long run', () => {
    const found = legSpacing(week);
    expect(found).toEqual([expect.objectContaining({ sessionIds: ['zo-long', 'w-0'], subjectId: 'w-0', level: 3 })]);
    expect(found[0].message).toContain('te dicht op elkaar');
  });

  it('what the system planned moves to a day with 48 hours between, and a second round does nothing', () => {
    const r = repairWeeks(input(week));
    const legs = r.sessions.find((s) => s.id === 'w-0')!;
    expect(legs.scheduledDate).toBe('2026-10-28');
    expect(respectsHeavySpacing(legs.scheduledDate, t('tpl_lower_a'), r.sessions, byId, [], legs.id)).toBe(true);
    expect(r.repairs.map((x) => x.sessionId)).toEqual(['w-0']);
    expect(r.remaining.filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
    // The long run and the hills stay on their day.
    expect(r.sessions.find((s) => s.id === 'zo-long')!.scheduledDate).toBe(SUNDAY);
    expect(r.sessions.find((s) => s.id === 'w-6')!.scheduledDate).toBe(addDays(MONDAY, 6));
    expect(repairWeeks(input(r.sessions)).repairs).toEqual([]);
  });

  it('what you or a proposal pinned stays, and Week reports it', () => {
    for (const by of ['user', 'proposal'] as const) {
      const locked = week.map((s) => (s.id === 'w-0' ? { ...s, lock: { by, at: '' } } : s));
      const r = repairWeeks(input(locked));
      expect(r.sessions.find((s) => s.id === 'w-0')!.scheduledDate).toBe(MONDAY);
      expect(r.repairs.filter((x) => x.sessionId === 'w-0')).toEqual([]);
      expect(r.remaining.filter((f) => f.rule === 'LEG-SPACING')).toEqual([expect.objectContaining({ sessionIds: ['zo-long', 'w-0'], level: 1 })]);
    }
  });

  it('what is already logged is never touched', () => {
    const logs: SessionLog[] = [{ id: 'l-mon', plannedSessionId: 'w-0', templateId: 'tpl_lower_a', type: 'strength', completedDate: MONDAY, completedAt: '', variant: 'full', durationMinutes: 60, source: 'manual' }];
    const r = repairWeeks({ ...input(week), logs, today: '2026-10-27' });
    expect(validateWeeks({ ...input(week), logs, today: '2026-10-27' }).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
    expect(r.sessions.find((s) => s.id === 'w-0')!.scheduledDate).toBe(MONDAY);
    expect(r.repairs.filter((x) => x.sessionId === 'w-0' || x.sessionId === 'zo-long')).toEqual([]);
  });

  it('with the setting on Benen A stays too, except after the weekend block', () => {
    setLongRunThenLegs(true);
    // With hills on Saturday it would become three leg days in a row.
    expect(legSpacing(week).length).toBe(1);
    // Without hills on Saturday, Monday is allowed.
    const noHills = week.filter((s) => s.id !== 'za-hills');
    expect(legSpacing(noHills)).toEqual([]);
  });
});
