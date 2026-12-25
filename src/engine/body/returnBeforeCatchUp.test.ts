(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';
// The return goes before catching up. Made-up story: today T is a Monday with the fixed recovery walk, the last
// training was twelve days earlier, then a period without a gym and two days ill. The three days before today have
// open trainings without a log. MISSED-CATCH-UP and REENTRY would both speak then, and only the return may show.

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';
import type { LeavePeriod } from '../../models/leave';
import type { IllnessEpisode } from '../../models/illness';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { adviceBusyIds, catchUpWaiting } from '../today/adviceShared';
import { planMissed } from '../week/missedTraining';
import { addDays, mondayOfWeek } from '../../utils/dates';

const { templates, program: base } = buildDefaultProgramData();
const program: Program = { ...base, startDate: '2026-11-16' };

let n = 0;
const ps = (templateId: string, scheduledDate: string): PlannedSession => ({
  id: `p${++n}-${scheduledDate}`, templateId, scheduledDate, weekStartDate: mondayOfWeek(scheduledDate), status: 'planned', order: 0,
});
const done = (s: PlannedSession): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: templates.find((t) => t.id === s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

function week(monday: string): PlannedSession[] {
  return [
    ps('tpl_herstel', monday),
    ps('tpl_upper_a', addDays(monday, 1)),
    ps('tpl_lower_a', addDays(monday, 2)),
    ps('tpl_easy_run', addDays(monday, 3)),
    ps('tpl_upper_b', addDays(monday, 4)),
    ps('tpl_hill_intervals', addDays(monday, 5)),
    ps('tpl_long_run', addDays(monday, 6)),
  ];
}

// A Monday.
const T = '2027-02-15';
const t = (k: number) => addDays(T, k);
const plan = ['2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22'].flatMap(week);
// Everything done up to and including T-12 (a Wednesday); nothing after it. The trainings of T-3 to T-1 are still
// open.
const logs = plan.filter((s) => s.scheduledDate <= t(-12) && s.templateId !== 'tpl_herstel').map(done);
const noGym: LeavePeriod = { id: 'weg', kind: 'no_gym', startDate: t(-10), endDate: t(-6) };
const ill: IllnessEpisode[] = [{ id: 'ziek', kind: 'above_neck', startDate: t(-5), endDate: t(-4) }];
const inputs = (over: Partial<AdviceInputs> = {}): AdviceInputs => ({
  logs, plannedSessions: plan, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(),
  asOf: T, illnessEpisodes: ill, leave: [noGym], restDay: 1, ...over,
});
const CATCH_UP = ['MISSED-CATCH-UP', 'SKIPPED-KEY-TO-REST', 'TEST-MAKE-ROOM'];

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(`${T}T09:00:00+01:00`)); });
afterEach(() => vi.useRealTimers());

describe('the easy return goes before catching up', () => {
  it('the shape: last training twelve days back, missed trainings the days before', () => {
    expect(logs.at(-1)!.completedDate).toBe(t(-12));
    const open = plan.filter((s) => s.scheduledDate >= t(-3) && s.scheduledDate < T && s.templateId !== 'tpl_herstel');
    expect(open.length).toBeGreaterThan(0);
    // With the return switched off there is a catch-up advice: otherwise the test proves nothing.
    const off = computeAdvice(inputs({ reentry: { choice: 'off' } }));
    expect(off.some((a) => a.ruleId === 'MISSED-CATCH-UP')).toBe(true);
  });

  it('the return stands on top, without catch-up advice beside it', () => {
    const all = computeAdvice(inputs());
    expect(all[0].ruleId).toBe('REENTRY');
    expect(all.some((a) => CATCH_UP.includes(a.ruleId))).toBe(false);
    // The question Niet gedaan? waits, just like behind a catch-up advice (useMissedTraining.ts).
    expect(all[0].heldCatchUpIds?.length).toBeGreaterThan(0);
    expect(catchUpWaiting(all)).toBe(true);
  });

  it('no silent side effect: what catching up would touch, no other proposal touches in its place', () => {
    const off = computeAdvice(inputs({ reentry: { choice: 'off' } }));
    const catchUpIds = new Set(off.filter((a) => CATCH_UP.includes(a.ruleId)).flatMap((a) => a.proposal?.changes.map((c) => c.plannedSessionId) ?? []));
    const rest = computeAdvice(inputs()).filter((a) => a.ruleId !== 'REENTRY');
    const after = rest.flatMap((a) => [a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])]).flatMap((p) => p?.changes ?? []);
    expect(after.some((c) => c.plannedSessionId && catchUpIds.has(c.plannedSessionId))).toBe(false);
  });

  it('after Liever niet on the return the catching up comes back', () => {
    const first = computeAdvice(inputs()).find((a) => a.ruleId === 'REENTRY')!;
    const all = computeAdvice(inputs({ respondedIds: new Set([first.id]) }));
    expect(all.some((a) => a.ruleId === 'REENTRY')).toBe(false);
    expect(all.some((a) => a.ruleId === 'MISSED-CATCH-UP')).toBe(true);
  });

  it('without a return the catching up is unchanged', () => {
    // No pause: everything done up to and including T-4, only the last three days are open.
    const busy = plan.filter((s) => s.scheduledDate <= t(-4) && s.templateId !== 'tpl_herstel').map(done);
    const plain = inputs({ logs: busy, illnessEpisodes: [], leave: [] });
    const all = computeAdvice(plain);
    expect(all.some((a) => a.ruleId === 'REENTRY')).toBe(false);
    const missed = all.filter((a) => a.ruleId === 'MISSED-CATCH-UP');
    expect(missed.length).toBeGreaterThan(0);
    expect(all.every((a) => !a.heldCatchUpIds)).toBe(true);
    // The same as with the return switched off: without a pause the choice plays no part.
    const shape = (list: typeof all) => JSON.stringify(list.map((a) => ({ ...a, proposal: a.proposal && { ...a.proposal, id: '', createdAt: '' } })));
    expect(shape(computeAdvice({ ...plain, reentry: { choice: 'off' } }))).toBe(shape(all));
  });

  it('with equal priority the return goes first, also for an id that comes earlier in the alphabet', () => {
    const all = computeAdvice(inputs());
    const reentry = all.find((a) => a.ruleId === 'REENTRY')!;
    const same = all.filter((a) => a.priority === reentry.priority);
    expect(same[0].ruleId).toBe('REENTRY');
  });

  it('Vanzelf overslaan leaves what the reentry holds, so that after Liever niet there is still something to catch up', () => {
    const advice = computeAdvice(inputs());
    const reentry = advice.find((a) => a.ruleId === 'REENTRY')!;
    const held = new Set(reentry.heldCatchUpIds);
    const missed = (busy: Set<string>) => planMissed({
      plannedSessions: plan, logs, templates, today: T, settings: { choice: 'auto', days: 1, link: false }, memory: {}, busy,
      illnessEpisodes: ill, leavePeriods: [noGym], programStart: program.startDate,
    });
    // Without holding them, Vanzelf overslaan would silently skip the missed trainings.
    expect(missed(new Set()).autoSkip.some((m) => held.has(m.session.id))).toBe(true);
    const plan2 = missed(adviceBusyIds(advice));
    expect(plan2.autoSkip.some((m) => held.has(m.session.id))).toBe(false);
    expect(plan2.item && held.has(plan2.item.session.id)).toBeFalsy();
    // After Liever niet on the return the catch-up advice is back, with the same trainings.
    const after = computeAdvice(inputs({ respondedIds: new Set([reentry.id]) })).find((a) => a.ruleId === 'MISSED-CATCH-UP')!;
    expect(new Set(after.proposal!.changes.map((c) => c.plannedSessionId))).toEqual(held);
  });

  it('no new test attempt during an open reentry; after Liever niet there is', () => {
    // A test run with much standing still, thirteen days back (before the pause), and hill intervals in five days.
    const test = {
      id: 'log-test', templateId: 'tpl_test_run', type: 'cardio', completedDate: t(-13), completedAt: `${t(-13)}T10:00:00Z`, variant: 'full', durationMinutes: 36, rpe: 9, source: 'manual',
      cardioData: { durationMinutes: 36, distanceKm: 6, source: 'manual' },
      bestEffort: { km: 5, minutes: 27.25, wholeKm: 6, wholeMinutes: 36, accepted: true, v: 2, stops: 5, stoppedSec: 124 },
    } as SessionLog;
    const withTest = (over: Partial<AdviceInputs> = {}) => computeAdvice(inputs({ logs: [...logs, test], ...over }));
    const open = withTest();
    const reentry = open.find((a) => a.ruleId === 'REENTRY')!;
    expect(reentry).toBeDefined();
    expect(open.some((a) => a.ruleId === 'TEST-RETRY')).toBe(false);
    expect(withTest({ respondedIds: new Set([reentry.id]) }).some((a) => a.ruleId === 'TEST-RETRY')).toBe(true);
  });
});
