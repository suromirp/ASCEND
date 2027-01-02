import { describe, it, expect } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';
import { dedupeRestNoGym, noticeHeadline, rowNotes, weekConcerns } from './weekConcerns';
import { validateWeeks, type CheckInput } from './weekValidator';

const { templates } = buildDefaultProgramData();
// A Wednesday.
const TODAY = '2026-10-21';
const MONDAY = '2026-10-26';
const lock = { by: 'proposal' as const, at: '2026-10-20T10:00:00.000Z' };

// A week without a rest day after an accepted proposal, in which everything has a lock.
const FULL = ['tpl_long_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hills_descent', 'tpl_long_run'];
export const fullWeek = (monday = MONDAY, ids = FULL): PlannedSession[] => ids.map((templateId, i) => ({ id: `w-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'moved', order: i, lock }));
const input = (sessions: PlannedSession[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions, logs: [], templates, today: TODAY, restDay: 4, goalDay: '2027-08-01', ...over });

describe('reportYours', () => {
  it('without the option the check does not report a training with your slot on your rest day', () => {
    expect(validateWeeks(input(fullWeek())).some((f) => f.rule === 'REST-DAY')).toBe(false);
  });
  it('with the option it does, and only on the rest day', () => {
    const f = validateWeeks(input(fullWeek()), undefined).concat(validateWeeks({ ...input(fullWeek()), reportYours: true }));
    const rest = f.filter((x) => x.rule === 'REST-DAY');
    expect(rest).toHaveLength(1);
    expect(rest[0]).toMatchObject({ subjectId: 'w-3', level: 1 });
  });
});

describe('weekConcerns, test run and long run on one day', () => {
  // On Tuesday a test run and the long run, both locked by the user. The rest of the week is free.
  const userLock = { by: 'user' as const, at: '2026-10-20T10:00:00.000Z' };
  const sessions: PlannedSession[] = [
    { id: 't', templateId: 'tpl_test_run', scheduledDate: '2026-10-27', weekStartDate: MONDAY, status: 'planned', order: 0, lock: userLock },
    { id: 'l', templateId: 'tpl_long_run', scheduledDate: '2026-10-27', weekStartDate: MONDAY, status: 'planned', order: 1, lock: userLock },
  ];

  it('reports that the long run is on the day of your test run', () => {
    const c = weekConcerns(input(sessions), MONDAY).find((x) => x.rule === 'TEST-DAY')!;
    expect(c).toBeDefined();
    expect(c.headline).toBe('Lange duurloop staat op dezelfde dag als je testloop.');
    expect(c.fact).toBe('Lange duurloop en je testloop staan allebei op dinsdag 27.');
    expect(c.why).toContain('niets anders zwaars');
    expect(c.notes).toEqual({ l: 'zelfde dag als je testloop' });
    expect(c.title).not.toMatch(/[\u2013\u2014]/);
  });
});

describe('weekConcerns', () => {
  it('a week without a rest day: the card line, the fact and the row text', () => {
    const list = weekConcerns(input(fullWeek()), MONDAY);
    const rest = list.find((c) => c.rule === 'REST-DAY')!;
    expect(rest.headline).toBe('Deze week heeft geen lege dag.');
    expect(rest.fact).toBe('Op elke dag staat een training.');
    expect(rest.notes).toEqual({ 'w-3': 'geen lege dag deze week' });
    // Two full long runs are a second point, with the text at the later one.
    const long = list.find((c) => c.rule === 'ONE-LONG')!;
    expect(long.notes).toEqual({ 'w-6': 'tweede lange training' });
    expect(noticeHeadline(list)).toBe('Deze week heeft 2 punten die niet kloppen.');
    expect(rowNotes(list).get('w-3')).toBe('geen lege dag deze week');
  });

  it('an empty day elsewhere: a test on the day the plan leaves empty is no concern', () => {
    const sessions = fullWeek().filter((s) => s.id !== 'w-1').map((s) => (s.id === 'w-3' ? { ...s, templateId: 'tpl_test_run', lock: undefined, status: 'planned' as const } : s));
    expect(weekConcerns(input(sessions), MONDAY).find((c) => c.rule === 'REST-DAY')).toBeUndefined();
    const full = fullWeek().map((s) => (s.id === 'w-3' ? { ...s, templateId: 'tpl_test_run', lock: undefined, status: 'planned' as const } : s));
    expect(weekConcerns(input(full), MONDAY).find((c) => c.rule === 'REST-DAY')!.why).toContain('Je testloop schuift niet');
  });

  it('too close together: both trainings get their text', () => {
    const list = weekConcerns(input(fullWeek(MONDAY, ['tpl_lower_a', 'tpl_hills_descent', 'tpl_herstel', 'tpl_herstel', 'tpl_herstel', 'tpl_herstel', 'tpl_herstel']).map((s) => ({ ...s, lock: undefined, status: 'planned' as const })), { restDay: 7 }), MONDAY);
    const spacing = list.find((c) => c.rule === 'LEG-SPACING')!;
    expect(spacing.headline).toBe('Benen A (zwaar) en Heuvelsprints en afdalen liggen te dicht op elkaar.');
    expect(spacing.fact).toBe('Er zit geen dag tussen, liefst 1 dag ertussen (48 uur).');
    expect(spacing.notes).toEqual({ 'w-0': '1 dag voor Heuvelsprints en afdalen', 'w-1': '1 dag na Benen A (zwaar)' });
  });

  it('a heavy long run: the text asks the same day extra as the check', () => {
    // On Sunday a long run with RPE 9 and on Tuesday heavy legs: 1 day between them is too little then.
    const sunday = addDays(MONDAY, -1);
    const long: PlannedSession = { id: 'long', templateId: 'tpl_long_run', scheduledDate: sunday, weekStartDate: addDays(MONDAY, -7), status: 'planned', order: 0 };
    const legs: PlannedSession = { id: 'legs', templateId: 'tpl_lower_a', scheduledDate: addDays(MONDAY, 1), weekStartDate: MONDAY, status: 'planned', order: 0 };
    const log = { id: 'log-long', plannedSessionId: 'long', templateId: 'tpl_long_run', completedDate: sunday, durationMinutes: 90, rpe: 9 } as CheckInput['logs'][number];
    const heavy = weekConcerns(input([long, legs], { logs: [log], today: MONDAY }), MONDAY).find((c) => c.rule === 'LEG-SPACING')!;
    expect(heavy.fact).toBe('Er zit 1 dag tussen, liefst 2 dagen ertussen (72 uur). Lange duurloop was zwaarder dan normaal, daarom een dag extra.');
    expect(heavy.why).toContain('72 uur');
    // Without that heavy log, 1 day between them is enough and there is no concern.
    const calm = weekConcerns(input([long, legs], { logs: [{ ...log, rpe: 6 }], today: MONDAY }), MONDAY);
    expect(calm.some((c) => c.rule === 'LEG-SPACING')).toBe(false);
  });

  it('an own training on the rest day with a free day elsewhere is no report', () => {
    const sessions = fullWeek().filter((s) => s.id !== 'w-1').map((s) => ({ ...s, lock: { by: 'proposal' as const, at: '2026-10-28T08:00:00Z' } }));
    expect(weekConcerns(input(sessions), MONDAY).find((c) => c.rule === 'REST-DAY')).toBeUndefined();
  });

  it('two hard runs on one day', () => {
    const sessions = fullWeek(MONDAY, ['tpl_upper_a', 'tpl_hills_descent', 'tpl_upper_b', 'tpl_herstel', 'tpl_easy_run', 'tpl_tempo_run', 'tpl_herstel']).map((s, i) => (i === 5 ? { ...s, templateId: 'tpl_tempo_run' } : s));
    const two = [...sessions, { ...sessions[1], id: 'extra', templateId: 'tpl_tempo_run', scheduledDate: sessions[1].scheduledDate }];
    const c = weekConcerns(input(two, { restDay: 7 }), MONDAY).find((x) => x.rule === 'TWO-HARD-RUNS')!;
    expect(c.headline).toBe('Twee harde lopen op dinsdag 27.');
    expect(c.fact).toBe('Tempoloop en Heuvelsprints en afdalen staan op dezelfde dag.');
    expect(c.notes).toEqual({ 'w-1': 'tweede harde loop' });
  });

  it('a past week reports nothing', () => {
    expect(weekConcerns(input(fullWeek('2026-10-12')), '2026-10-12')).toEqual([]);
  });

  it('a week that is right reports nothing', () => {
    const ok = fullWeek(MONDAY, ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hills_descent', 'tpl_long_run']);
    expect(weekConcerns(input(ok), MONDAY)).toEqual([]);
  });
});

// One training on your rest day in a period without a gym stands in Let op only once.
describe('dedupeRestNoGym', () => {
  const c = (rule: string, id: string, level = 1) => ({ rule, finding: { level, sessionIds: [id] } });
  it('only without a gym: the rest day point drops', () => {
    expect(dedupeRestNoGym([c('REST-DAY', 'p1', 1), c('NO-GYM', 'p1')]).map((x) => x.rule)).toEqual(['NO-GYM']);
  });
  it('a test or race on your rest day (level 2) wins', () => {
    expect(dedupeRestNoGym([c('REST-DAY', 'p1', 2), c('NO-GYM', 'p1')]).map((x) => x.rule)).toEqual(['REST-DAY']);
  });
  it('level 3 does not go first, another point or another training stays', () => {
    expect(dedupeRestNoGym([c('REST-DAY', 'p1', 3), c('NO-GYM', 'p1')]).map((x) => x.rule)).toEqual(['NO-GYM']);
    expect(dedupeRestNoGym([c('REST-DAY', 'p2', 1), c('NO-GYM', 'p1'), c('LEG-SPACING', 'p1')]).map((x) => x.rule)).toEqual(['REST-DAY', 'NO-GYM', 'LEG-SPACING']);
  });
});

// On your rest day in a period without a gym, one training gives one point in Let op, also when the whole week goes
// through `weekConcerns`.
describe('rest day without a gym, the whole week', () => {
  it('Bovenlichaam B that you put on Thursday, without a gym: one point for that training', () => {
    const yours = { by: 'user' as const, at: '2026-10-20T10:00:00.000Z' };
    const sessions = FULL.map((templateId, i) => ({ id: `w-${i}`, templateId: i === 3 ? 'tpl_upper_b' : templateId, scheduledDate: addDays(MONDAY, i), weekStartDate: MONDAY, status: 'moved' as const, order: i, lock: i === 3 ? yours : lock }));
    const on = input(sessions, { reportYours: true, leave: [{ id: 'g', kind: 'no_gym', startDate: '2026-10-28', endDate: '2026-10-30' }] });
    // The week check itself finds two and Let op shows one.
    expect(validateWeeks(on).filter((f) => f.sessionIds.includes('w-3') && f.rule !== 'LEG-SPACING').map((f) => f.rule).sort()).toEqual(['NO-GYM', 'REST-DAY']);
    const forW3 = weekConcerns(on, MONDAY).filter((c) => c.finding.sessionIds.includes('w-3') && (c.rule === 'REST-DAY' || c.rule === 'NO-GYM'));
    expect(forW3.map((c) => c.rule)).toEqual(['NO-GYM']);
  });
});
