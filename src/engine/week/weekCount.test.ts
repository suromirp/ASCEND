// Week, the card about missed trainings, the weekly review and the catch-up advice count missed in one way.

import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import { deriveSessionStatus, isMissedSession, type PauseContext } from '../history/sessionStatus';
import { isAwayFor } from './leave';
import { leftOutOfCount } from './weekLogs';
import { buildWeekReview } from './weekReview';
import { missedInWeek } from './weekList';
import { rowExtra } from './weekRow';
import { rowNotes, weekConcerns } from './weekConcerns';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { weekWord } from '../today/adviceWeek';
import { weekAccepts } from '../running/hardRunApart';
import { weekLoss } from './fullWeek';
import { planMissed, MISSED_ADVICE } from './missedTraining';
import { addDays, mondayOfWeek } from '../../utils/dates';
import weekIcons from '../../components/week/WeekIcons.tsx?raw';
import weekPlanner from '../../components/week/WeekPlanner.tsx?raw';

const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-12' };
const byId = new Map(templates.map((t) => [t.id, t]));

const ps = (id: string, templateId: string, d: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: d, weekStartDate: mondayOfWeek(d), status: 'planned', order: 0, ...over,
});
const log = (s: PlannedSession, min = 40): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: min, source: 'manual',
} as SessionLog);

// A made-up week from Monday `mon`: on Friday the easy run and upper body B were skipped, on Saturday the long run of
// 85 minutes was not done, on Sunday you skipped the bodyweight strength and the hills are still open (today), and
// Monday is the rest day. No gym from Saturday to Wednesday. The next week has a long run of its own.
function exampleWeek(mon: string) {
  const d = (n: number) => addDays(mon, n);
  const leave: LeavePeriod[] = [{ id: 'p1', kind: 'no_gym', startDate: d(5), endDate: d(9) }];
  const mark = { periodId: 'p1', role: 'placed' as const };
  const plan: PlannedSession[] = [
    ps('rest0', 'tpl_herstel', d(0)),
    ps('ua1', 'tpl_upper_a', d(1)),
    ps('la2', 'tpl_lower_a', d(2)),
    ps('er4', 'tpl_easy_run', d(4), { status: 'skipped', movedFromDate: d(3) }),
    ps('ub4', 'tpl_upper_b', d(4), { status: 'skipped', order: 1 }),
    ps('lr5', 'tpl_long_run', d(5), { plannedMinutes: 85 }),
    ps('bw6', 'tpl_bodyweight', d(6), { status: 'skipped', leave: mark }),
    ps('hi6', 'tpl_hill_intervals', d(6), { order: 1 }),
    ps('rest7', 'tpl_herstel', d(7)),
    ps('bw8', 'tpl_bodyweight', d(8), { leave: mark }),
    ps('er10', 'tpl_easy_run', d(10)),
    ps('hi12', 'tpl_hill_intervals', d(12)),
    ps('lr13', 'tpl_long_run', d(13)),
  ];
  const logs = [log(plan[1], 70), log(plan[2], 72)];
  return { plan, logs, leave, today: d(6), sunday: d(6), monday: d(7) };
}

const at = (day: string, time = '10:40:00') => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${day}T${time}+01:00`)); };
afterEach(() => vi.useRealTimers());

const pauseOf = (leave: LeavePeriod[] | undefined): PauseContext => ({ leave, templates: byId });
const adviceInputs = (over: Partial<AdviceInputs>): AdviceInputs => ({
  logs: [], plannedSessions: [], templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: '2026-11-22', restDay: 1, ...over,
});
const baseInputs = adviceInputs;
const catchUp = (inputs: AdviceInputs) => computeAdvice(inputs).filter((a) => a.ruleId === 'MISSED-CATCH-UP' || a.ruleId === 'SKIPPED-KEY-TO-REST');

describe('the example week (Sunday 22 November, in the morning)', () => {
  const { plan, logs, leave, today } = exampleWeek('2026-11-16');
  const status = (id: string) => deriveSessionStatus(plan.find((s) => s.id === id)!, logs, byId.get(plan.find((s) => s.id === id)!.templateId)!.type === 'recovery', pauseOf(leave)).status;

  it('point 2: the long run without a gym is missed, like an ordinary day; no grey lapsed', () => {
    at(today);
    expect(status('lr5')).toBe('missed');
    expect(isAwayFor('2026-11-21', byId.get('tpl_long_run'), leave)).toBe(false);
  });

  it('point 1: the card counts exactly the rows that say missed, equal to the week review', () => {
    at(today);
    const weekSessions = plan.filter((s) => s.weekStartDate === '2026-11-16');
    const card = missedInWeek(weekSessions, logs, byId, pauseOf(leave));
    const rowsSayingMissed = weekSessions.filter((s) => byId.get(s.templateId)!.type !== 'recovery' && status(s.id) === 'missed').length;
    const review = buildWeekReview({ weekStart: '2026-11-16', plannedSessions: plan, logs, templates, program, planChangeLog: [], asOf: today, leavePeriods: leave })!;
    expect(card).toBe(1);
    expect(rowsSayingMissed).toBe(card);
    expect(review.missed).toEqual(['Lange duurloop']);
    expect(review.missed).toHaveLength(card);
    // Skipped does count as planned and not done.
    expect(review.planned - review.done).toBe(5);
  });

  it('point 4: overgeslagen has the word of Vandaag and a muted mark, never the red of a mistake', () => {
    at(today);
    expect(status('bw6')).toBe('skipped');
    expect(status('er4')).toBe('skipped');
    expect(rowExtra({ skipped: true, moved: true, movedFrom: '2026-11-19' })?.text).toBe('overgeslagen');
    expect(rowExtra({ missed: true, skipped: false })?.text).toBe('gemist');
    expect(weekIcons).toMatch(/skipped: \{ color: 'var\(--color-ink-dim\)'/);
    expect(weekIcons).not.toMatch(/skipped: \{ color: 'var\(--color-danger/);
  });

  it('point 3: no warning about load next to a past training that was not done', () => {
    at(today);
    const check = { sessions: plan, logs, templates, today, restDay: 1, program, leave };
    const notes = rowNotes(weekConcerns(check, '2026-11-16'));
    expect(notes.get('hi6')).toBeUndefined();
    expect(notes.get('lr5')).toBeUndefined();
    // When the long run was done, the concern stays: load that was done counts.
    const withRun = rowNotes(weekConcerns({ ...check, logs: [...logs, log(plan.find((s) => s.id === 'lr5')!, 85)] }, '2026-11-16'));
    expect(withRun.get('hi6')).toMatch(/Lange duurloop/);
  });

  it('points 6 and 7: at 10:40 with Heuvelintervallen still open no "vandaag deed je geen training" and no long run on Monday', () => {
    at(today);
    const advice = catchUp(adviceInputs({ plannedSessions: plan, logs, leave, asOf: today }));
    const text = advice.map((a) => `${a.title} ${a.effect}`).join(' ');
    expect(text).not.toMatch(/vandaag deed je geen training/);
    expect(text).not.toMatch(/in plaats van je rustdag/);
    expect(advice.flatMap((a) => a.proposal?.changes ?? []).some((c) => c.toDate === '2026-11-23')).toBe(false);
  });

  it('point 6: "Lange duurloop vervalt" waits until the training of today is done or skipped, or the day is over', () => {
    at(today);
    // Sunday morning with the hills still open: no proposal yet.
    expect(catchUp(adviceInputs({ plannedSessions: plan, logs, leave, asOf: today }))).toEqual([]);
    // The hills are done: now the proposal, about the same training that Week calls missed.
    const hills = plan.find((s) => s.id === 'hi6')!;
    const after = catchUp(adviceInputs({ plannedSessions: plan, logs: [...logs, log(hills, 45)], leave, asOf: today }));
    expect(after[0]?.title).toBe('Lange duurloop van za 21 november gemist');
    expect(after[0]?.effect).toBe('Lange duurloop vervalt. De rest van je week blijft zoals gepland.');
    // On Monday, with the Sunday past and the hills done: it lapses, and does not go to the rest day straight after the
    // hills.
    at('2026-11-23');
    const monday = catchUp(adviceInputs({ plannedSessions: plan, logs: [...logs, log(hills, 45)], leave, asOf: '2026-11-23' }));
    expect(monday[0]?.effect).toBe('Lange duurloop vervalt. De rest van je week blijft zoals gepland.');
  });

  it('A: only what Week calls open holds up the proposal, not a lapsed, left-out or scrapped training', () => {
    at(today);
    const hills = plan.find((s) => s.id === 'hi6')!;
    const done = [...logs, log(hills, 45)];
    const expectAdvice = (extra: PlannedSession) => {
      const advice = catchUp(adviceInputs({ plannedSessions: [...plan, extra], logs: done, leave, asOf: today }));
      expect(advice[0]?.effect, extra.id).toBe('Lange duurloop vervalt. De rest van je week blijft zoals gepland.');
    };
    // A gym training on the Sunday in the period without a gym has lapsed in Week, so it is no open training.
    expectAdvice(ps('gym15', 'tpl_lower_b', today, { order: 2 }));
    // Dropped by the period (`leave.role` 'dropped'), although its status is not skipped.
    expectAdvice(ps('drop15', 'tpl_easy_run', today, { order: 2, leave: { periodId: 'p1', role: 'dropped' } }));
    // Left out by ASCEND (`amount.change` 'left_out').
    expectAdvice(ps('left15', 'tpl_easy_run', today, { order: 2, amount: { kind: 'easy', change: 'left_out' } }));
    // A usual run today is open, so the proposal waits.
    expect(catchUp(adviceInputs({ plannedSessions: [...plan, ps('run15', 'tpl_easy_run', today, { order: 2 })], logs: done, leave, asOf: today }))).toEqual([]);
  });

  it('a missed row always says gemist, with or without a handle, like overgeslagen and vervallen', () => {
    // The row gets the word apart from the grip, and the mark on the right stays where there is no grip. Lapsed follows
    // the sheet (`shownStatus`), and missed stays the status itself.
    expect(weekPlanner).toMatch(/missed: status === 'missed', lapsed: shown === 'away'/);
    expect(weekPlanner).not.toMatch(/missed: status === 'missed' && !!handle/);
    expect(rowExtra({ missed: true })?.text).toBe('gemist');
    expect(rowExtra({ skipped: true })?.text).toBe('overgeslagen');
    expect(rowExtra({ lapsed: true })?.text).toBe('vervallen');
    // Next to "aangepast" the word of the status stays, and both are whole.
    expect(rowExtra({ missed: true, adjusted: true })).toEqual({ text: 'gemist', warn: false, also: 'aangepast' });
    expect(weekPlanner).toContain('<span><Sep />{extra.text}</span>');
  });

  it('point 5: "verplaatst van do 19" is never cut off, and neither is anything else on a row', () => {
    expect(rowExtra({ moved: true, movedFrom: '2026-11-19' })!.text).toBe('verplaatst van do 19');
    expect(weekPlanner).not.toMatch(/truncate|whitespace-nowrap|text-ellipsis/);
  });
});

describe('randgevallen', () => {
  it('the day itself does not count as past yet, not even at 23:30', () => {
    at('2026-11-22', '23:30:00');
    const run = ps('r', 'tpl_easy_run', '2026-11-22');
    expect(deriveSessionStatus(run, [], false).status).toBe('today');
    expect(isMissedSession(run, new Set(), '2026-11-22')).toBe(false);
    expect(missedInWeek([run], [], byId, {})).toBe(0);
    const review = buildWeekReview({ weekStart: '2026-11-16', plannedSessions: [run], logs: [], templates, program, planChangeLog: [], asOf: '2026-11-22' })!;
    expect(review.missed).toEqual([]);
  });

  it('without a gym: a run and Eigen gewicht in the period count as missed, gym strength does not; another session just stays missed', () => {
    at('2026-12-14');
    const leave: LeavePeriod[] = [{ id: 'g', kind: 'no_gym', startDate: '2026-12-07', endDate: '2026-12-13' }];
    const run = ps('run', 'tpl_easy_run', '2026-12-08');
    const gym = ps('gym', 'tpl_upper_a', '2026-12-09');
    const own = ps('own', 'tpl_bodyweight', '2026-12-10');
    const before = ps('before', 'tpl_lower_a', '2026-12-04');
    const all = [run, gym, own, before];
    expect(deriveSessionStatus(run, [], false, pauseOf(leave)).status).toBe('missed');
    expect(deriveSessionStatus(own, [], false, pauseOf(leave)).status).toBe('missed');
    expect(deriveSessionStatus(gym, [], false, pauseOf(leave)).status).toBe('away');
    expect(deriveSessionStatus(before, [], false, pauseOf(leave)).status).toBe('missed');
    const leftOut = leftOutOfCount(all, [], undefined, '2026-12-14', program.startDate, { periods: leave, templates: byId, loggedIds: new Set() });
    expect(all.filter((s) => leftOut(s.id)).map((s) => s.id)).toEqual(['gym']);
    const review = buildWeekReview({ weekStart: '2026-12-07', plannedSessions: all, logs: [], templates, program, planChangeLog: [], asOf: '2026-12-14', leavePeriods: leave })!;
    expect(review.missed.sort()).toEqual(['Eigen gewicht', 'Rustige duurloop']);
    // A row that the period dropped does not count.
    const dropped = ps('drop', 'tpl_easy_run', '2026-12-11', { status: 'skipped', leave: { periodId: 'g', role: 'dropped' } });
    expect(leftOutOfCount([dropped], [], undefined, '2026-12-14', program.startDate, { periods: leave, templates: byId, loggedIds: new Set() })('drop')).toBe(true);
  });

  it('without a gym is no break: what was open before still gets the question Niet gedaan?', () => {
    const leave: LeavePeriod[] = [{ id: 'g', kind: 'no_gym', startDate: '2026-11-21', endDate: '2026-11-25' }];
    const run = ps('run', 'tpl_easy_run', '2026-11-20');
    const plan = planMissed({ plannedSessions: [run], logs: [], templates, today: '2026-11-22', settings: { ...MISSED_ADVICE, days: 1 }, memory: {}, leavePeriods: leave });
    expect(plan.item?.session.id).toBe('run');
    const holiday = planMissed({ plannedSessions: [run], logs: [], templates, today: '2026-11-22', settings: { ...MISSED_ADVICE, days: 1 }, memory: {}, leavePeriods: [{ ...leave[0], kind: 'no_training' }] });
    expect(holiday.item).toBeUndefined();
  });

  it('a vacation is never missed, not a run either, and gives no catch-up advice', () => {
    at('2026-12-14');
    const leave: LeavePeriod[] = [{ id: 'v', kind: 'no_training', startDate: '2026-12-07', endDate: '2026-12-13' }];
    const run = ps('run', 'tpl_long_run', '2026-12-12');
    expect(deriveSessionStatus(run, [], false, pauseOf(leave)).status).toBe('away');
    expect(missedInWeek([run], [], byId, pauseOf(leave))).toBe(0);
    expect(catchUp(adviceInputs({ plannedSessions: [run, ps('rest', 'tpl_herstel', '2026-12-14')], leave, asOf: '2026-12-13' }))).toEqual([]);
  });

  it('a training you skipped yourself is skipped, not missed: not on the card, not missed in the review', () => {
    at('2026-11-22');
    const own = ps('own', 'tpl_easy_run', '2026-11-22', { status: 'skipped' });
    const past = ps('past', 'tpl_upper_a', '2026-11-19', { status: 'skipped' });
    expect(deriveSessionStatus(own, [], false).status).toBe('skipped');
    expect(deriveSessionStatus(past, [], false).status).toBe('skipped');
    expect(missedInWeek([own, past], [], byId, {})).toBe(0);
    const review = buildWeekReview({ weekStart: '2026-11-16', plannedSessions: [own, past], logs: [], templates, program, planChangeLog: [], asOf: '2026-11-22' })!;
    expect(review.missed).toEqual([]);
    expect(review.planned).toBe(2);
    expect(review.done).toBe(0);
  });

  it('a training that is still there today: tomorrow is no rest day to fill; when today is empty, it is', () => {
    at('2026-11-22');
    // Without logs the return after a break sees two silent weeks and goes before catching up. This is about catching
    // up itself.
    const adviceInputs = (over: Partial<AdviceInputs>) => baseInputs({ reentry: { choice: 'off' }, ...over });
    const long = ps('long', 'tpl_long_run', '2026-11-21');
    const easy = ps('easy', 'tpl_easy_run', '2026-11-22');
    const rest = ps('rest', 'tpl_herstel', '2026-11-23');
    const next = ps('next', 'tpl_long_run', '2026-11-29');
    const withToday = catchUp(adviceInputs({ plannedSessions: [long, easy, rest, next], asOf: '2026-11-22' }));
    expect(withToday.map((a) => a.effect).join(' ')).not.toMatch(/in plaats van je rustdag/);
    // When nothing is left today, today itself is the free day in the same week.
    const emptyToday = catchUp(adviceInputs({ plannedSessions: [long, { ...easy, status: 'skipped' }, rest, next], asOf: '2026-11-22' }));
    expect(emptyToday[0].effect).toBe('Lange duurloop haal je in op zo 22 november.');
    // Monday, after a Sunday without training: the rest day of today, shorter, and the week has a name.
    at('2026-11-23');
    const monday = catchUp(adviceInputs({ plannedSessions: [long, { ...easy, status: 'skipped' }, rest, next], asOf: '2026-11-23' }));
    expect(monday[0].effect).toBe('Lange duurloop doe je vandaag in plaats van je rustdag, want gisteren deed je geen training. Korter, 45 minuten: deze week heeft al een lange duurloop, en twee volle in één week is te veel ineens.');
  });

  for (const mon of ['2026-11-16', '2027-01-25']) {
    it(`across the week and month boundary (week of ${mon}): catching up reads the same week check as Week`, () => {
      const { plan, logs, sunday, monday } = exampleWeek(mon);
      at(sunday);
      const long = plan.find((s) => s.id === 'lr5')!;
      const inputs = { plannedSessions: plan, logs, templates, asOf: sunday, restDay: 1, program };
      // The hills on Sunday and the long run on the Monday after it: Week would report them as back to back.
      expect(weekAccepts(monday, long, inputs, { plannedMinutes: 45, removeIds: ['rest7'] })).toBe(false);
      // With the hills skipped, Monday is allowed.
      const skippedHills = plan.map((s) => (s.id === 'hi6' ? { ...s, status: 'skipped' as const } : s));
      expect(weekAccepts(monday, long, { ...inputs, plannedSessions: skippedHills }, { plannedMinutes: 45, removeIds: ['rest7'] })).toBe(true);
      // The 48 hours also look across the boundary: Benen A on the Tuesday after it keeps Monday closed.
      const legsTuesday = [...skippedHills, ps('la-next', 'tpl_lower_a', addDays(monday, 1))];
      const advice = catchUp(adviceInputs({ plannedSessions: legsTuesday, logs, asOf: sunday }));
      expect(advice.flatMap((a) => a.proposal?.changes ?? []).some((c) => c.toDate === monday)).toBe(false);
    });
  }

  it('like the backup: the long run is a walking template and swapped with Heuvelintervallen (both moved)', () => {
    // The long run has the type 'hiking' and swapped places with the hills, so both have the status 'moved'.
    at('2026-11-22');
    expect(byId.get('tpl_long_run')!.type).toBe('hiking');
    const { plan, logs, leave, today } = exampleWeek('2026-11-16');
    const swapped = plan.map((s) => (s.id === 'lr5' ? { ...s, status: 'moved' as const, movedFromDate: '2026-11-22' } : s.id === 'hi6' ? { ...s, status: 'moved' as const, movedFromDate: '2026-11-21' } : s));
    const lr = swapped.find((s) => s.id === 'lr5')!;
    expect(isAwayFor(lr.scheduledDate, byId.get(lr.templateId), leave)).toBe(false);
    expect(deriveSessionStatus(lr, logs, false, pauseOf(leave)).status).toBe('missed');
    expect(deriveSessionStatus(swapped.find((s) => s.id === 'hi6')!, logs, false, pauseOf(leave)).status).toBe('today');
    expect(missedInWeek(swapped.filter((s) => s.weekStartDate === '2026-11-16'), logs, byId, pauseOf(leave))).toBe(1);
    expect(rowNotes(weekConcerns({ sessions: swapped, logs, templates, today, restDay: 1, program, leave }, '2026-11-16')).get('hi6')).toBeUndefined();
    const text = catchUp(adviceInputs({ plannedSessions: swapped, logs, leave, asOf: today })).map((a) => a.effect).join(' ');
    expect(text).not.toMatch(/vandaag deed je geen training|in plaats van je rustdag/);
  });

  it('full week (2): a gym training that you moved away from a day without a gym is no loss, a run is', () => {
    at('2026-11-27');
    const leave: LeavePeriod[] = [{ id: 'g', kind: 'no_gym', startDate: '2026-11-23', endDate: '2026-11-25' }];
    const lock = { by: 'user' as const, at: '2026-11-22T20:00:00+01:00' };
    const gym = ps('gym', 'tpl_upper_a', '2026-11-28', { status: 'moved', movedFromDate: '2026-11-24', lock });
    const run = ps('run', 'tpl_easy_run', '2026-11-29', { status: 'moved', movedFromDate: '2026-11-25', lock });
    const losses = weekLoss({ today: '2026-11-27', sessions: [gym, run], logs: [], templates, leave });
    expect(losses.map((l) => `${l.name}:${l.how}`)).toEqual(['Rustige duurloop:moved']);
  });

  it('REST-SWAP (5): on a day without a gym the rest day may move, on a vacation day not', () => {
    at('2026-11-23');
    const plan = [ps('rest', 'tpl_herstel', '2026-11-23'), ps('run', 'tpl_easy_run', '2026-11-24')];
    const swap = (kind: LeavePeriod['kind']) => computeAdvice(adviceInputs({ plannedSessions: plan, asOf: '2026-11-23', leave: [{ id: 'p', kind, startDate: '2026-11-21', endDate: '2026-11-25' }] })).filter((a) => a.ruleId === 'REST-SWAP');
    expect(swap('no_gym')).toHaveLength(1);
    expect(swap('no_training')).toEqual([]);
  });

  it('guard (4): isAwayDay (the day gone as a whole, also without a gym) is read by nobody for missed', () => {
    // Missed goes through `isAwayFor` or `isPauseDay`. `isAwayDay` is only for the day as a whole: the calmer return
    // and repeating a week. The scan covers all of src/, and every file that names it counts, also through a namespace
    // or a re-export.
    const sources = import.meta.glob<string>(['../../**/*.ts', '../../**/*.tsx', '!../../**/*.test.ts', '!../../**/*.test.tsx'], { query: '?raw', import: 'default', eager: true });
    const users = Object.entries(sources)
      .filter(([f, src]) => !/(^\.|\/engine)\/leave\.ts$/.test(f) && /\bisAwayDay\b/.test(src))
      .map(([f]) => f.replace(/^.*\//, ''));
    expect(users.sort()).toEqual(['reentry.ts', 'repeatWeek.ts']);
  });

  it('point 8: the week has a name', () => {
    at('2026-11-22');
    expect(weekWord('2026-11-22', '2026-11-22')).toBe('deze week');
    expect(weekWord('2026-11-23', '2026-11-22')).toBe('volgende week');
    expect(weekWord('2026-11-30', '2026-11-22')).toBe('de week van 30 november');
    expect(weekWord('2027-02-01', '2027-01-31')).toBe('volgende week');
  });
});
