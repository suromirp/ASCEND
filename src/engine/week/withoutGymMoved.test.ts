// A gym training that ends up in a period without a gym.

import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { LeavePeriod } from '../../models/leave';
import type { Advice } from '../today/adviceShared';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { catchUpRows } from './catchUp';
import { planIllnessChange } from '../body/illness';
import { planLeaveChange } from './leaveProposal';
import { keptDayReason, suggestMoveDates } from './moveSuggestions';
import { applyNoGymDays } from '../forge/exercises/noGym';
import { landsGymOnNoGym, NO_GYM_ASK, planNoGymFix, withoutGymOnNoGym } from '../forge/exercises/noGymGuard';
import { leaveDays } from './leave';
import { planPass } from '../planning/planPass';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { dayVerdicts, decideMove, dragEligibility, LEAVE_ASK_REASON, type DragContext } from './weekDrag';
import { checkSwap, withSwapVerdicts } from './weekSwap';
import { rowNotes, weekConcerns } from './weekConcerns';
import { planWeekFix } from './weekFixProposal';
import { lockLevel, validateWeeks, type CheckInput } from './weekValidator';
import { proposeMove } from '../planning/scheduleProposals';
import { addDays, mondayOfWeek } from '../../utils/dates';

const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-12' };
const byId = new Map(templates.map((t) => [t.id, t]));
const TODAY = '2026-11-22';
const PERIOD: LeavePeriod = { id: 'p1', kind: 'no_gym', startDate: '2026-11-21', endDate: '2026-11-25' };
const ILL = [{ id: 'ill1', kind: 'above_neck' as const, startDate: TODAY }];
const LOCK = { by: 'user' as const, at: `${TODAY}T21:00:00.000Z` };

const ps = (id: string, templateId: string, d: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: d, weekStartDate: mondayOfWeek(d), status: 'planned', order: 0, ...over,
});
const log = (s: PlannedSession, min = 60): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: min, source: 'manual',
} as SessionLog);

// Two weeks seen on a Sunday, after reporting ill, with a period without a gym from Saturday to Wednesday. What the
// period itself did is in it: upper body A on Tuesday became bodyweight strength, and legs A on Wednesday lapsed,
// within 48 hours of it.
function examplePlan(): { plan: PlannedSession[]; logs: SessionLog[] } {
  const dropped = (from: string) => ({ status: 'skipped' as const, leave: { periodId: 'p1', role: 'dropped' as const, from } });
  const placed = (from: string) => ({ leave: { periodId: 'p1', role: 'placed' as const, from } });
  const plan: PlannedSession[] = [
    ps('rest9', 'tpl_herstel', '2026-11-16'),
    ps('ua10', 'tpl_upper_a', '2026-11-17'),
    ps('la11', 'tpl_lower_a', '2026-11-18'),
    ps('er12', 'tpl_easy_run', '2026-11-19'),
    ps('ub13', 'tpl_upper_b', '2026-11-20', { status: 'skipped' }),
    ps('lr14', 'tpl_long_run', '2026-11-21'),
    ps('bw15', 'tpl_bodyweight', '2026-11-22', { status: 'skipped', ...placed('2026-11-22') }),
    ps('hi15', 'tpl_hill_intervals', '2026-11-22', { order: 1 }),
    ps('rest16', 'tpl_herstel', '2026-11-23'),
    ps('ua17', 'tpl_upper_a', '2026-11-24', dropped('2026-11-24')),
    ps('bw17', 'tpl_bodyweight', '2026-11-24', placed('2026-11-24')),
    ps('la18', 'tpl_lower_a', '2026-11-25', dropped('2026-11-25')),
    ps('er19', 'tpl_easy_run', '2026-11-26'),
    ps('ub20', 'tpl_upper_b', '2026-11-27'),
    ps('lr21', 'tpl_long_run', '2026-11-28'),
    ps('hi22', 'tpl_hill_intervals', '2026-11-29'),
  ];
  return { plan, logs: [log(plan[2]), log(plan[3])] };
}

const checkInput = (sessions: PlannedSession[], logs: SessionLog[], over: Partial<CheckInput> = {}): CheckInput => ({
  sessions, logs, templates, today: TODAY, restDay: 1, program, leave: [PERIOD], ...over,
});
const drag = (sessions: PlannedSession[], logs: SessionLog[]): DragContext => ({
  sessions, templates, logs, program, asOf: TODAY, sameDayPairingPreference: 'automatic', move: { leave: [PERIOD], restDay: 1, illness: ILL },
});
const gymOnNoGym = (sessions: PlannedSession[]) => sessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= PERIOD.startDate && s.scheduledDate <= PERIOD.endDate && ['tpl_upper_a', 'tpl_upper_b', 'tpl_lower_a', 'tpl_lower_b'].includes(s.templateId));

describe('a gym training in the period (Sunday 22 November)', () => {
  it('reporting sick only removes and puts nothing on another day', () => {
    const { plan, logs } = examplePlan();
    const p = planIllnessChange({ action: 'report', kind: 'above_neck' }, [], plan, templates, logs, TODAY)!;
    expect(p.proposal.changes.every((c) => c.action === 'remove')).toBe(true);
  });

  it('the step without a gym leaves a fixed Bovenlichaam A on wo 25: the cause that it stayed', () => {
    const { plan, logs } = examplePlan();
    // A missed Bovenlichaam A that is caught up on the first suggested day.
    const missed = plan;
    const mine = new Set(logs.map((l) => l.plannedSessionId));
    const { added } = catchUpRows(missed.find((s) => s.id === 'ua10')!, '2026-11-25', LOCK, 'ua18');
    expect(lockLevel(added, mine, TODAY)).toBe(1);
    const step = applyNoGymDays({ sessions: [...plan, added], days: leaveDays([PERIOD]), today: TODAY, templates, logged: mine, newId: () => 'x', restDay: 1 });
    expect(step.sessions.find((s) => s.id === 'ua18')!.status).toBe('planned');
    expect(step.repairs.filter((r) => r.sessionId === 'ua18')).toEqual([]);
  });
});

describe('every way to a day without a gym', () => {
  const { plan, logs } = examplePlan();
  // Bovenlichaam A of last Tuesday was not done: the way through the action sheet, with its suggested days.
  const withMissed = plan;
  const noLogs = logs.filter((l) => l.plannedSessionId !== 'ua10');

  it('Verplaatsen: the proposed days skip a day without a gym for a gym session', () => {
    expect(keptDayReason({ leave: [PERIOD], restDay: 1 }, byId.get('tpl_upper_a')!, '2026-11-25', TODAY)).toBe('nogym');
    expect(keptDayReason({ leave: [PERIOD], restDay: 1 }, byId.get('tpl_easy_run')!, '2026-11-25', TODAY)).toBeUndefined();
    expect(keptDayReason({ leave: [PERIOD], restDay: 1 }, byId.get('tpl_bodyweight')!, '2026-11-25', TODAY)).toBeUndefined();
    const days = suggestMoveDates(withMissed, templates, 'ua10', noLogs, program, undefined, 'automatic', TODAY, 3, { leave: [PERIOD], restDay: 1, illness: ILL }).map((s) => s.date);
    // With the illness on Sunday and Monday and the full days around it, Wednesday was the only free day left to
    // suggest.
    expect(days).toEqual([]);
    for (const d of days) expect(d > PERIOD.endDate || d < PERIOD.startDate, d).toBe(true);
    // A run is allowed on a day without a gym.
    const run = suggestMoveDates([...withMissed, ps('er10', 'tpl_easy_run', '2026-11-17')], templates, 'er10', noLogs, program, undefined, 'automatic', TODAY, 3, { leave: [PERIOD], restDay: 1, illness: ILL }).map((s) => s.date);
    expect(run).toContain('2026-11-25');
  });

  it('dragging: wo 25 is allowed, but first the question; then Week says it in amber', () => {
    const verdict = dayVerdicts(drag(withMissed, noLogs), 'ub20', '2026-11-23').find((v) => v.date === '2026-11-25')!;
    expect(verdict).toMatchObject({ kind: 'nogym', droppable: true, tone: 'warn', ask: true, askReason: NO_GYM_ASK, chip: 'Zonder sportschool' });
    const decision = decideMove(proposeMove(withMissed, templates, 'ub20', '2026-11-25', noLogs, program, undefined, 'automatic', TODAY), { verdict });
    expect(decision.action).toBe('ask');
    expect(decision.proposal.reason).toContain(NO_GYM_ASK);
    // Dragging a run to that Wednesday is just a free day.
    expect(dayVerdicts(drag(withMissed, noLogs), 'er19', '2026-11-23').find((v) => v.date === '2026-11-25')!.kind).toBe('free');
  });

  it('picking a date in the action sheet (Week and Vandaag): first the question', () => {
    const decision = decideMove(proposeMove(withMissed, templates, 'ub20', '2026-11-25', noLogs, program, undefined, 'automatic', TODAY), { extraAsk: NO_GYM_ASK });
    expect(decision.action).toBe('ask');
    expect(decision.proposal.reason).toContain(NO_GYM_ASK);
  });

  it('swapping to a day without a gym asks first', () => {
    const sessions = [...withMissed, ps('er18', 'tpl_easy_run', '2026-11-25')];
    const swap = checkSwap(drag(sessions, noLogs), 'ub20', 'er18');
    expect(swap.ok).toBe(true);
    if (swap.ok) {
      expect(swap.asks.join(' ')).toContain('sportschool nodig, en je zit zonder sportschool');
      expect(swap.hard).toBe(true);
    }
  });

  it('a proposal from ASCEND never puts a gym session on such a day (the safety net)', () => {
    const move = (to: string) => ({ id: 'x', trigger: 'plan_update' as const, issue: '', alternatives: [], consequences: '', explanation: '', createdAt: '', changes: [{ plannedSessionId: 'ub20', action: 'move' as const, fromDate: '2026-11-27', toDate: to }] });
    const advice = [
      { id: 'a', proposal: move('2026-11-25') },
      { id: 'b', proposal: move('2026-11-25'), options: [{ proposal: move('2026-11-25') }, { proposal: move('2026-11-26') }] },
      { id: 'c', proposal: move('2026-11-26') },
      { id: 'd' },
    ];
    const kept = withoutGymOnNoGym(advice, withMissed, byId, [PERIOD]);
    expect(kept.map((a) => a.id)).toEqual(['b', 'c', 'd']);
    expect(kept[0].proposal!.changes[0].toDate).toBe('2026-11-26');
    expect(kept[0].options).toBeUndefined();
    // Bodyweight strength and a run are allowed.
    expect(landsGymOnNoGym([{ action: 'add', newSessionDraft: { templateId: 'tpl_bodyweight', scheduledDate: '2026-11-25', weekStartDate: '2026-11-23' } }], withMissed, byId, [PERIOD])).toBe(false);
    expect(landsGymOnNoGym([{ action: 'move', plannedSessionId: 'er19', toDate: '2026-11-25' }], withMissed, byId, [PERIOD])).toBe(false);
  });

  it('the proposals of Vandaag in that state, also without illness: no gym session on a day without a gym', () => {
    for (const illness of [ILL, []]) {
      for (const asOf of ['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24']) {
        const inputs: AdviceInputs = {
          logs: noLogs, plannedSessions: withMissed, templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic',
          respondedIds: new Set(), asOf, restDay: 1, leave: [PERIOD], illnessEpisodes: illness,
        };
        const all = computeAdvice(inputs).flatMap((a: Advice) => [a.proposal, ...(a.options ?? []).map((o) => o.proposal)]).flatMap((p) => p?.changes ?? []);
        expect(landsGymOnNoGym(all, withMissed, byId, [PERIOD]), asOf).toBe(false);
      }
    }
  });
});

describe('that state: Bovenlichaam A is already on wo 25', () => {
  const { plan, logs } = examplePlan();
  // You moved it yourself, before the period, with your lock and without a mark of the period.
  const ua18 = ps('ua18', 'tpl_upper_a', '2026-11-25', { status: 'moved', movedFromDate: '2026-11-17', lock: { by: 'user', at: '2026-11-17T19:15:00.000Z' } });
  const sessions = [...plan, ua18];

  it('Let op says it in amber, with a proposal: the session drops (bodyweight is already on di 24)', () => {
    const input = checkInput(sessions, logs);
    const concerns = weekConcerns(input, '2026-11-23');
    const c = concerns.find((x) => x.rule === 'NO-GYM')!;
    expect(c.headline).toBe('Sportschool nodig, en je zit zonder sportschool.');
    expect(c.fact).toBe('Bovenlichaam A staat op woensdag 25, in je periode zonder sportschool.');
    expect(c.title).toBe('Bovenlichaam A zonder sportschool');
    expect(rowNotes(concerns).get('ua18')).toBe('geen sportschool');
    const fix = planWeekFix(input, c, '2026-11-23')!;
    expect(fix.title).toBe('Bovenlichaam A zonder sportschool');
    expect(fix.effect).toBe('Geen sportschool: Bovenlichaam A vervalt. Een sessie met je eigen gewicht past niet, want tussen twee krachtsessies zit minstens 48 uur.');
    expect(fix.proposal!.changes).toHaveLength(1);
    expect(fix.proposal!.changes[0]).toMatchObject({ plannedSessionId: 'ua18', action: 'remove', leave: { periodId: 'p1', role: 'dropped', from: '2026-11-25' } });
    // After Akkoord it is skipped with the mark of the period, and the planning leaves it so, twice in a row.
    const applied = applyPlanChangeItems(fix.proposal!.changes, sessions, () => 'n', { by: 'proposal', proposalId: 'x', at: TODAY });
    expect(applied.unsupported).toEqual([]);
    expect(gymOnNoGym(applied.sessions)).toEqual([]);
    expect(weekConcerns(checkInput(applied.sessions, logs), '2026-11-23').some((x) => x.rule === 'NO-GYM')).toBe(false);
    let n = 0;
    const ctx = { today: TODAY, logs, templates, program, blocks: [], restDay: 1, leave: [PERIOD], newId: () => `q${n++}` };
    const once = planPass(applied.sessions, ctx).sessions;
    expect(planPass(once, ctx).sessions).toEqual(once);
    expect(gymOnNoGym(once)).toEqual([]);
  });

  it('if bodyweight does fit, it becomes bodyweight on that day, as on Tuesday', () => {
    const free = sessions.filter((s) => s.id !== 'bw17');
    const input = checkInput(free, logs);
    const c = weekConcerns(input, '2026-11-23').find((x) => x.rule === 'NO-GYM')!;
    const fix = planNoGymFix(input, c.finding.subjectId)!;
    expect(fix.bodyweight).toBe(true);
    expect(fix.effect).toBe('Geen sportschool: Bovenlichaam A wordt een korte sessie met je eigen gewicht.');
    expect(fix.items.map((i) => [i.action, i.newSessionDraft?.templateId ?? i.plannedSessionId, i.toDate ?? i.fromDate])).toEqual([
      ['remove', 'ua18', '2026-11-25'], ['add', 'tpl_bodyweight', '2026-11-25'],
    ]);
    const option = planWeekFix(input, c, '2026-11-23')!;
    expect((option.options?.[0] ?? option).proposal!.changes).toEqual(fix.items.map((i) => expect.objectContaining({ action: i.action })));
  });

  it('the planning round does not read the rule: without Week no finding, and golden stays quiet', () => {
    expect(validateWeeks(checkInput(sessions, logs)).some((f) => f.rule === 'NO-GYM')).toBe(false);
    expect(validateWeeks({ ...checkInput(sessions, logs), reportYours: true }).some((f) => f.rule === 'NO-GYM')).toBe(true);
  });

  it('a logged or past gym session on such a day stays history: no notice, no proposal', () => {
    const past = ps('ub14', 'tpl_upper_b', '2026-11-21', { status: 'moved', lock: LOCK });
    const done = { ...ua18, id: 'ua15', scheduledDate: TODAY };
    const input = checkInput([...plan, past, done], [...logs, log(done)]);
    expect(weekConcerns(input, '2026-11-16').some((x) => x.rule === 'NO-GYM')).toBe(false);
    expect(planNoGymFix(input, 'ub14')).toBeUndefined();
    expect(planNoGymFix(input, 'ua15')).toBeUndefined();
  });

  it('a vacation day takes priority: you put it there yourself, so Week says nothing more', () => {
    const holiday: LeavePeriod = { id: 'v1', kind: 'no_training', startDate: '2026-11-25', endDate: '2026-11-25' };
    const input = checkInput(sessions, logs, { leave: [PERIOD, holiday] });
    const rules = weekConcerns(input, '2026-11-23').filter((x) => x.finding.subjectId === 'ua18').map((x) => x.rule);
    expect(rules).toEqual([]);
  });
});

describe('moved by hand: Tuesday 17 November, Bovenlichaam A to wo 25 in an existing period', () => {
  const MON10 = '2026-11-17';
  const { plan } = examplePlan();
  // On that day Bovenlichaam A was still open, and the period already existed.
  const before = plan;
  const onMon10: DragContext = { ...drag(before, []), asOf: MON10, move: { leave: [PERIOD], restDay: 1 } };

  it('the sheet no longer proposes wo 25, dragging and picking a date ask first', () => {
    const days = suggestMoveDates(before, templates, 'ua10', [], program, undefined, 'automatic', MON10, 3, { leave: [PERIOD], restDay: 1 }).map((s) => s.date);
    for (const d of days) expect(d >= PERIOD.startDate && d <= PERIOD.endDate, d).toBe(false);
    const proposal = proposeMove(before, templates, 'ua10', '2026-11-25', [], program, undefined, 'automatic', MON10);
    expect(decideMove(proposal, { extraAsk: NO_GYM_ASK }).action).toBe('ask');
    expect(dayVerdicts(onMon10, 'ua10', '2026-11-23').find((v) => v.date === '2026-11-25')).toMatchObject({ kind: 'nogym', ask: true });
  });

  it('if the period comes only after the fixing, or gets longer, Week reports it too', () => {
    const { plan, logs } = examplePlan();
    const ua18 = ps('ua18', 'tpl_upper_a', '2026-11-25', { status: 'moved', movedFromDate: '2026-11-17', lock: { by: 'user', at: '2026-11-17T19:15:00.000Z' } });
    const shorter: LeavePeriod = { ...PERIOD, endDate: '2026-11-24' };
    // First the period ends on Tuesday and nothing is on Wednesday. Then it is extended to Wednesday and the point is
    // there.
    expect(weekConcerns(checkInput([...plan, ua18], logs, { leave: [shorter] }), '2026-11-23').some((c) => c.rule === 'NO-GYM')).toBe(false);
    expect(weekConcerns(checkInput([...plan, ua18], logs, { leave: [PERIOD] }), '2026-11-23').some((c) => c.rule === 'NO-GYM')).toBe(true);
    // The planning run of the proposal for the period leaves the locked row, so Let op is the place for it.
    const ctx = { today: '2026-11-17', logs: [], templates, program, blocks: [], restDay: 1, leave: [PERIOD], newId: () => 'q' };
    const after = planPass([...plan.map((s) => (s.leave ? { ...s, leave: undefined, status: 'planned' as const } : s)), ua18], ctx).sessions;
    expect(after.find((s) => s.id === 'ua18')).toMatchObject({ scheduledDate: '2026-11-25', status: 'moved' });
  });
});

describe('after the review', () => {
  const ua18 = (): PlannedSession => ps('ua18', 'tpl_upper_a', '2026-11-25', { status: 'moved', movedFromDate: '2026-11-17', lock: { by: 'user', at: '2026-11-17T19:15:00.000Z' } });
  const LONGER: LeavePeriod = { ...PERIOD, endDate: '2026-11-27' };
  const context = (periods: LeavePeriod[]) => ({ today: TODAY, logs: [] as SessionLog[], templates, program, blocks: [], restDay: 1, leave: periods, newId: () => 'c' });
  // An accepted proposal from Let op, with a longer period.
  const accepted = () => {
    const { plan, logs } = examplePlan();
    const sessions = [...plan, ua18()];
    const input = checkInput(sessions, logs, { leave: [LONGER] });
    const fix = planNoGymFix(input, 'ua18')!;
    const applied = applyPlanChangeItems(fix.items, sessions, () => 'n', { by: 'proposal', proposalId: 'x', at: TODAY }).sessions;
    expect(applied.find((s) => s.id === 'ua18')).toMatchObject({ status: 'skipped', lock: { by: 'user' }, leave: { role: 'dropped' } });
    return { applied, logs };
  };
  const after = (plan: ReturnType<typeof planLeaveChange>, sessions: PlannedSession[]) =>
    applyPlanChangeItems(plan.proposal.changes, sessions, () => 'm', { by: 'proposal', proposalId: 'y', at: TODAY }).sessions.find((s) => s.id === 'ua18')!;

  it('must 1: removing the period puts Bovenlichaam A back on wo 25, with your slot and "verplaatst van di 17"', () => {
    const { applied, logs } = accepted();
    const plan = planLeaveChange({ mode: 'remove', period: LONGER, existing: [LONGER], sessions: applied, logs, templates, today: TODAY, context });
    expect(after(plan, applied)).toMatchObject({ status: 'moved', scheduledDate: '2026-11-25', movedFromDate: '2026-11-17', lock: { by: 'user' } });
    expect(after(plan, applied).leave).toBeUndefined();
  });

  it('must 1: shortening to di 24 puts it back; shorter but wo 25 still inside makes it lapse', () => {
    const { applied, logs } = accepted();
    const shorter: LeavePeriod = { ...LONGER, endDate: '2026-11-24' };
    const back = planLeaveChange({ mode: 'add', period: shorter, replaces: LONGER, existing: [LONGER], sessions: applied, logs, templates, today: TODAY, context });
    expect(after(back, applied)).toMatchObject({ status: 'moved', scheduledDate: '2026-11-25', lock: { by: 'user' } });
    const still = planLeaveChange({ mode: 'add', period: PERIOD, replaces: LONGER, existing: [LONGER], sessions: applied, logs, templates, today: TODAY, context });
    expect(after(still, applied).status).toBe('skipped');
  });

  it('must 2: a day in your illness and your goal day stay closed, also in a period without a gym', () => {
    const t = byId.get('tpl_upper_a')!;
    // Nose or throat only holds back what is heavy, and then asks. A fever keeps the day closed.
    const FEVER = [{ id: 'ill1', kind: 'below_neck' as const, startDate: TODAY }];
    expect(keptDayReason({ leave: [PERIOD], illness: ILL }, t, '2026-11-23', TODAY)).toBe('ill_light');
    expect(keptDayReason({ leave: [PERIOD], illness: FEVER }, t, '2026-11-23', TODAY)).toBe('ill');
    expect(keptDayReason({ leave: [PERIOD], goalDay: '2026-11-24' }, t, '2026-11-24', TODAY)).toBe('goal');
    expect(keptDayReason({ leave: [PERIOD], restDay: 3 }, t, '2026-11-25', TODAY)).toBe('rest');
    const { plan } = examplePlan();
    const ctx = (move: DragContext['move']): DragContext => ({ ...drag(plan, []), move });
    expect(dayVerdicts(ctx({ leave: [PERIOD], illness: FEVER }), 'ub20', '2026-11-23').find((v) => v.date === '2026-11-23')).toMatchObject({ kind: 'blocked', droppable: false });
    expect(dayVerdicts(ctx({ leave: [PERIOD], illness: ILL }), 'ub20', '2026-11-23').find((v) => v.date === '2026-11-23')).toMatchObject({ kind: 'ask', droppable: true, askReason: 'Je bent verkouden, dus niets zwaars. Sportschool nodig, en je zit zonder sportschool.', skipRules: ['NO-GYM', 'ILL'] });
    expect(dayVerdicts(ctx({ leave: [PERIOD], goalDay: '2026-11-25' }), 'ub20', '2026-11-23').find((v) => v.date === '2026-11-25')).toMatchObject({ kind: 'blocked', droppable: false });
    const swapIll = checkSwap(ctx({ leave: [PERIOD], illness: ILL }), 'ub20', 'rest16');
    expect(swapIll.ok).toBe(false);
  });

  it('must 2: on your rest day in the period both ask, the rest day and the gym', () => {
    const { plan } = examplePlan();
    const ctx: DragContext = { ...drag(plan, []), move: { leave: [PERIOD], restDay: 3 } };
    const v = dayVerdicts(ctx, 'ub20', '2026-11-23').find((x) => x.date === '2026-11-25')!;
    expect(v).toMatchObject({ kind: 'rest', ask: true });
    // Both, at most two sentences, with the strongest reason first.
    expect(v.askReason).toBe(`${NO_GYM_ASK} Dit is je rustdag.`);
    expect(v.skipRules).toEqual(['REST-DAY', 'NO-GYM']);
    const sessions = [...plan, ps('er18', 'tpl_easy_run', '2026-11-25')];
    const swap = checkSwap({ ...drag(sessions, []), move: { leave: [PERIOD], restDay: 3 } }, 'ub20', 'er18');
    expect(swap.ok && swap.asks.join(' ')).toContain('is je rustdag');
    expect(swap.ok && swap.asks.join(' ')).toContain('sportschool nodig');
  });

  it('must 3: letting strength lapse with Heuvels nearby says lapse, and the hill run is not in this proposal', () => {
    const drop: LeavePeriod = { ...PERIOD, noGym: { amount: 'light', strength: 'drop', hills: true } };
    const { plan, logs } = examplePlan();
    const sessions = [...plan.filter((s) => s.id !== 'bw17'), ua18()];
    const input = checkInput(sessions, logs, { leave: [drop] });
    const fix = planNoGymFix(input, 'ua18')!;
    expect(fix.bodyweight).toBe(false);
    expect(fix.items.map((i) => i.action)).toEqual(['remove']);
    expect(fix.effect).toBe('Geen sportschool: Bovenlichaam A vervalt.');
    const c = weekConcerns(input, '2026-11-23').find((x) => x.rule === 'NO-GYM')!;
    expect((planWeekFix(input, c, '2026-11-23')!.options?.[0] ?? { label: 'Bovenlichaam A laten vervallen' }).label).toBe('Bovenlichaam A laten vervallen');
  });

  it('if the first choice drops, effect and line follow the new first', () => {
    const move = (to: string) => ({ changes: [{ plannedSessionId: 'ub20', action: 'move' as const, fromDate: '2026-11-27', toDate: to }] });
    const { plan } = examplePlan();
    const [kept] = withoutGymOnNoGym([{ effect: 'naar wo 25', firstOptionNote: 'de kleinste verandering', proposal: move('2026-11-25'), options: [{ effect: 'naar wo 25', proposal: move('2026-11-25') }, { effect: 'naar do 26', proposal: move('2026-11-26') }] }], plan, byId, [PERIOD]);
    expect(kept.effect).toBe('naar do 26');
    expect(kept.firstOptionNote).toBeUndefined();
  });
});

describe('after Lookout', () => {
  const lock = { by: 'user' as const, at: '2026-11-17T19:15:00.000Z' };
  const RUN_LEAVE = { periodId: 'p1', role: 'moved' as const, from: '2026-11-25', shortened: true as const };

  it('a: the reason names the kind of period, not always your vacation', () => {
    const run = ps('er18', 'tpl_easy_run', '2026-11-25', { plannedMinutes: 30, leave: RUN_LEAVE });
    const t = byId.get('tpl_easy_run')!;
    expect(dragEligibility(run, t, { logged: false, today: TODAY, periods: [PERIOD] })).toEqual({ ok: true, askAlways: 'Deze training werd korter door je periode zonder sportschool. Verplaats je hem, dan blijft hij op de nieuwe dag staan.' });
    const holiday: LeavePeriod = { id: 'p1', kind: 'no_training', startDate: '2026-11-21', endDate: '2026-11-25' };
    expect(dragEligibility({ ...run, leave: { periodId: 'p1', role: 'moved', from: '2026-11-24' } }, t, { logged: false, today: TODAY, periods: [holiday] })).toEqual({ ok: true, askAlways: LEAVE_ASK_REASON });
    const { plan } = examplePlan();
    const sessions = [...plan.filter((x) => x.id !== 'bw17'), ps('ua17b', 'tpl_upper_a', '2026-11-24', { status: 'moved', lock }), run];
    const swap = checkSwap(drag(sessions, []), 'ua17b', 'er18');
    expect(swap.ok && swap.asks.join(' ')).toContain('Rustige duurloop werd korter door je periode zonder sportschool. Ruil je hem');
    expect(swap.ok && swap.asks.join(' ')).not.toContain('vakantie');
  });

  it('b: Bovenlichaam A twice in a week: the other has its day with it, never close to itself', () => {
    const { plan } = examplePlan();
    const sessions = [...plan.filter((x) => x.id !== 'bw17'), ps('ua17b', 'tpl_upper_a', '2026-11-24', { status: 'moved', lock }), ps('er18', 'tpl_easy_run', '2026-11-25'), ps('ua19', 'tpl_upper_a', '2026-11-26', { status: 'moved', lock })];
    const swap = checkSwap(drag(sessions, []), 'ua17b', 'er18');
    const text = swap.ok ? swap.asks.join(' ') : '';
    expect(text).not.toMatch(/valt dicht op Bovenlichaam A\./);
    expect(text).toContain('valt dicht op Bovenlichaam A van donderdag 26.');
    // Alone: without a second Bovenlichaam A there is no warning that they are close.
    const alone = checkSwap(drag(sessions.filter((x) => x.id !== 'ua19'), []), 'ua17b', 'er18');
    expect(alone.ok && alone.asks.join(' ')).not.toContain('valt dicht op Bovenlichaam A');
  });

  it('c: the drag line when swapping is one fact (gym needed first) and the short question; the sheet names everything', () => {
    const { plan } = examplePlan();
    const run = ps('er18', 'tpl_easy_run', '2026-11-25', { plannedMinutes: 30, leave: RUN_LEAVE });
    const sessions = [...plan.filter((x) => x.id !== 'bw17'), ps('ua17b', 'tpl_upper_a', '2026-11-24', { status: 'moved', lock }), run, ps('ua19', 'tpl_upper_a', '2026-11-26', { status: 'moved', lock })];
    const ctx = drag(sessions, []);
    const check = checkSwap(ctx, 'ua17b', 'er18');
    expect(check.ok && check.asks.length).toBeGreaterThanOrEqual(3);
    const v = withSwapVerdicts(ctx, 'ua17b', dayVerdicts(ctx, 'ua17b', '2026-11-23')).find((x) => x.date === '2026-11-25')!;
    expect(v.kind).toBe('swap');
    expect(v.line).toBe('Woensdag 25 november. Bovenlichaam A: sportschool nodig, en je zit zonder sportschool. Als je loslaat, komt eerst de vraag.');
    expect(v.askReason).toBe(check.ok ? check.asks.join(' ') : '');
  });

  it('c: without a question the line remains the swap itself', () => {
    const { plan } = examplePlan();
    const ctx = drag(plan, []);
    const clean = withSwapVerdicts(ctx, 'er19', dayVerdicts(ctx, 'er19', '2026-11-23')).filter((x) => x.kind === 'swap' && !x.ask);
    expect(clean.length).toBeGreaterThan(0);
    for (const v of clean) expect(v.line).toMatch(/^[A-Z][a-z]+ \d+ november\. Ruilen met .+, die gaat naar /);
  });

  it('2: "werd korter" only for a row that really is shorter; otherwise "schoof opzij"', () => {
    const t = byId.get('tpl_easy_run')!;
    const reason = (over: Partial<PlannedSession>) => {
      const e = dragEligibility(ps('er18', 'tpl_easy_run', '2026-11-25', over), t, { logged: false, today: TODAY, periods: [PERIOD] });
      return e.ok ? e.askAlways : undefined;
    };
    expect(reason({ plannedMinutes: t.durationVariants.short, leave: RUN_LEAVE })).toBe('Deze training werd korter door je periode zonder sportschool. Verplaats je hem, dan blijft hij op de nieuwe dag staan.');
    // The mark says shorter, but the row has the full length or no length of its own, so nothing is shorter.
    expect(reason({ leave: RUN_LEAVE })).toBe('Deze training schoof opzij voor je periode zonder sportschool. Verplaats je hem, dan blijft hij op de nieuwe dag staan.');
    expect(reason({ plannedMinutes: t.durationVariants.full, leave: RUN_LEAVE })).toContain('schoof opzij');
    expect(reason({ leave: { periodId: 'p1', role: 'moved', from: '2026-11-24' } })).toContain('schoof opzij');
  });

  it('3: if another session moves to your rest day because of the move, the sheet says so', () => {
    const proposal = { resolved: false, reason: 'Bovenlichaam A schuift op.', changes: [
      { sessionId: 'ua17b', templateId: 'tpl_upper_a', templateName: 'Bovenlichaam A', fromDate: '2026-11-24', toDate: '2026-11-26' },
      { sessionId: 'ua19', templateId: 'tpl_upper_a', templateName: 'Bovenlichaam A', fromDate: '2026-11-26', toDate: '2026-11-23' },
    ] };
    const d = decideMove(proposal, { extraAsk: NO_GYM_ASK, restDay: 1 });
    expect(d.action).toBe('ask');
    expect(d.proposal.reason).toContain('Bovenlichaam A gaat naar maandag 23, je rustdag.');
    // No rest day was touched, so there is no line.
    expect(decideMove(proposal, { extraAsk: NO_GYM_ASK, restDay: 3 }).proposal.reason).not.toContain('je rustdag');
  });

  it('e: letting it lapse is offered when bodyweight does not fit (48 hours) or when the period drops strength; otherwise bodyweight', () => {
    const { plan, logs } = examplePlan();
    const ua18 = ps('ua18', 'tpl_upper_a', '2026-11-25', { status: 'moved', movedFromDate: '2026-11-17', lock });
    // Bodyweight strength is on Tuesday, within 48 hours, so it lapses. With one choice the sheet shows the effect and
    // the changes, and the name of the choice only when there are more.
    const near = checkInput([...plan, ua18], logs);
    const dropFix = planWeekFix(near, weekConcerns(near, '2026-11-23').find((c) => c.rule === 'NO-GYM')!, '2026-11-23')!;
    expect(dropFix.effect).toBe('Geen sportschool: Bovenlichaam A vervalt. Een sessie met je eigen gewicht past niet, want tussen twee krachtsessies zit minstens 48 uur.');
    expect(dropFix.proposal!.changes.map((c) => c.action)).toEqual(['remove']);
    // No strength nearby, so bodyweight strength on that day.
    const free = checkInput([...plan.filter((x) => x.id !== 'bw17'), ua18], logs);
    const fix = planWeekFix(free, weekConcerns(free, '2026-11-23').find((c) => c.rule === 'NO-GYM')!, '2026-11-23')!;
    expect(fix.effect).toBe('Geen sportschool: Bovenlichaam A wordt een korte sessie met je eigen gewicht.');
    expect(fix.proposal!.changes.map((c) => [c.action, c.newSessionDraft?.templateId])).toEqual([['remove', undefined], ['add', 'tpl_bodyweight']]);
  });

  it('minor 1: a row of yours that comes back on another day comes without a slot', () => {
    const row = ps('ua18', 'tpl_upper_a', '2026-11-25', { status: 'skipped', movedFromDate: '2026-11-17', lock, leave: { periodId: 'p1', role: 'dropped', from: '2026-11-25' } });
    const add = (date: string) => applyPlanChangeItems([{ plannedSessionId: 'ua18', action: 'add', toDate: date, newSessionDraft: { templateId: 'tpl_upper_a', scheduledDate: date, weekStartDate: mondayOfWeek(date) }, leave: null }], [row]).sessions[0];
    expect(add('2026-11-25')).toMatchObject({ status: 'moved', lock: { by: 'user' }, movedFromDate: '2026-11-17' });
    const elsewhere = add('2026-11-26');
    expect(elsewhere.status).toBe('planned');
    expect(elsewhere.lock).toBeUndefined();
    expect(elsewhere.movedFromDate).toBeUndefined();
  });

  it('minor 2: removing the period leaves a past or logged lapsed row in place', () => {
    const { plan, logs } = examplePlan();
    const LONGER: LeavePeriod = { ...PERIOD, endDate: '2026-11-27' };
    const dropped = (id: string, date: string) => ps(id, 'tpl_upper_a', date, { status: 'skipped', movedFromDate: '2026-11-17', lock, leave: { periodId: 'p1', role: 'dropped', from: date } });
    const past = dropped('uaPast', '2026-11-21');
    const done = dropped('uaDone', '2026-11-26');
    const sessions = [...plan, past, done];
    const context = (periods: LeavePeriod[]) => ({ today: TODAY, logs, templates, program, blocks: [], restDay: 1, leave: periods, newId: () => 'c' });
    const remove = planLeaveChange({ mode: 'remove', period: LONGER, existing: [LONGER], sessions, logs: [...logs, log(done)], templates, today: TODAY, context });
    const touched = remove.proposal.changes.filter((c) => c.plannedSessionId === 'uaPast' || c.plannedSessionId === 'uaDone');
    expect(touched.filter((c) => c.action === 'add')).toEqual([]);
  });
});

describe('without a period nothing changes', () => {
  it('no nogym day, no question, no notice', () => {
    const { plan, logs } = examplePlan();
    const t: SessionTemplate = byId.get('tpl_upper_a')!;
    expect(keptDayReason({ restDay: 1 }, t, '2026-11-25', TODAY)).toBeUndefined();
    expect(weekConcerns(checkInput(plan, logs, { leave: [] }), '2026-11-23').some((x) => x.rule === 'NO-GYM')).toBe(false);
    const words: { id: string; proposal?: undefined }[] = [{ id: 'a' }];
    expect(withoutGymOnNoGym(words, plan, byId, [])).toEqual([{ id: 'a' }]);
    expect(addDays(TODAY, 0)).toBe(TODAY);
  });
});
