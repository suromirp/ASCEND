// A training that you put on your rest day gives one proposal to move the rest day to the day that came free.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession } from '../../models/training';
import { mondayOfWeek, todayISO } from '../../utils/dates';
import { restDayFollowAfterMove, restDayFollowProposal, type RestDayFollowInput } from './restDayFollows';
import type { ScheduleProposal } from '../planning/scheduleProposals';

const { templates } = buildDefaultProgramData();
const templateById = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-23';
const TUE = '2026-11-24';
const WED = '2026-11-25';
const THU = '2026-11-26';
const FRI = '2026-11-27';
const SAT = '2026-11-28';
const SUN = '2026-11-29';

const row = (id: string, templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...over });
const yours = { by: 'user' as const, at: '2026-11-23T08:00:00Z' };

// Strength on Monday, rest on Tuesday, a run on Thursday, strength on Friday and the long run on Sunday. The run goes
// from Thursday to Tuesday.
function week(over: { rest?: Partial<PlannedSession>; extra?: PlannedSession[] } = {}): PlannedSession[] {
  return [
    row('upper', 'tpl_upper_a', MON),
    row('rest', 'tpl_herstel', TUE, over.rest),
    row('easy', 'tpl_easy_run', TUE, { status: 'moved', movedFromDate: THU, lock: yours }),
    row('lower', 'tpl_lower_a', FRI),
    row('long', 'tpl_long_run', SUN),
    ...(over.extra ?? []),
  ];
}

const input = (sessions: PlannedSession[], over: Partial<RestDayFollowInput> = {}): RestDayFollowInput => ({
  sessions, movedId: 'easy', fromDate: THU, templateById, logs: [], today: MON, restTitle: 'Rustdag', ...over,
});

afterEach(() => vi.useRealTimers());

describe('restDayFollowProposal', () => {
  it('puts the rest day on the freed day in the same week, with one line of help', () => {
    const p = restDayFollowProposal(input(week()));
    expect(p?.changes).toEqual([{ sessionId: 'rest', templateId: 'tpl_herstel', templateName: 'Rustdag', fromDate: TUE, toDate: THU }]);
    expect(p?.resolved).toBe(true);
    expect(p?.reason).toBe('Rustige duurloop staat nu op je rustdag. Je rustdag kan naar do 26, die dag is nu vrij.');
    expect(p?.reason).not.toMatch(/[–—]/);
  });

  it('names the recovery day when your rest day is a recovery day', () => {
    const p = restDayFollowProposal(input(week(), { restTitle: 'Hersteldag' }));
    expect(p?.changes[0].templateName).toBe('Hersteldag');
    expect(p?.reason).toBe('Rustige duurloop staat nu op je hersteldag. Je hersteldag kan naar do 26, die dag is nu vrij.');
  });

  it('no proposal when the new day has no rest day, or when the rest day is already skipped or done', () => {
    const free = week().filter((s) => s.id !== 'rest');
    expect(restDayFollowProposal(input(free))).toBeUndefined();
    expect(restDayFollowProposal(input(week({ rest: { status: 'skipped' } })))).toBeUndefined();
    expect(restDayFollowProposal(input(week(), { logs: [{ plannedSessionId: 'rest' }] }))).toBeUndefined();
  });

  it('when there is already a training on the freed day, then the nearest free day of the week', () => {
    // Thursday still has a strength training, and Wednesday and Saturday are free. Wednesday is one day from Tuesday
    // and Saturday four, so Wednesday.
    const p = restDayFollowProposal(input(week({ extra: [row('upper_b', 'tpl_upper_b', THU)] })));
    expect(p?.changes[0].toDate).toBe(WED);
    expect(p?.reason).toBe('Rustige duurloop staat nu op je rustdag. Je rustdag kan naar wo 25, de vrije dag die het dichtst bij ligt.');
  });

  it('at equal distance the later day, rest after the training', () => {
    // Rest and the run are on Wednesday. Tuesday and Thursday are free and both one day away, so Thursday.
    const sessions = [row('upper', 'tpl_upper_a', MON), row('rest', 'tpl_herstel', WED), row('easy', 'tpl_easy_run', WED, { status: 'moved', movedFromDate: SAT, lock: yours }), row('lower', 'tpl_lower_a', FRI), row('sat', 'tpl_upper_b', SAT), row('long', 'tpl_long_run', SUN)];
    expect(restDayFollowProposal(input(sessions, { fromDate: SAT }))?.changes[0].toDate).toBe(THU);
  });

  it('no proposal when the week has no free day left', () => {
    const full = week({ extra: [row('x1', 'tpl_upper_b', WED), row('x2', 'tpl_upper_b', THU), row('x3', 'tpl_tempo_run', SAT)] });
    expect(restDayFollowProposal(input(full))).toBeUndefined();
  });

  it('never a day directly next to a test or race', () => {
    // A test on Friday: Thursday is next to it, so Wednesday.
    const sessions = week().map((s) => (s.id === 'lower' ? row('test', 'tpl_test_run', FRI) : s));
    expect(restDayFollowProposal(input(sessions))?.changes[0].toDate).toBe(WED);
    // Also a race on Wednesday: that day is taken, and Thursday and Saturday are next to a test or race. No free day is
    // left.
    const both = [...sessions, row('race', 'tpl_race', WED)];
    expect(restDayFollowProposal(input(both))).toBeUndefined();
  });

  it('the freed day is today: today does not count as past yet', () => {
    const sessions = [row('rest', 'tpl_herstel', WED), row('easy', 'tpl_easy_run', WED, { status: 'moved', movedFromDate: TUE, lock: yours }), row('long', 'tpl_long_run', SUN)];
    expect(restDayFollowProposal(input(sessions, { fromDate: TUE, today: TUE }))?.changes[0].toDate).toBe(TUE);
    // One day later Tuesday is past, so it is the nearest free day from today.
    expect(restDayFollowProposal(input(sessions, { fromDate: TUE, today: WED }))?.changes[0].toDate).toBe(THU);
  });

  it('across the week boundary: the rest day stays in its own week, also around midnight in Amsterdam', () => {
    // Sunday 23:30 in Amsterdam is still Sunday in UTC. The training of Sunday goes to the rest day of Monday the 30th.
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-29T22:30:00Z'));
    expect(todayISO()).toBe(SUN);
    const nextMon = '2026-11-30';
    const sessions = [row('long', 'tpl_long_run', nextMon, { status: 'moved', movedFromDate: SUN, lock: yours }), row('rest', 'tpl_herstel', nextMon), row('upper', 'tpl_upper_a', '2026-12-01')];
    const p = restDayFollowProposal(input(sessions, { movedId: 'long', fromDate: SUN, today: todayISO() }));
    // Sunday is in the week before: not there, but to the first free day of its own week, Wednesday the 2nd.
    expect(p?.changes[0].toDate).toBe('2026-12-02');
    // Just after midnight it is Monday: Sunday is past, with the same outcome.
    vi.setSystemTime(new Date('2026-11-29T23:30:00Z'));
    expect(todayISO()).toBe(nextMon);
    expect(restDayFollowProposal(input(sessions, { movedId: 'long', fromDate: SUN, today: todayISO() }))?.changes[0].toDate).toBe('2026-12-02');
  });

  it('a rest day that you pinned (via an earlier proposal) gets the proposal too; a free day with your row is not free', () => {
    const p = restDayFollowProposal(input(week({ rest: { status: 'moved', movedFromDate: MON, lock: yours } })));
    expect(p?.changes[0]).toMatchObject({ sessionId: 'rest', fromDate: TUE, toDate: THU });
    const locked = week({ extra: [row('mine', 'tpl_upper_b', THU, { status: 'moved', movedFromDate: SAT, lock: yours })] });
    expect(restDayFollowProposal(input(locked))?.changes[0].toDate).toBe(WED);
  });

  it('a vacation or trek in the week: no rest day on a day of the period', () => {
    const trek: LeavePeriod = { id: 'p1', kind: 'trek', startDate: WED, endDate: THU };
    expect(restDayFollowProposal(input(week(), { leave: [trek] }))?.changes[0].toDate).toBe(SAT);
    const holiday: LeavePeriod = { id: 'p2', kind: 'no_training', startDate: WED, endDate: SUN };
    expect(restDayFollowProposal(input(week(), { leave: [holiday] }))).toBeUndefined();
    // Without a gym you still train, so the day that came free is still good.
    const noGym: LeavePeriod = { id: 'p3', kind: 'no_gym', startDate: WED, endDate: SUN };
    expect(restDayFollowProposal(input(week(), { leave: [noGym] }))?.changes[0].toDate).toBe(THU);
  });

  it('a rest day that a period set down, moving a rest day itself or a training that stayed: no proposal', () => {
    expect(restDayFollowProposal(input(week({ rest: { leave: { periodId: 'p1', role: 'placed' } } })))).toBeUndefined();
    expect(restDayFollowProposal(input(week(), { movedId: 'rest', fromDate: MON }))).toBeUndefined();
    expect(restDayFollowProposal(input(week(), { fromDate: TUE }))).toBeUndefined();
  });

  it('is deterministic and does not change the plan', () => {
    const sessions = week();
    const copy = structuredClone(sessions);
    const a = restDayFollowProposal(input(sessions));
    const b = restDayFollowProposal(input(sessions));
    expect(a).toEqual(b);
    expect(sessions).toEqual(copy);
  });

  it('after your move: the plan as it is after that; not after skipping, Toch doen or swapping', () => {
    // The plan before the drag: the run is still on Thursday.
    const before = week().map((s) => (s.id === 'easy' ? row('easy', 'tpl_easy_run', THU) : s));
    const move: ScheduleProposal = { changes: [{ sessionId: 'easy', templateId: 'tpl_easy_run', templateName: 'Rustige duurloop', fromDate: THU, toDate: TUE }], reason: '', resolved: true };
    const base = { sessions: before, templateById, logs: [], today: MON, restTitle: 'Rustdag' };
    expect(restDayFollowAfterMove(move, base)?.changes[0]).toMatchObject({ sessionId: 'rest', fromDate: TUE, toDate: THU });
    expect(restDayFollowAfterMove({ ...move, changes: [{ ...move.changes[0], toDate: THU }] }, base)).toBeUndefined();
    expect(restDayFollowAfterMove({ ...move, changes: [{ ...move.changes[0], restore: true }] }, base)).toBeUndefined();
    expect(restDayFollowAfterMove({ ...move, swap: true }, base)).toBeUndefined();
    // The proposal itself gives no new proposal: nothing follows a rest day that moves.
    const follow = restDayFollowAfterMove(move, base)!;
    const after = before.map((s) => (s.id === 'easy' ? { ...s, scheduledDate: TUE } : s));
    expect(restDayFollowAfterMove(follow, { ...base, sessions: after })).toBeUndefined();
  });
});
