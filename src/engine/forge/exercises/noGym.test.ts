import { describe, it, expect } from 'vitest';
import { planPass, type PlanPassContext } from '../../planning/planPass';
import { planLeaveChange, type LeavePlan } from '../../week/leaveProposal';
import { applyPlanChangeItems, staleItems } from '../../planning/proposalEngine';
import { isLeavePeriod, leaveDays, leaveLabelOn, lightDays } from '../../week/leave';
import { BODYWEIGHT_TEMPLATE_ID, applyNoGymDays } from './noGym';
import { NO_GYM_ADVICE, resolveNoGym } from './noGymDetails';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { LeavePeriod, NoGymDetails } from '../../../models/leave';
import type { PlannedSession, SessionLog } from '../../../models/training';
import type { Program } from '../../../models/program';
import { PHASE_WAVE_START } from '../../planning/programLayout';
import { addDays, daysBetween } from '../../../utils/dates';
import { templateSport } from '../../history/sports';
import { migrateLeavePeriods } from '../../../storage/core/migrationsPlanning';
import { editedPeriod, leaveEditScope, leaveKey } from '../../week/leaveEdit';

// A made-up week from Monday: easy run, upper body A, legs A, rest day, upper body B, hill intervals, long run.
const { templates } = buildDefaultProgramData();
// A Wednesday.
const TODAY = '2026-10-21';
const MONDAY = '2026-10-26';
const GOAL_DAY = '2027-08-01';
const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const WEEKS = Array.from({ length: 5 }, (_, i) => addDays(MONDAY, i * 7));
const plan: PlannedSession[] = WEEKS.flatMap(week);
// A Monday.
const NEXT = addDays(MONDAY, 7);

const noGym = (startDate: string, endDate: string, details?: Partial<NoGymDetails>): LeavePeriod => ({
  id: `leave-nogym-${startDate}`, kind: 'no_gym', startDate, endDate, ...(details ? { noGym: { ...NO_GYM_ADVICE, ...details } } : {}),
});

function context(leave: LeavePeriod[], over: Partial<PlanPassContext> = {}): PlanPassContext {
  let n = 0;
  return { today: TODAY, logs: [], templates, program: null, blocks: [], restDay: 4, goalDay: GOAL_DAY, newId: () => `new-${n++}`, leave, until: '2026-12-31', ...over };
}
const run = (sessions: PlannedSession[], leave: LeavePeriod[], over: Partial<PlanPassContext> = {}) => planPass(sessions, context(leave, over));
const open = (list: PlannedSession[]) => list.filter((s) => s.status !== 'skipped');
const on = (list: PlannedSession[], date: string) => open(list).filter((s) => s.scheduledDate === date).map((s) => s.templateId).sort();
const bodyweightDays = (list: PlannedSession[]) => open(list).filter((s) => s.templateId === BODYWEIGHT_TEMPLATE_ID).map((s) => s.scheduledDate).sort();
const runsIn = (list: PlannedSession[], from: string, to: string) =>
  open(list).filter((s) => s.scheduledDate >= from && s.scheduledDate <= to && templateSport(templates.find((t) => t.id === s.templateId)!) === 'running');

const input = (mode: 'add' | 'remove', p: LeavePeriod, existing: LeavePeriod[], sessions: PlannedSession[], over: Partial<PlanPassContext> = {}, logs: SessionLog[] = [], replaces?: LeavePeriod, mountainGoal?: boolean) =>
  planLeaveChange({ mode, period: p, existing, sessions, logs, templates, today: over.today ?? TODAY, ...(replaces ? { replaces } : {}), ...(mountainGoal ? { mountainGoal } : {}), context: (periods) => context(periods, { logs, ...over }) });
let accepted = 0;
const accept = (p: LeavePlan, sessions: PlannedSession[]) =>
  applyPlanChangeItems(p.proposal.changes, sessions, () => `accepted-${accepted++}`, { by: 'proposal', proposalId: p.proposal.id, at: '2026-10-21T08:00:00.000Z' });

describe('the period itself', () => {
  it('is a fourth kind, with the advice when the choices are missing', () => {
    const p = noGym('2026-11-02', '2026-11-08');
    expect(isLeavePeriod(p)).toBe(true);
    expect(resolveNoGym(p)).toEqual({ amount: 'light', strength: 'bodyweight', hills: false });
    expect(isLeavePeriod({ ...p, noGym: { amount: 'veel' } })).toBe(false);
    expect(leaveLabelOn('2026-11-03', [p])).toMatchObject({ kind: 'nogym', title: 'Zonder sportschool', line: 'Lopen, eigen gewicht' });
    expect(leaveLabelOn('2026-11-03', [noGym('2026-11-02', '2026-11-08', { hills: true })])?.line).toBe('Lopen, eigen gewicht, rustig heuvels op');
  });

  it('a trek, a vacation and a day off in the same period: the strictest counts', () => {
    const p = noGym('2026-11-02', '2026-11-08');
    const trek: LeavePeriod = { id: 'trek', kind: 'trek', startDate: '2026-11-06', endDate: '2026-11-07' };
    const free: LeavePeriod = { id: 'free', kind: 'free_days', startDate: '2026-11-02', endDate: '2026-11-03' };
    const days = leaveDays([p, trek, free]);
    expect(days.get('2026-11-02')?.kind).toBe('nogym');
    expect(days.get('2026-11-06')?.kind).toBe('trek');
    // The day before and after the trek stays light, also without a gym.
    expect([...lightDays([p, trek, free], days).keys()].sort()).toEqual(['2026-11-05', '2026-11-08']);
  });

  it('a back-up without the new kind reads as usual; broken choices drop out and are counted', () => {
    const old = [{ id: 'a', kind: 'no_training', startDate: '2026-11-02', endDate: '2026-11-04' }];
    expect(migrateLeavePeriods(old)).toEqual({ periods: old, skipped: 0 });
    const ok = noGym('2026-11-02', '2026-11-08', { amount: 'normal' });
    expect(migrateLeavePeriods([ok])).toEqual({ periods: [ok], skipped: 0 });
    const damaged = { ...noGym('2026-11-02', '2026-11-08'), noGym: { amount: 'veel', strength: 'drop', hills: true } };
    const read = migrateLeavePeriods([damaged]);
    expect(read.periods).toEqual([noGym('2026-11-02', '2026-11-08')]);
    expect(read.skipped).toBe(1);
    // Choices on another kind of period do not belong there.
    expect(migrateLeavePeriods([{ ...old[0], noGym: NO_GYM_ADVICE }]).periods).toEqual(old);
  });
});

describe('the planning in a period without a gym', () => {
  it('a whole week, Licht: running twice, short; strength becomes bodyweight', () => {
    const p = noGym(NEXT, addDays(NEXT, 6));
    const result = run(plan, [p]);
    const runs = runsIn(result.sessions, NEXT, addDays(NEXT, 6));
    expect(runs.map((s) => s.templateId).sort()).toEqual(['tpl_easy_run', 'tpl_long_run']);
    // Shorter than at home: the short version.
    for (const s of runs) expect(s.plannedMinutes).toBe(templates.find((t) => t.id === s.templateId)!.durationVariants.short);
    // No gym: all three strength trainings became own weight.
    expect(open(result.sessions).filter((s) => s.scheduledDate >= NEXT && s.scheduledDate <= addDays(NEXT, 6) && ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'].includes(s.templateId))).toEqual([]);
    // Own weight never on two days in a row: legs A and upper body B get another day.
    const bw = bodyweightDays(result.sessions);
    expect(bw.length).toBe(3);
    expect(bw[0]).toBe(addDays(NEXT, 1));
    for (let i = 1; i < bw.length; i++) expect(daysBetween(bw[i - 1], bw[i])).toBeGreaterThanOrEqual(2);
    // No walk or trek is added.
    expect(open(result.sessions).some((s) => ['tpl_mountain_hike', 'tpl_hike_day_one', 'tpl_ruck_walk'].includes(s.templateId))).toBe(false);
    // The weeks around it stay as they were.
    for (const m of [MONDAY, addDays(NEXT, 7)]) expect(result.sessions.filter((s) => s.weekStartDate === m)).toEqual(plan.filter((s) => s.weekStartDate === m));
  });

  it('Gewoon: your running trainings stay as planned, the hard ones too and without a shorter version; without bodyweight strength lapses', () => {
    const p = noGym(NEXT, addDays(NEXT, 6), { amount: 'normal', strength: 'drop' });
    const result = run(plan, [p]);
    const runs = runsIn(result.sessions, NEXT, addDays(NEXT, 6));
    expect(runs.map((s) => s.templateId).sort()).toEqual(['tpl_easy_run', 'tpl_hill_intervals', 'tpl_long_run']);
    for (const s of runs) { expect(s.plannedMinutes).toBeUndefined(); expect(s.leave).toBeUndefined(); }
    expect(open(result.sessions).some((s) => s.templateId === BODYWEIGHT_TEMPLATE_ID)).toBe(false);
    expect(open(result.sessions).filter((s) => s.scheduledDate >= NEXT && s.scheduledDate <= addDays(NEXT, 6) && templates.find((t) => t.id === s.templateId)?.type === 'strength')).toEqual([]);
  });

  it('across a week boundary: at most running twice per week', () => {
    // From a Friday up to and including the Tuesday after.
    const p = noGym('2026-10-30', '2026-11-03');
    const result = run(plan, [p]);
    expect(runsIn(result.sessions, '2026-10-30', '2026-11-01').length).toBe(2);
    expect(runsIn(result.sessions, '2026-11-02', '2026-11-03').length).toBe(1);
    // The hill intervals of Saturday become an easy run.
    expect(on(result.sessions, '2026-10-31')).toEqual(['tpl_easy_run']);
    // Upper body A of Tuesday does not fit: legs A is in the gym again on Wednesday, and 48 hours belong in between.
    // Own weight comes on Monday.
    expect(on(result.sessions, '2026-11-03')).toEqual([]);
    expect(on(result.sessions, '2026-11-02')).toEqual([BODYWEIGHT_TEMPLATE_ID, 'tpl_easy_run']);
  });

  it('today does not count as past yet; yesterday stays as it was', () => {
    // A Tuesday.
    const today = '2026-11-03';
    const p = noGym('2026-11-02', '2026-11-04');
    const result = run(plan, [p], { today });
    expect(on(result.sessions, '2026-11-02')).toEqual(['tpl_easy_run']);
    expect(result.sessions.find((s) => s.id === `${NEXT}-0`)?.plannedMinutes).toBeUndefined();
    expect(on(result.sessions, today)).toEqual([BODYWEIGHT_TEMPLATE_ID]);
  });

  it('a session with a log stays and counts for running twice', () => {
    const logs: SessionLog[] = [{ id: 'log1', plannedSessionId: `${NEXT}-0`, templateId: 'tpl_easy_run', type: 'cardio', completedDate: NEXT, completedAt: `${NEXT}T08:00:00.000Z`, variant: 'full', durationMinutes: 35, source: 'manual' }];
    const today = NEXT;
    const p = noGym(NEXT, addDays(NEXT, 6));
    const result = run(plan, [p], { today, logs });
    expect(result.sessions.find((s) => s.id === `${NEXT}-0`)).toEqual(plan.find((s) => s.id === `${NEXT}-0`));
    // The long run stays, the hill intervals go.
    expect(runsIn(result.sessions, NEXT, addDays(NEXT, 6)).map((s) => s.templateId).sort()).toEqual(['tpl_easy_run', 'tpl_long_run']);
  });

  it('a test stays and counts for running twice', () => {
    // Tests the step itself, because without a race block the planning turns a loose test into an ordinary run.
    const withTest = plan.map((s) => (s.id === `${NEXT}-5` ? { ...s, templateId: 'tpl_test_run' } : s));
    const r = applyNoGymDays({ sessions: withTest, days: leaveDays([noGym(NEXT, addDays(NEXT, 6))]), today: TODAY, goalDay: GOAL_DAY, templates, logged: new Set(), newId: () => 'x' });
    expect(r.sessions.find((s) => s.id === `${NEXT}-5`)).toEqual(withTest.find((s) => s.id === `${NEXT}-5`));
    expect(runsIn(r.sessions, NEXT, addDays(NEXT, 6)).map((s) => s.templateId).sort()).toEqual(['tpl_long_run', 'tpl_test_run']);
  });

  it('a trek and a day off in the same period', () => {
    const p = noGym(NEXT, addDays(NEXT, 6));
    const trek: LeavePeriod = { id: 'trek', kind: 'trek', startDate: addDays(NEXT, 5), endDate: addDays(NEXT, 6) };
    const free: LeavePeriod = { id: 'free', kind: 'free_days', startDate: addDays(NEXT, 2), endDate: addDays(NEXT, 2) };
    const result = run(plan, [p, trek, free]);
    // The days of the trek only hold their walk.
    expect(on(result.sessions, addDays(NEXT, 5))).toEqual(['tpl_mountain_hike']);
    expect(on(result.sessions, addDays(NEXT, 6))).toEqual(['tpl_mountain_hike']);
    // On the free day the rule without a gym holds: no backpack walk is added, and no leg strength in the gym.
    expect(on(result.sessions, addDays(NEXT, 2))).not.toContain('tpl_ruck_walk');
    expect(on(result.sessions, addDays(NEXT, 2))).not.toContain('tpl_lower_a');
    const again = run(result.sessions, [p, trek, free]);
    expect(again.repairs).toEqual([]);
  });

  it('is quiet on a second round', () => {
    for (const details of [undefined, { amount: 'normal' as const }, { strength: 'drop' as const }]) {
      const p = noGym('2026-10-30', '2026-11-08', details);
      const first = run(plan, [p]);
      const again = run(first.sessions, [p]);
      expect(again.repairs).toEqual([]);
      expect(again.sessions).toEqual(first.sessions);
    }
  });

  it('without a goal: no mountain trek, walking day or backpack added', () => {
    const result = run(plan, [noGym(NEXT, addDays(NEXT, 6))], { goalDay: undefined, program: null });
    const added = result.sessions.filter((s) => !plan.some((o) => o.id === s.id));
    expect(added.length).toBeGreaterThan(0);
    for (const s of added) expect([BODYWEIGHT_TEMPLATE_ID, 'tpl_easy_run']).toContain(s.templateId);
  });

  it('the step itself touches nothing without a period', () => {
    const r = applyNoGymDays({ sessions: plan, days: leaveDays([]), today: TODAY, templates, logged: new Set(), newId: () => 'x' });
    expect(r.sessions).toBe(plan);
    expect(r.repairs).toEqual([]);
  });
});

describe('as a proposal with Akkoord', () => {
  it('changes nothing before Akkoord, and after Akkoord the planning is quiet', () => {
    const p = noGym(NEXT, addDays(NEXT, 6), { hills: true });
    const before = JSON.stringify(plan);
    const proposal = input('add', p, [], plan);
    expect(JSON.stringify(plan)).toBe(before);
    expect(proposal.proposal.trigger).toBe('leave_added');
    expect(proposal.proposal.issue).toMatch(/^Zonder sportschool, /);
    expect(proposal.proposal.changes.every((c) => !!c.reason)).toBe(true);
    expect(proposal.notes.some((n) => n.startsWith('Heuvels in de buurt'))).toBe(true);
    const applied = accept(proposal, plan);
    expect(applied.unsupported).toEqual([]);
    // Light: the hill intervals of Saturday go (two runs). The easy run of Monday becomes the hill training of the
    // week, and the long run of the Sunday before is one day earlier, so it is an easy hill run instead of sprints.
    expect(applied.sessions.find((s) => s.scheduledDate === addDays(NEXT, 5) && s.status !== 'skipped' && s.templateId === 'tpl_hill_intervals')).toBeUndefined();
    const hill = applied.sessions.find((s) => s.scheduledDate === NEXT && s.status !== 'skipped' && s.leave?.role === 'placed');
    expect(hill).toMatchObject({ templateId: 'tpl_hill_easy', plannedMinutes: 25 });
    expect(proposal.proposal.changes.find((c) => c.action === 'add' && c.toDate === NEXT)?.reason).toMatch(/^Heuvels in de buurt: een rustige heuvelloop in plaats van Rustige duurloop, sprints hebben 48 uur nodig/);
    const again = run(applied.sessions, proposal.periodsAfter);
    expect(again.repairs).toEqual([]);
    expect(again.sessions).toEqual(applied.sessions);
  });

  it('removing puts everything back as it was', () => {
    const p = noGym('2026-10-30', '2026-11-08', { amount: 'normal' });
    const added = accept(input('add', p, [], plan), plan).sessions;
    const removed = accept(input('remove', p, [p], added), added).sessions;
    const back = open(removed).map((s) => [s.id, s.templateId, s.scheduledDate, s.plannedMinutes ?? null]);
    expect(back.sort()).toEqual(plan.map((s) => [s.id, s.templateId, s.scheduledDate, null]).sort());
    expect(open(removed).every((s) => !s.leave)).toBe(true);
  });

  it('turning a vacation into without a gym: one proposal', () => {
    const holiday: LeavePeriod = { id: 'h1', kind: 'no_training', startDate: NEXT, endDate: addDays(NEXT, 6) };
    const withHoliday = accept(input('add', holiday, [], plan), plan).sessions;
    const changed: LeavePeriod = { ...holiday, kind: 'no_gym' };
    const proposal = input('add', changed, [holiday], withHoliday, {}, [], holiday);
    expect(proposal.periodsAfter).toEqual([changed]);
    const applied = accept(proposal, withHoliday).sessions;
    expect(runsIn(applied, NEXT, addDays(NEXT, 6)).length).toBe(2);
    expect(open(applied).some((s) => s.templateId === BODYWEIGHT_TEMPLATE_ID)).toBe(true);
  });

  it('all or nothing: if the planning changed meanwhile, the proposal no longer fits', () => {
    const p = noGym(NEXT, addDays(NEXT, 6));
    const proposal = input('add', p, [], plan);
    const meanwhile = plan.map((s) => (s.id === `${NEXT}-1` ? { ...s, scheduledDate: addDays(NEXT, 2) } : s));
    expect(staleItems(proposal.proposal.changes, meanwhile).length).toBeGreaterThan(0);
    // The calculation itself writes nothing.
    expect(staleItems(proposal.proposal.changes, plan)).toEqual([]);
  });
});

describe('bijwerken', () => {
  it('another choice is a proposal, and the key of the planning sees it', () => {
    const p = noGym(NEXT, addDays(NEXT, 6));
    const normal = editedPeriod(p, { kind: 'no_gym', startDate: p.startDate, endDate: p.endDate, note: '', noGym: { ...NO_GYM_ADVICE, amount: 'normal' } });
    expect(leaveEditScope(p, normal)).toBe('plan');
    expect(JSON.stringify(leaveKey([p]))).not.toBe(JSON.stringify(leaveKey([normal])));
    // With "Heuvels in de buurt" one run per week is a hill training, so this is a proposal too.
    const hills = editedPeriod(p, { kind: 'no_gym', startDate: p.startDate, endDate: p.endDate, note: '', noGym: { ...NO_GYM_ADVICE, hills: true } });
    expect(leaveEditScope(p, hills)).toBe('plan');
    expect(JSON.stringify(leaveKey([p]))).not.toBe(JSON.stringify(leaveKey([hills])));
    // A vacation that turns into a period without a gym gets the advice.
    const holiday: LeavePeriod = { id: 'h', kind: 'no_training', startDate: NEXT, endDate: NEXT };
    expect(editedPeriod(holiday, { kind: 'no_gym', startDate: NEXT, endDate: NEXT, note: '' }).noGym).toEqual(NO_GYM_ADVICE);
  });
});

describe('after the review', () => {
  const USER = { by: 'user' as const, at: '2026-10-21T08:00:00.000Z' };

  it('a run made shorter that you moved yourself gets its own length back on removal, the long endurance run too', () => {
    const p = noGym(NEXT, addDays(NEXT, 6));
    const added = accept(input('add', p, [], plan), plan).sessions;
    const easy = added.find((s) => s.id === `${NEXT}-0`)!;
    const long = added.find((s) => s.id === `${NEXT}-6`)!;
    expect(easy.plannedMinutes).toBe(20);
    expect(long.leave?.shortened).toBe(true);
    // After that you move them yourself.
    const moved = added.map((s) => (s.id === easy.id ? { ...s, scheduledDate: addDays(NEXT, 1), status: 'moved' as const, lock: USER } : s.id === long.id ? { ...s, scheduledDate: addDays(NEXT, 5), status: 'moved' as const, lock: USER } : s));
    const removal = input('remove', p, [p], moved);
    const removed = accept(removal, moved).sessions;
    for (const [sid, day] of [[easy.id, addDays(NEXT, 1)], [long.id, addDays(NEXT, 5)]] as const) {
      const s = removed.find((o) => o.id === sid)!;
      expect(s.scheduledDate).toBe(day);
      expect(s.plannedMinutes).toBeUndefined();
      expect(s.leave).toBeUndefined();
      expect(s.lock?.by).toBe('user');
    }
    expect(removal.proposal.changes.filter((c) => c.action === 'keep' && c.restore).length).toBe(2);
  });

  it('what is fixed in the period is stated as a line in the proposal', () => {
    const locked = plan.map((s) => (s.id === `${NEXT}-1` || s.id === `${NEXT}-0` ? { ...s, lock: USER } : s));
    const proposal = input('add', noGym(NEXT, addDays(NEXT, 6)), [], locked);
    const upper = templates.find((t) => t.id === 'tpl_upper_a')!.name;
    expect(proposal.notes.some((n) => n.startsWith(`${upper} op `) && n.endsWith('staat vast. Die blijft staan, ook zonder sportschool.'))).toBe(true);
    expect(proposal.notes.some((n) => n.includes('staat vast. Die blijft staan en telt mee voor je twee keer lopen.'))).toBe(true);
  });

  it('a run in the past of the period without a log does not count for running twice', () => {
    // A Wednesday; the run of Monday did not happen.
    const today = addDays(NEXT, 2);
    const result = run(plan, [noGym(NEXT, addDays(NEXT, 6))], { today });
    expect(runsIn(result.sessions, today, addDays(NEXT, 6)).length).toBe(2);
    expect(on(result.sessions, addDays(NEXT, 5))).toContain('tpl_easy_run');
  });

  it('if there is already an easy run on that day, the hard run lapses and the reason says so', () => {
    const extra: PlannedSession = { id: 'extra-easy', templateId: 'tpl_easy_run', scheduledDate: addDays(NEXT, 5), weekStartDate: NEXT, status: 'planned', order: 9 };
    const r = applyNoGymDays({ sessions: [...plan, extra], days: leaveDays([noGym(addDays(NEXT, 5), addDays(NEXT, 5))]), today: TODAY, goalDay: GOAL_DAY, templates, logged: new Set(), newId: () => 'x' });
    expect(r.repairs.find((x) => x.sessionId === `${NEXT}-5`)?.reason).toMatch(/vervalt, er staat die dag al een rustige loop/);
    expect(r.repairs.some((x) => x.added && x.from === addDays(NEXT, 5) && r.sessions.find((s) => s.id === x.sessionId)?.templateId === 'tpl_easy_run')).toBe(false);
  });

  it('hills: good for the mountains only with a mountain goal as main goal', () => {
    const p = noGym(NEXT, addDays(NEXT, 6), { hills: true });
    const hillLine = (mountain: boolean) => input('add', p, [], plan, {}, [], undefined, mountain).notes.find((n) => n.startsWith('Heuvels in de buurt'));
    expect(hillLine(false)).not.toMatch(/bergen/);
    expect(hillLine(true)).toMatch(/Goed voor je benen in de bergen\./);
  });
});

describe('changing a period after the second review', () => {
  const USER = { by: 'user' as const, at: '2026-10-21T08:00:00.000Z' };
  const p = noGym(NEXT, addDays(NEXT, 6));
  const EASY = `${NEXT}-0`;
  // Added, and after that you move the shortened run from Monday to Tuesday.
  const setup = () => {
    const added = accept(input('add', p, [], plan), plan).sessions;
    return added.map((s) => (s.id === EASY ? { ...s, scheduledDate: addDays(NEXT, 1), status: 'moved' as const, lock: USER } : s));
  };
  const change = (next: LeavePeriod) => {
    const moved = setup();
    const proposal = input('add', next, [p], moved, {}, [], p);
    return { proposal, applied: accept(proposal, moved).sessions.find((s) => s.id === EASY)! };
  };

  it('extending: the day is still within the period, the run stays short and keeps the mark', () => {
    const { proposal, applied } = change({ ...p, endDate: addDays(NEXT, 9) });
    expect(applied.plannedMinutes).toBe(20);
    expect(applied.leave).toMatchObject({ periodId: p.id, shortened: true });
    expect(applied.lock?.by).toBe('user');
    expect(proposal.proposal.changes.some((c) => c.plannedSessionId === EASY)).toBe(false);
  });

  it('shortening: the day no longer falls in it, the run gets its length back on your day', () => {
    const { applied } = change({ ...p, startDate: addDays(NEXT, 3) });
    expect(applied.plannedMinutes).toBeUndefined();
    expect(applied.scheduledDate).toBe(addDays(NEXT, 1));
    expect(applied.leave).toBeUndefined();
    expect(applied.lock?.by).toBe('user');
  });

  it('another kind: a vacation makes nothing shorter, the length comes back', () => {
    const { applied } = change({ id: p.id, kind: 'no_training', startDate: p.startDate, endDate: p.endDate });
    expect(applied.plannedMinutes).toBeUndefined();
    expect(applied.scheduledDate).toBe(addDays(NEXT, 1));
  });

  it('getting a length back is outdated when the run meanwhile got another length', () => {
    const moved = setup();
    const removal = input('remove', p, [p], moved);
    const keep = removal.proposal.changes.find((c) => c.plannedSessionId === EASY)!;
    expect(keep).toMatchObject({ action: 'keep', restore: true, plannedMinutes: 20 });
    // Its own reason, not that of the rest after a trek.
    expect(keep.reason).toMatch(/weer op zijn gewone lengte\. De korte versie hoorde bij je periode zonder sportschool\.$/);
    expect(keep.reason).not.toContain('72 uur');
    expect(staleItems(removal.proposal.changes, moved)).toEqual([]);
    expect(staleItems(removal.proposal.changes, moved.map((s) => (s.id === EASY ? { ...s, plannedMinutes: 30 } : s)))).toEqual([keep]);
  });
});

describe('Heuvels in de buurt: one run per week is a hill training', () => {
  const S = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOf(date), status: 'planned', order: 0 });
  const mondayOf = (d: string) => addDays(d, -((new Date(`${d}T12:00:00`).getDay() + 6) % 7));
  const step = (sessions: PlannedSession[], p: LeavePeriod, over: Partial<Parameters<typeof applyNoGymDays>[0]> = {}) =>
    applyNoGymDays({ sessions, days: leaveDays([p]), today: TODAY, goalDay: GOAL_DAY, templates, logged: new Set(), newId: (() => { let n = 0; return () => `h-${n++}`; })(), ...over });
  const placed = (r: ReturnType<typeof step>) => r.sessions.filter((s) => s.leave?.role === 'placed' && s.status !== 'skipped');
  // An easy run on Monday and nothing on the Sunday before, so sprints fit.
  const base = [S('e1', 'tpl_easy_run', NEXT)];

  it('an easy run becomes hill sprints when the legs are fresh, with the reason', () => {
    const p = noGym(NEXT, addDays(NEXT, 2), { amount: 'normal', hills: true });
    const r = step(base, p);
    const hill = placed(r);
    expect(hill.map((s) => s.templateId)).toEqual(['tpl_hills_descent']);
    expect(hill[0].scheduledDate).toBe(NEXT);
    expect(r.repairs.find((x) => x.added)?.reason).toBe('Heuvels in de buurt: heuvelsprints in plaats van Rustige duurloop, één heuveltraining per week.');
    // Normal: the ordinary length, not the short version.
    expect(hill[0].plannedMinutes).toBeUndefined();
    // A second time changes nothing.
    expect(step(r.sessions, p).repairs).toEqual([]);
  });

  it('Licht: the hill training is the short version', () => {
    const hill = placed(step(base, noGym(NEXT, addDays(NEXT, 2), { hills: true })));
    expect(hill[0]).toMatchObject({ templateId: 'tpl_hills_descent', plannedMinutes: templates.find((t) => t.id === 'tpl_hills_descent')!.durationVariants.short });
  });

  it('a complaint at a knee or leg at Matig or worse: the easy hill run, with one sentence why', () => {
    const r = step(base, noGym(NEXT, addDays(NEXT, 2), { amount: 'normal', hills: true }), { legComplaint: true });
    expect(placed(r).map((s) => s.templateId)).toEqual(['tpl_hill_easy']);
    expect(r.repairs.find((x) => x.added)?.reason).toBe('Heuvels in de buurt: een rustige heuvelloop in plaats van Rustige duurloop, je klacht aan een knie of been is Matig of erger, dus geen afdalen in tempo.');
  });

  it('a light week (base phase, taper or rest week): the easy hill run', () => {
    const r = step(base, noGym(NEXT, addDays(NEXT, 2), { amount: 'normal', hills: true }), { gentleWeek: () => true });
    expect(placed(r).map((s) => s.templateId)).toEqual(['tpl_hill_easy']);
    expect(r.repairs.find((x) => x.added)?.reason).toMatch(/in deze week passen geen sprints\.$/);
  });

  it('every week of a beginner\'s build-up: the easy hill run, also through the whole plan', () => {
    const leave = [noGym(NEXT, addDays(NEXT, 2), { amount: 'normal', hills: true })];
    const hills = (id: string, weeksBefore: number) => {
      const program = { id: 'p', name: 'p', startDate: addDays(NEXT, -7 * weeksBefore), phases: [{ id, name: 'x', order: 1, weekCount: 8 }] } as unknown as Program;
      return planPass(base, context(leave, { program })).sessions.filter((s) => s.leave?.role === 'placed' && s.status !== 'skipped').map((s) => s.templateId);
    };
    expect(hills('phase_2', 1)).toEqual(['tpl_hills_descent']);
    for (const weeksBefore of [1, 3]) expect(hills(PHASE_WAVE_START, weeksBefore)).toEqual(['tpl_hill_easy']);
  });

  it('48 hours after a leg-heavy day: no sprints, but the easy hill run', () => {
    // The long run of Sunday is one day before the run of Monday.
    const r = step([...base, S('long0', 'tpl_long_run', addDays(NEXT, -1))], noGym(NEXT, addDays(NEXT, 2), { amount: 'normal', hills: true }));
    expect(placed(r).map((s) => s.templateId)).toEqual(['tpl_hill_easy']);
    expect(r.repairs.find((x) => x.added)?.reason).toMatch(/sprints hebben 48 uur nodig na een beenzware dag\.$/);
  });

  it('a hill training that is in the period stays the hill training; no second one is added', () => {
    const r = step([S('h1', 'tpl_hill_intervals', NEXT), S('e2', 'tpl_easy_run', addDays(NEXT, 1))], noGym(NEXT, addDays(NEXT, 2), { amount: 'normal', hills: true }));
    expect(r.repairs).toEqual([]);
  });

  describe('no run that can become a hill training: one easy hill run added', () => {
    const p = noGym(NEXT, addDays(NEXT, 2), { amount: 'normal', hills: true });
    const longOnly = [S('l1', 'tpl_long_run', NEXT)];

    it('comes on the free day with 48 hours from the long endurance run, with one sentence why, and a second round does nothing', () => {
      const r = step(longOnly, p);
      expect(placed(r).map((s) => [s.templateId, s.scheduledDate])).toEqual([['tpl_hill_easy', addDays(NEXT, 2)]]);
      expect(r.repairs.find((x) => x.added)?.reason).toBe('Heuvels in de buurt: een rustige heuvelloop erbij, er staat in je periode geen loop die een heuveltraining kan worden.');
      expect(step(r.sessions, p).repairs).toEqual([]);
    });

    it('without Heuvels on nothing is added', () => {
      expect(step(longOnly, noGym(NEXT, addDays(NEXT, 2), { amount: 'normal' })).repairs).toEqual([]);
    });

    it('skipping or moving what the proposal itself put there gives no new hill run', () => {
      const r = step(longOnly, p);
      const skipped = r.sessions.map((s) => (s.leave?.role === 'placed' ? { ...s, status: 'skipped' as const } : s));
      expect(step(skipped, p).repairs).toEqual([]);
      const moved = r.sessions.map((s) => (s.leave?.role === 'placed' ? { ...s, scheduledDate: addDays(NEXT, 10) } : s));
      expect(step(moved, p).repairs).toEqual([]);
      // Also hill sprints that the proposal itself placed and that you skipped.
      const sprint = step(base, p);
      const sprintSkipped = sprint.sessions.map((s) => (s.leave?.role === 'placed' ? { ...s, status: 'skipped' as const } : s));
      expect(step(sprintSkipped, p).repairs).toEqual([]);
    });

    it('a hill training you skipped yourself yields no hill run, not on that day either', () => {
      const r = step([{ ...S('h1', 'tpl_hill_intervals', NEXT), status: 'skipped' }, S('l1', 'tpl_long_run', addDays(NEXT, 2))], p);
      expect(r.repairs).toEqual([]);
    });

    it('not just before a test or race', () => {
      const r = step([...longOnly, S('r1', 'tpl_race', addDays(NEXT, 3))], p);
      expect(placed(r)).toEqual([]);
    });

    it('with a complaint at a knee or leg the sentence names both', () => {
      const r = step(longOnly, p, { legComplaint: true });
      expect(r.repairs.find((x) => x.added)?.reason).toBe('Heuvels in de buurt: een rustige heuvelloop erbij, want er staat in je periode geen loop die een heuveltraining kan worden, en je klacht aan een knie of been is Matig of erger, dus zonder afdalen in tempo.');
    });
  });

  it('without Heuvels in de buurt it stays with the tip, nothing changes', () => {
    expect(step(base, noGym(NEXT, addDays(NEXT, 2), { amount: 'normal' })).repairs).toEqual([]);
  });
});

describe('Eigen gewicht never two days in a row', () => {
  const S = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: NEXT, status: 'planned', order: 0 });
  const step = (sessions: PlannedSession[], p: LeavePeriod, over: Partial<Parameters<typeof applyNoGymDays>[0]> = {}) =>
    applyNoGymDays({ sessions, days: leaveDays([p]), today: TODAY, goalDay: GOAL_DAY, templates, logged: new Set(), newId: (() => { let n = 0; return () => `b-${n++}`; })(), ...over });

  it('two strength days in a row: the second gets another day', () => {
    const p = noGym(NEXT, addDays(NEXT, 6));
    const r = step([S('u', 'tpl_upper_a', addDays(NEXT, 1)), S('l', 'tpl_lower_a', addDays(NEXT, 2))], p);
    const bw = r.sessions.filter((s) => s.templateId === BODYWEIGHT_TEMPLATE_ID && s.status !== 'skipped').map((s) => s.scheduledDate).sort();
    expect(bw).toEqual([addDays(NEXT, 1), addDays(NEXT, 3)]);
    expect(r.repairs.find((x) => x.added && x.to === addDays(NEXT, 3))?.reason).toMatch(/een andere dag voor 48 uur tussen je krachtsessies\.$/);
  });

  it('if no day fits, it lapses with that reason', () => {
    const p = noGym(NEXT, addDays(NEXT, 2));
    const r = step([S('u', 'tpl_upper_a', addDays(NEXT, 1)), S('l', 'tpl_lower_a', addDays(NEXT, 2))], p);
    expect(r.sessions.filter((s) => s.templateId === BODYWEIGHT_TEMPLATE_ID && s.status !== 'skipped').length).toBe(1);
    const gone = r.repairs.find((x) => x.sessionId === 'l' && x.removed);
    expect(gone?.reason).toBe('Geen sportschool: Benen A (zwaar) vervalt. Een sessie met je eigen gewicht past niet, want tussen twee krachtsessies zit minstens 48 uur.');
  });

  it('a strength session at home in the gym the day after counts', () => {
    // The period ends on Tuesday and legs A is in the gym again on Wednesday, so own weight on Tuesday is not
    // possible.
    const p = noGym(addDays(NEXT, 1), addDays(NEXT, 1));
    const r = step([S('u', 'tpl_upper_a', addDays(NEXT, 1)), S('l', 'tpl_lower_a', addDays(NEXT, 2))], p);
    expect(r.sessions.filter((s) => s.templateId === BODYWEIGHT_TEMPLATE_ID && s.status !== 'skipped')).toEqual([]);
    expect(r.repairs.find((x) => x.sessionId === 'u')?.reason).toMatch(/vervalt\. Een sessie met je eigen gewicht past niet/);
  });
});
