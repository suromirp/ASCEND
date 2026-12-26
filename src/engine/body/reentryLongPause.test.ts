(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
// A made-up runner who did not train for a while: the return follows the length of the pause.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { proposeReentry, reentryChange, reentryLines, reentryTodayLine, reentryWeekNote, reentryWeeksAround, type ReentryInputs } from './reentry';

const { templates, program: base } = buildDefaultProgramData();
const TODAY = '2027-03-01';
const program = { ...base, startDate: '2026-11-02' };
const row = (templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `${templateId}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...over,
});
const WEEK: [string, number][] = [['tpl_upper_a', 1], ['tpl_easy_run', 2], ['tpl_hill_intervals', 4], ['tpl_long_run', 6]];
const ahead = [0, 7, 14, 21].flatMap((w) => WEEK.map(([id, d]) => row(id, addDays(TODAY, w + d))));
const logsUntil = (last: string) => Array.from({ length: 8 }, (_, i) => ({
  id: `l${i}`, templateId: i % 2 ? 'tpl_easy_run' : 'tpl_long_run', type: 'cardio', completedDate: addDays(last, -2 * i),
  completedAt: `${addDays(last, -2 * i)}T08:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual',
} as SessionLog));
const after = (pause: number, over: Partial<ReentryInputs> = {}) => proposeReentry({
  program, plannedSessions: ahead, logs: logsUntil(addDays(TODAY, -pause)), templates, today: TODAY, illnessEpisodes: [], leavePeriods: [],
  choice: 'three_quarters', respondedIds: new Set(), ...over,
});
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${TODAY}T09:00:00+01:00`)); });
afterEach(() => vi.useRealTimers());
const factors = (p: ReturnType<typeof after>) => p && [p.week, ...(p.later ?? [])].map((w) => w.factor);

describe('the return follows the length of the pause', () => {
  it.each([[9, [0.75]], [14, [0.75]], [15, [0.5, 0.75]], [28, [0.5, 0.75]], [29, [0.5, 0.5, 0.75]], [60, [0.5, 0.5, 0.75]]])('%i days', (pause, expected) => {
    const p = after(pause)!;
    expect(p.pauseDays).toBe(pause);
    expect(factors(p)).toEqual(expected);
    // The weeks follow each other without a gap.
    (p.later ?? []).forEach((w, i) => expect(w.from).toBe(addDays((i === 0 ? p.week : p.later![i - 1]).until, 1)));
  });

  it('half chosen in the settings is never made longer', () => {
    expect(factors(after(40, { choice: 'half' }))).toEqual([0.5, 0.5, 0.5]);
  });

  it('after more than two weeks the hard run of the first week becomes an easy run on its own day', () => {
    expect(after(14)!.easy).toBeUndefined();
    const p = after(20)!;
    const items = reentryChange(p).startItems!;
    expect(items.filter((i) => i.action === 'move').map((i) => [i.plannedSessionId, i.templateId, i.toDate])).toContainEqual([`tpl_hill_intervals-${addDays(TODAY, 4)}`, 'tpl_easy_run', addDays(TODAY, 4)]);
    // The hard run of the second week stays.
    expect(items.some((i) => i.plannedSessionId === `tpl_hill_intervals-${addDays(TODAY, 11)}`)).toBe(false);
  });

  it('a test run in the weeks of the return becomes easy; one you pinned blocks the proposal', () => {
    const test = (over: Partial<PlannedSession> = {}) => [...ahead, row('tpl_test_run', addDays(TODAY, 3), over)];
    expect(after(20, { plannedSessions: test() })!.easy!.map((e) => e.sessionId)).toContain(`tpl_test_run-${addDays(TODAY, 3)}`);
    expect(after(10, { plannedSessions: test() })).toBeUndefined();
    expect(after(20, { plannedSessions: test({ lock: { by: 'user' } } as Partial<PlannedSession>) })).toBeUndefined();
  });

  it('Akkoord keeps the weeks of an earlier return and replaces the same one', () => {
    const p = after(30)!;
    const old = { from: '2026-12-01', until: '2026-12-07', factor: 0.75 };
    expect(reentryChange(p, [old, { ...p.week, factor: 0.75 }]).settings.reentryWeeks).toEqual([old, p.week, ...p.later!]);
  });

  it('a week before a race and a taper are never part of it', () => {
    const race = (day: number) => after(40, { raceGoals: [{ raceDate: addDays(TODAY, day) }] } as Partial<ReentryInputs>);
    expect(factors(race(40))).toEqual([0.5, 0.5, 0.75]);
    expect(factors(race(26))).toEqual([0.5, 0.5]);
    expect(factors(race(19))).toEqual([0.5]);
  });

  it('counts once for the quiet time after an earlier return', () => {
    // Accepted 24 days ago, three weeks long, then silence again.
    const start = addDays(TODAY, -24);
    const weeks = [0.5, 0.5, 0.75].map((factor, i) => ({ from: addDays(start, 7 * i), until: addDays(start, 7 * i + 6), factor }));
    expect(after(16, { weeks })).toBeDefined();
    expect(after(16, { weeks: [{ from: addDays(TODAY, -10), until: addDays(TODAY, -4), factor: 0.75 }] })).toBeUndefined();
  });

  it('says beside every training which week it is in', () => {
    const p = after(30)!;
    const weeks = [p.week, ...p.later!];
    expect(weeks.map((w) => reentryWeekNote(w, weeks))).toEqual([
      'Van ma 1 maart tot en met zo 7 maart duren je trainingen de helft van de gewone tijd.',
      'Van ma 8 maart tot en met zo 14 maart duren je trainingen de helft van de gewone tijd. Daarna duren ze een week driekwart.',
      'Van ma 15 maart tot en met zo 21 maart duren je trainingen driekwart van de gewone tijd. Daarna gaat je schema gewoon verder.',
    ]);
  });

  it('names the runs that become easy, one or more', () => {
    expect(reentryLines(after(20)!, TODAY)[2]).toBe('Heuvelintervallen op vr 5 maart wordt een rustige duurloop.');
    const later = after(20, { plannedSessions: [...ahead, row('tpl_test_run', addDays(TODAY, 9))] })!;
    expect(reentryLines(later, TODAY)[2]).toBe('Zware loopjes worden in het begin rustige duurlopen.');
    expect(reentryChange(later).notes[0]).toMatch(/ en .* worden rustige duurlopen\./);
  });

  it('the weeks of one return belong together, and the card names the next step', () => {
    const p = after(30)!;
    const weeks = [{ from: '2026-12-01', until: '2026-12-07', factor: 0.75 }, p.week, ...p.later!];
    expect(reentryWeeksAround(weeks, p.later![0].from)).toHaveLength(3);
    expect(reentryTodayLine(p.week, weeks)).toBe('Rustiger instap tot en met zo 14 maart: je trainingen duren de helft van de gewone tijd. Daarna duren ze een week driekwart.');
  });
});
