(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
// A made-up user: today is T, the last training was T-13, a holiday from T-12 up to and including T-4, back on T-3.
// Then two days not fit: the trainings of T-2 and T-1 are open without a log. T+1 has nothing, so it is the first
// rest day.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { proposeReentry, reentryCatchUpItems, reentryEffect, reentryNote, type ReentryInputs } from './reentry';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { addDays, mondayOfWeek } from '../../utils/dates';

const { templates, program: base } = buildDefaultProgramData();
const program: Program = { ...base, startDate: '2026-11-16' };
const name = (id: string) => templates.find((t) => t.id === id)!.name;

const ps = (templateId: string, scheduledDate: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `p-${templateId}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0, ...over,
});
const done = (s: PlannedSession): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: templates.find((t) => t.id === s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

// Three full weeks before the pause (all logged), then the pause, then the days after the return.
function scenario(T: string, rows: [number, string][] = DEFAULT_ROWS) {
  const t = (k: number) => addDays(T, k);
  const history: PlannedSession[] = [];
  for (let k = -34; k <= -13; k += 3) history.push(ps(k % 2 ? 'tpl_upper_a' : 'tpl_easy_run', t(k)));
  const plan = [...history, ...rows.map(([k, id]) => ps(id, t(k)))];
  const logs = history.map(done);
  return { T, t, plan, logs };
}
// T-8 lies in the holiday (never missed). T-2 and T-1 are missed, T has an open training, T+1 is free, then the rest
// of the week.
const DEFAULT_ROWS: [number, string][] = [
  [-8, 'tpl_easy_run'], [-2, 'tpl_upper_a'], [-1, 'tpl_easy_run'], [0, 'tpl_upper_b'],
  [2, 'tpl_hill_intervals'], [3, 'tpl_long_run'], [4, 'tpl_upper_a'], [6, 'tpl_easy_run'],
];

// A Thursday.
const T0 = '2027-02-18';
const vacation = (t: (k: number) => string): LeavePeriod => ({ id: 'weg', kind: 'no_training', startDate: t(-12), endDate: t(-4) });
const input = (s: ReturnType<typeof scenario>, over: Partial<ReentryInputs> = {}): ReentryInputs => ({
  program, plannedSessions: s.plan, logs: s.logs, templates, today: s.T, leavePeriods: [vacation(s.t)],
  choice: 'three_quarters', respondedIds: new Set(), ...over,
});
const adviceInputs = (s: ReturnType<typeof scenario>, over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs: s.logs, plannedSessions: s.plan, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic',
  respondedIds: new Set(), asOf: s.T, leave: [vacation(s.t)], restDay: 1, ...over,
});

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${T0}T09:00:00+01:00`)); });
afterEach(() => vi.useRealTimers());

describe('a light missed training on the first rest day of the reentry', () => {
  it('vacation without sickness: the last light missed training comes on the first rest day', () => {
    const s = scenario(T0);
    const p = proposeReentry(input(s))!;
    expect(p).toBeDefined();
    expect(p.cause).toBe('away');
    expect(p.catchUp).toEqual({ sessionId: `p-tpl_easy_run-${s.t(-1)}`, name: name('tpl_easy_run'), fromDate: s.t(-1), toDate: s.t(1) });
    expect(reentryEffect(p, s.T)).toContain(`${name('tpl_easy_run')} van wo 17 februari haal je op vr 19 februari in.`);
    expect(reentryNote(p.week, undefined, undefined, p.catchUp)).toContain('je eerste lege dag in die dagen, net zo kort als de rest.');
    expect(reentryEffect(p, s.T)).not.toMatch(/[–—]/);
    expect(reentryNote(p.week, undefined, undefined, p.catchUp)).toContain('je eerste lege dag in die dagen');
  });

  it('as advice on Vandaag: in the same proposal, and the row is taken for other proposals', () => {
    const s = scenario(T0);
    const all = computeAdvice(adviceInputs(s));
    const a = all.find((x) => x.ruleId === 'REENTRY')!;
    expect(a.reentryCatchUp).toMatchObject({ fromDate: s.t(-1), toDate: s.t(1) });
    // No other proposal touches the same training.
    const others = all.filter((x) => x !== a).flatMap((x) => [x.proposal, ...(x.options?.map((o) => o.proposal) ?? [])]).flatMap((p) => p?.changes ?? []);
    expect(others.some((c) => c.plannedSessionId === a.reentryCatchUp!.sessionId)).toBe(false);
  });

  it('a quiet period without a vacation gives the proposal too', () => {
    const s = scenario(T0);
    const p = proposeReentry(input(s, { leavePeriods: [] }))!;
    expect(p.cause).toBe('quiet');
    expect(p.catchUp).toMatchObject({ fromDate: s.t(-1), toDate: s.t(1) });
  });

  it('after sickness the rest day stays: no proposal to catch something up', () => {
    const s = scenario(T0);
    const ill: IllnessEpisode[] = [{ id: 'ziek', kind: 'above_neck', startDate: s.t(-10), endDate: s.t(-9) }];
    const p = proposeReentry(input(s, { illnessEpisodes: ill }));
    expect(p).toBeDefined();
    expect(p!.cause).toBe('ill_away');
    expect(p!.catchUp).toBeUndefined();
    // Only ill, no holiday.
    const onlyIll: IllnessEpisode[] = [{ id: 'ziek', kind: 'above_neck', startDate: s.t(-12), endDate: s.t(-4) }];
    expect(proposeReentry(input(s, { illnessEpisodes: onlyIll, leavePeriods: [] }))?.catchUp).toBeUndefined();
  });

  it('no missed light training: no proposal to catch up', () => {
    // Only a hard run and the long run are missed; the training in the holiday never counts as missed.
    const s = scenario(T0, [[-8, 'tpl_easy_run'], [-2, 'tpl_hill_intervals'], [-1, 'tpl_long_run'], [0, 'tpl_upper_b'], [3, 'tpl_upper_a'], [5, 'tpl_easy_run']]);
    const p = proposeReentry(input(s))!;
    expect(p).toBeDefined();
    expect(p.catchUp).toBeUndefined();
    // Logged or skipped is not missed either.
    const s2 = scenario(T0);
    const plan = s2.plan.map((r) => (r.scheduledDate === s2.t(-1) ? { ...r, status: 'skipped' as const } : r));
    const logs = [...s2.logs, done(s2.plan.find((r) => r.scheduledDate === s2.t(-2))!)];
    expect(proposeReentry(input(s2, { plannedSessions: plan, logs }))?.catchUp).toBeUndefined();
  });

  it('heavy legs within 48 hours of a heavy leg session: not on that rest day', () => {
    // Only legs A is missed. T+2 has the long run (heavy legs), and T+1 lies within 48 hours of it.
    const s = scenario(T0, [[-1, 'tpl_lower_a'], [0, 'tpl_upper_b'], [2, 'tpl_long_run'], [4, 'tpl_upper_a']]);
    expect(proposeReentry(input(s))!.catchUp).toBeUndefined();
    // A light training without a heavy session nearby is allowed (never a heavy leg day:
    // reentryRestDayRule.test.ts).
    const free = scenario(T0, [[-1, 'tpl_easy_run'], [0, 'tpl_upper_b'], [4, 'tpl_upper_a']]);
    expect(proposeReentry(input(free))!.catchUp).toMatchObject({ fromDate: free.t(-1), toDate: free.t(1) });
    // A heavy session that was already done today counts too: after upper body B no upper body A tomorrow.
    const upper = scenario(T0, [[-1, 'tpl_upper_a'], [4, 'tpl_easy_run']]);
    const upperToday = ps('tpl_upper_b', upper.T, { id: 'boven-vandaag' });
    const withLog = proposeReentry(input(upper, { plannedSessions: [...upper.plan, upperToday], logs: [...upper.logs, done(upperToday)] }));
    expect(withLog?.catchUp).toBeUndefined();
  });

  it('the day itself: an open training of today is not missed yet', () => {
    const s = scenario(T0, [[0, 'tpl_upper_a'], [3, 'tpl_upper_b'], [5, 'tpl_easy_run']]);
    vi.setSystemTime(new Date(`${T0}T23:30:00+01:00`));
    const p = proposeReentry(input(s))!;
    expect(p).toBeDefined();
    expect(p.catchUp).toBeUndefined();
  });

  it('across a week and month boundary in Europe/Amsterdam', () => {
    // A Monday; Saturday and Sunday in February are missed, and the rest day is the Tuesday in March.
    const T = '2027-03-01';
    vi.setSystemTime(new Date(`${T}T00:30:00+01:00`));
    const s = scenario(T, [[-2, 'tpl_upper_a'], [-1, 'tpl_easy_run'], [0, 'tpl_upper_b'], [2, 'tpl_upper_a'], [4, 'tpl_easy_run']]);
    const p = proposeReentry(input(s))!;
    expect(p.catchUp).toEqual({ sessionId: `p-tpl_easy_run-2027-02-28`, name: name('tpl_easy_run'), fromDate: '2027-02-28', toDate: '2027-03-02' });
    const after = applyPlanChangeItems(reentryCatchUpItems(p.catchUp!), s.plan, undefined, { by: 'proposal', at: 'test' }).sessions;
    const moved = after.find((r) => r.id === p.catchUp!.sessionId)!;
    expect(moved).toMatchObject({ scheduledDate: '2027-03-02', weekStartDate: '2027-03-01', movedFromDate: '2027-02-28' });
  });

  it('a row you pinned yourself stays: then the training before it, or nothing', () => {
    // T-2 is a recovery run: upper body A would be too heavy next to upper body B of today (respectsHeavySpacing).
    const s = scenario(T0, DEFAULT_ROWS.map(([k, id]): [number, string] => [k, k === -2 ? 'tpl_recovery_run' : id]));
    const lock = { by: 'user' as const, at: `${s.t(-1)}T08:00:00.000Z` };
    const one = s.plan.map((r) => (r.scheduledDate === s.t(-1) ? { ...r, lock } : r));
    expect(proposeReentry(input(s, { plannedSessions: one }))!.catchUp).toMatchObject({ fromDate: s.t(-2), name: name('tpl_recovery_run') });
    const both = s.plan.map((r) => (r.scheduledDate === s.t(-1) || r.scheduledDate === s.t(-2) ? { ...r, lock } : r));
    expect(proposeReentry(input(s, { plannedSessions: both }))!.catchUp).toBeUndefined();
    // A rest day where the user put a training is no rest day.
    const mine = [...s.plan, ps('tpl_upper_b', s.t(1), { id: 'mijn', lock })];
    expect(proposeReentry(input(s, { plannedSessions: mine }))!.catchUp?.toDate).not.toBe(s.t(1));
  });

  it('Liever niet leaves everything as it is; with the setting off no catch up', () => {
    const s = scenario(T0);
    const before = JSON.stringify(s.plan);
    const id = proposeReentry(input(s))!.id;
    const all = computeAdvice(adviceInputs(s, { respondedIds: new Set([id]) }));
    expect(all.some((a) => a.ruleId === 'REENTRY')).toBe(false);
    // The proposal itself changes nothing in the planning.
    expect(JSON.stringify(s.plan)).toBe(before);
    expect(proposeReentry(input(s, { catchUp: false }))!.catchUp).toBeUndefined();
    const a = computeAdvice(adviceInputs(s, { reentry: { choice: 'three_quarters', catchUp: false } })).find((x) => x.ruleId === 'REENTRY');
    expect(a?.reentryCatchUp).toBeUndefined();
  });

  it('a fixed length goes along with the reentry', () => {
    const s = scenario(T0);
    const plan = s.plan.map((r) => (r.scheduledDate === s.t(-1) ? { ...r, plannedMinutes: 40 } : r));
    expect(proposeReentry(input(s, { plannedSessions: plan }))!.catchUp?.plannedMinutes).toBe(30);
  });
});
