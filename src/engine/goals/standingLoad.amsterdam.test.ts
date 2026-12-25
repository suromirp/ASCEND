(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
import { describe, it, expect } from 'vitest';
import { loadVersusBefore, plannedEffort, weeklyLoad } from './standing';
import { dayLoads } from '../week/weekProfile';
import { loadVerdict } from './standingRhythm';
import { planPass } from '../planning/planPass';
import type { LeavePeriod } from '../../models/leave';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';

// A heavy planned week with nothing done yet on Monday: the word is about what is done plus what is still to come.
// And the edges: today is not in the past yet, a holiday week with a training, and the week border around the change
// to winter time in Amsterdam.

const { templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
let n = 0;
const log = (templateId: string, date: string, minutes: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: tpl(templateId).type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual', ...extra,
});
const planned = (templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `p${n++}`, templateId, scheduledDate: date, status: 'planned', ...extra,
} as PlannedSession);

// Four ordinary weeks of 60 minutes at effort 5: usually 300.
const before = ['2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26'].map((d) => log('tpl_easy_run', d, 60, { rpe: 5 }));

describe('Load on Je stand, replayed', () => {
  it('a heavy planned week on Monday: Zwaar, with the whole week number and not "0 van"', () => {
    const monday = '2026-11-02';
    const heavy = [planned('tpl_long_run', monday, { plannedMinutes: 95 }), planned('tpl_easy_run', '2026-11-05', { plannedMinutes: 40 })];
    const weeks = weeklyLoad({ logs: before, plannedSessions: heavy, templates, today: monday }, 4, 0);
    const now = 95 * plannedEffort(tpl('tpl_long_run')) + 40 * plannedEffort(tpl('tpl_easy_run'));
    expect(weeks[4]).toMatchObject({ weekStart: monday, doneTotal: 0, plannedTotal: now });
    const v = loadVerdict(weeks)!;
    expect(now / 300).toBeGreaterThan(1.3);
    expect(v.word).toBe('Zwaar');
    expect(v.fact).toBe(`wordt ${now}, gewoonlijk 300`);
    expect(v.fact).not.toMatch(/^0 /);
  });

  it('today does not count as past yet: the training of today is still in the number', () => {
    const today = '2026-11-04';
    const s = planned('tpl_easy_run', today, { plannedMinutes: 60 });
    const weeks = weeklyLoad({ logs: before, plannedSessions: [s], templates, today }, 4, 0);
    expect(weeks[4].plannedTotal).toBe(60 * plannedEffort(tpl('tpl_easy_run')));
    // The day after, it is past without a log: no longer planned and not done.
    expect(weeklyLoad({ logs: before, plannedSessions: [s], templates, today: '2026-11-05' }, 4, 0)[4].plannedTotal).toBe(0);
    // Logged, it counts once, as done.
    const done = weeklyLoad({ logs: [...before, log('tpl_easy_run', today, 60, { rpe: 4, plannedSessionId: s.id })], plannedSessions: [s], templates, today }, 4, 0)[4];
    expect(done).toMatchObject({ doneTotal: 240, plannedTotal: 0 });
  });

  it('a vacation week with a training: the planner empties the days of the vacation, what is before counts', () => {
    // A holiday from Thursday up to and including Sunday. The planner (planPass, as when the app opens) skips what
    // falls in it. A loose hike that you logged on holiday counts as done.
    const today = '2026-11-02';
    const vacation: LeavePeriod = { id: 'v', kind: 'no_training', startDate: '2026-11-05', endDate: '2026-11-08' };
    const before5 = planned('tpl_easy_run', '2026-11-03', { plannedMinutes: 45, weekStartDate: '2026-11-02' } as Partial<PlannedSession>);
    const inside = [planned('tpl_lower_a', '2026-11-05'), planned('tpl_long_run', '2026-11-08', { plannedMinutes: 90 })];
    const walk = log('tpl_herstel', '2026-11-06', 60, { rpe: 3, type: 'cardio' });
    let id = 0;
    const pass = planPass([before5, ...inside], { today, logs: before, templates, program: null, blocks: [], restDay: 0, newId: () => `n${id++}`, leave: [vacation], leaveAround: 'wide', leaveReshuffle: true });
    const open = pass.sessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= '2026-11-05' && s.scheduledDate <= '2026-11-08');
    expect(open).toEqual([]);
    const weeks = weeklyLoad({ logs: [...before, walk], plannedSessions: pass.sessions, templates, today }, 4, 0);
    const week = weeks[4];
    // What stood in the holiday no longer counts as planned. What the planner put before the holiday in this week
    // does, exactly once.
    expect(week.items.filter((i) => i.planned && i.date >= '2026-11-05')).toEqual([]);
    const thisWeekOpen = pass.sessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= today && s.scheduledDate < '2026-11-05');
    expect(thisWeekOpen.length).toBeGreaterThan(0);
    expect(week.items.filter((i) => i.planned).map((i) => i.date).sort()).toEqual(thisWeekOpen.map((s) => s.scheduledDate).sort());
    expect(week.doneTotal).toBe(60 * 3);
  });

  it('the week boundary around winter time (Sunday 25 October 2026): Sunday belongs to the old week, Monday to the new', () => {
    const sunday = log('tpl_easy_run', '2026-10-25', 30, { rpe: 5, completedAt: '2026-10-25T22:30:00Z' });
    const weeks = weeklyLoad({ logs: [sunday], plannedSessions: [planned('tpl_easy_run', '2026-10-26', { plannedMinutes: 30 })], templates, today: '2026-10-25' }, 1, 1);
    expect(weeks.map((w) => w.weekStart)).toEqual(['2026-10-12', '2026-10-19', '2026-10-26']);
    expect(weeks[1]).toMatchObject({ isCurrent: true, doneTotal: 150, plannedTotal: 0 });
    expect(weeks[2].plannedTotal).toBe(30 * plannedEffort(tpl('tpl_easy_run')));
  });
});

describe('a loose log on the day of an open training (same yardstick as the linking afterwards)', () => {
  // Today there is an open long run of 95 minutes: 95 x 4 = 380 points.
  const today = '2026-11-04';
  const longRun = () => planned('tpl_long_run', today, { plannedMinutes: 95 });
  const LONG = 95 * plannedEffort(tpl('tpl_long_run'));
  // A watch log carries its sport. The template of the long run is a 'hiking' with the sport running.
  const garmin = { source: 'garmin' as const, externalId: 'g1', sport: 'running' as const };
  const week = (logs: SessionLog[], sessions: PlannedSession[], extraTemplates: SessionTemplate[] = []) =>
    weeklyLoad({ logs: [...before, ...logs], plannedSessions: sessions, templates: [...templates, ...extraTemplates], today }, 4, 0)[4];

  it('a log of the watch stands in for the training: once, as done; the log stays loose', () => {
    const watch = log('tpl_long_run', today, 100, { rpe: 4, ...garmin });
    expect(week([watch], [longRun()])).toMatchObject({ doneTotal: 400, plannedTotal: 0 });
    expect(watch.plannedSessionId).toBeUndefined();
  });

  it('a manual log is always extra: a loose easy run of 20 minutes leaves the long endurance run', () => {
    const hand = log('tpl_easy_run', today, 20, { rpe: 3 });
    const w = week([hand], [longRun()]);
    expect(w.doneTotal + w.plannedTotal).toBe(60 + LONG);
    expect(w.plannedTotal).toBe(LONG);
  });

  it('cycling does not cover a swim training: the precise kind, not the bucket "overig"', () => {
    const swimTpl = { ...tpl('tpl_bike'), id: 'tpl_swim_test', name: 'Zwemmen', sport: undefined, countedSport: 'swimming' } as SessionTemplate;
    const swim = planned('tpl_swim_test', today, { plannedMinutes: 45 });
    const ride = log('tpl_bike', today, 60, { rpe: 4, ...garmin, sport: 'cycling' });
    const w = week([ride], [swim], [swimTpl]);
    expect(w.items.filter((i) => i.planned).map((i) => i.name)).toEqual(['Zwemmen']);
  });

  it('a test or race only against a test or race', () => {
    const test = planned('tpl_test_run', today, { plannedMinutes: 45 });
    const easy = log('tpl_easy_run', today, 45, { rpe: 4, ...garmin });
    expect(week([easy], [test]).items.filter((i) => i.planned).map((i) => i.name)).toEqual([tpl('tpl_test_run').name]);
  });

  it('a log pointing to a vanished training counts as loose and may stand in when it is from a source', () => {
    const orphan = log('tpl_long_run', today, 95, { rpe: 4, plannedSessionId: 'weg-na-herplanning', ...garmin });
    expect(week([orphan], [longRun()]).plannedTotal).toBe(0);
    // Filled in by hand and orphaned: extra, so the training stays.
    const handOrphan = log('tpl_long_run', today, 95, { rpe: 4, plannedSessionId: 'weg-na-herplanning' });
    expect(week([handOrphan], [longRun()]).plannedTotal).toBe(LONG);
  });

  it('two loose logs for one training: one stands in, the second is extra', () => {
    const a = log('tpl_long_run', today, 50, { rpe: 4, ...garmin, completedAt: `${today}T08:00:00Z` });
    const b = log('tpl_long_run', today, 45, { rpe: 4, source: 'garmin', externalId: 'g2', sport: 'running', completedAt: `${today}T17:00:00Z` });
    const w = week([a, b], [longRun()]);
    expect(w).toMatchObject({ doneTotal: 50 * 4 + 45 * 4, plannedTotal: 0 });
  });

  it('two trainings of the same kind: the log covers the one with the nearest duration', () => {
    const short = planned('tpl_easy_run', today, { plannedMinutes: 30, id: 'a-kort' } as Partial<PlannedSession>);
    const long = planned('tpl_easy_run', today, { plannedMinutes: 70, id: 'b-lang' } as Partial<PlannedSession>);
    const watch = log('tpl_easy_run', today, 65, { rpe: 4, ...garmin });
    const left = week([watch], [short, long]).items.filter((i) => i.planned).map((i) => i.minutes);
    expect(left).toEqual([30]);
  });

  it('dayLoads (Week) and the week number (Vandaag, Stand) move along', () => {
    const watch = log('tpl_long_run', today, 100, { rpe: 4, ...garmin });
    const days = dayLoads({ logs: [...before, watch], plannedSessions: [longRun()], templates, today, weekStart: today });
    expect(days.find((d) => d.date === today)?.load).toBe(400);
    const hand = log('tpl_easy_run', today, 20, { rpe: 3 });
    const handDays = dayLoads({ logs: [...before, hand], plannedSessions: [longRun()], templates, today, weekStart: today });
    expect(handDays.find((d) => d.date === today)?.load).toBe(60 + LONG);
    // StandingSummaryCard uses loadVersusBefore on weeklyLoad, so it is the same count.
    expect(loadVersusBefore(weeklyLoad({ logs: [...before, watch], plannedSessions: [longRun()], templates, today }, 4, 0))?.now).toBe(400);
  });
});
