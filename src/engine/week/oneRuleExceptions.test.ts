// One rule for all exceptions: a test per gap that existed when each place checked for itself, on that same path.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import type { Program } from '../../models/program';
import { calibrationBlock } from '../forge/session/calibration';
import { dayRules, mayPropose } from './dayRules';
import { extraRunEarned, proposeExtraSession, type ExtraAdviceInputs } from '../history/extraRun';
import { morningProposalCause } from '../body/morningProposal';
import { layoutPhasesForGoal, PHASE_BASE } from '../planning/programLayout';
import { catchUpEligibility } from './catchUp';
import { quietWeeks } from '../body/quietWeeks';
import { keptAsk, keptDayReason, keptRefusal, suggestMoveDates } from './moveSuggestions';
import { proposeMove } from '../planning/scheduleProposals';
import { deriveSessionStatus } from '../history/sessionStatus';
import { computeCurrentStreak } from '../history/streak';
import { dayVerdicts, decideMove, PLACED_ASK_REASON, TEST_ASK_REASON, type DragContext } from './weekDrag';
import { checkSwap } from './weekSwap';
import { weekConcerns } from './weekConcerns';
import { planWeekFix } from './weekFixProposal';
import { validateWeeks, type CheckInput } from './weekValidator';
import { repairWeeks } from './weekRepair';
import { leftOutOfCount } from './weekLogs';

const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-05' };
const byId = new Map(templates.map((t) => [t.id, t]));
// A Monday.
const TODAY = '2026-11-16';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00`));
});
afterAll(() => vi.useRealTimers());

const period = (kind: LeavePeriod['kind'], startDate: string, endDate: string, id: string = kind): LeavePeriod => ({ id, kind, startDate, endDate });
const ill = (kind: IllnessEpisode['kind'], startDate: string, endDate?: string): IllnessEpisode => ({ id: `ill-${startDate}`, kind, startDate, ...(endDate ? { endDate } : {}) });
const ps = (id: string, templateId: string, d: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: d, weekStartDate: mondayOfWeek(d), status: 'planned', order: 0, ...over,
});
const LOCK = { by: 'user' as const, at: '2026-11-01T08:00:00.000Z' };
const log = (s: PlannedSession): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 40, source: 'manual',
} as SessionLog);

describe('gap 7: the streak counts like Week', () => {
  // As Stand makes it: the same count as Week, through `leftOutOfCount`.
  const streak = (plan: PlannedSession[], logs: SessionLog[], leave: LeavePeriod[], illness: IllnessEpisode[] = []) => computeCurrentStreak(plan, logs, {
    templateById: byId, illnessEpisodes: illness,
    leftOut: leftOutOfCount(plan, [], illness, TODAY, undefined, { periods: leave, templates: byId, loggedIds: new Set(logs.map((l) => l.plannedSessionId)) }),
  });

  it('a pinned training on a vacation day is gone in Week and does not break the streak', () => {
    const done1 = ps('a', 'tpl_easy_run', addDays(TODAY, -4));
    const mine = ps('m', 'tpl_upper_a', addDays(TODAY, -2), { lock: LOCK, status: 'moved', movedFromDate: addDays(TODAY, -3) });
    const done2 = ps('b', 'tpl_easy_run', addDays(TODAY, -1));
    const leave = [period('no_training', addDays(TODAY, -2), addDays(TODAY, -2))];
    const plan = [done1, mine, done2];
    expect(deriveSessionStatus(mine, [], false, { leave, templates: byId }).status).toBe('away');
    expect(streak(plan, [log(done1), log(done2)], leave)).toBe(2);
    // Without the holiday it is missed and breaks the streak.
    expect(streak(plan, [log(done1), log(done2)], [])).toBe(1);
  });

  it('without a gym: a gym training does not break, a run does', () => {
    const done = ps('a', 'tpl_easy_run', addDays(TODAY, -3));
    const gym = ps('g', 'tpl_upper_a', addDays(TODAY, -2));
    const run = ps('r', 'tpl_easy_run', addDays(TODAY, -1));
    const leave = [period('no_gym', addDays(TODAY, -2), addDays(TODAY, -1))];
    expect(streak([done, gym], [log(done)], leave)).toBe(1);
    expect(streak([done, gym, run], [log(done)], leave)).toBe(0);
  });

  it('sick: a day in your illness does not break, also with nose or throat', () => {
    const done = ps('a', 'tpl_easy_run', addDays(TODAY, -3));
    const sick = ps('s', 'tpl_easy_run', addDays(TODAY, -2));
    expect(streak([done, sick], [log(done)], [], [ill('above_neck', addDays(TODAY, -2), addDays(TODAY, -1))])).toBe(1);
  });
});

const MONDAY = TODAY;
const week = (): PlannedSession[] => [
  ps('er17', 'tpl_easy_run', addDays(MONDAY, 1)),
  ps('ua18', 'tpl_upper_a', addDays(MONDAY, 2)),
  ps('hi19', 'tpl_hill_intervals', addDays(MONDAY, 3)),
  ps('lr21', 'tpl_long_run', addDays(MONDAY, 5)),
];
const drag = (sessions: PlannedSession[], move: DragContext['move']): DragContext => ({ sessions, templates, logs: [], program, asOf: TODAY, sameDayPairingPreference: 'automatic', move });
const verdictOn = (ctx: DragContext, id: string, date: string) => dayVerdicts(ctx, id, MONDAY).find((v) => v.date === date)!;
const check = (sessions: PlannedSession[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions, logs: [], templates, today: TODAY, restDay: 7, program, ...over });

describe('gap 1: without a gym on dragging, moving and swapping', () => {
  const NOGYM = [period('no_gym', addDays(MONDAY, 3), addDays(MONDAY, 4))];
  it('the suggested days skip the period, dragging asks first', () => {
    const days = suggestMoveDates(week(), templates, 'ua18', [], program, undefined, 'automatic', TODAY, 7, { leave: NOGYM });
    expect(days.map((d) => d.date)).not.toContain(addDays(MONDAY, 4));
    expect(verdictOn(drag(week(), { leave: NOGYM }), 'ua18', addDays(MONDAY, 4))).toMatchObject({ kind: 'nogym', ask: true, askReason: 'Sportschool nodig, en je zit zonder sportschool.' });
    expect(keptAsk({ leave: NOGYM }, byId.get('tpl_upper_a'), addDays(MONDAY, 4), TODAY)).toBe('Sportschool nodig, en je zit zonder sportschool.');
    expect(keptAsk({ leave: NOGYM }, byId.get('tpl_easy_run'), addDays(MONDAY, 4), TODAY)).toBeUndefined();
  });
  it('swapping into the period asks first', () => {
    const c = checkSwap(drag(week(), { leave: NOGYM }), 'ua18', 'hi19');
    expect(c.ok && c.asks.some((a) => a.includes('sportschool nodig'))).toBe(true);
  });
});

describe('gap 2: without a gym in Let op', () => {
  it('a pinned gym training in the period is in Let op', () => {
    const sessions = week().map((s) => (s.id === 'ua18' ? { ...s, lock: LOCK, status: 'moved' as const, movedFromDate: MONDAY } : s));
    const c = weekConcerns(check(sessions, { leave: [period('no_gym', addDays(MONDAY, 2), addDays(MONDAY, 2))] }), MONDAY);
    expect(c.map((x) => x.rule)).toContain('NO-GYM');
  });
});

describe('gap 5: sick in one version', () => {
  const COLD = [ill('above_neck', TODAY)];
  it('with nose or throat an easy run may go to tomorrow, a heavy one asks first', () => {
    expect(keptDayReason({ illness: COLD }, byId.get('tpl_easy_run')!, addDays(TODAY, 1), TODAY)).toBeUndefined();
    expect(verdictOn(drag(week(), { illness: COLD }), 'er17', TODAY)).toMatchObject({ kind: 'free', ask: false });
    expect(verdictOn(drag(week(), { illness: COLD }), 'hi19', addDays(TODAY, 1))).toMatchObject({ kind: 'ask', ask: true, askReason: 'Je bent verkouden, dus niets zwaars.', skipRules: ['ILL'] });
    // The days that ASCEND suggests never hold something heavy.
    const days = suggestMoveDates(week(), templates, 'hi19', [], program, undefined, 'automatic', TODAY, 7, { illness: COLD }).map((d) => d.date);
    expect(days).not.toContain(TODAY);
    expect(days).not.toContain(addDays(TODAY, 1));
  });
  it('with fever today and tomorrow stay closed, also for an easy run', () => {
    const FEVER = [ill('below_neck', TODAY)];
    expect(verdictOn(drag(week(), { illness: FEVER }), 'er17', TODAY)).toMatchObject({ kind: 'blocked', chip: 'Je bent ziek' });
    expect(keptAsk({ illness: FEVER }, byId.get('tpl_easy_run'), TODAY, TODAY)).toBeUndefined();
  });
});

describe('gap 6: build up after illness on moving and in Let op', () => {
  // Three days of fever and better today: heavy only after the first half of building back up.
  const RAMP = [ill('below_neck', addDays(TODAY, -3), TODAY)];
  it('a heavy training before heavyFrom asks first; ASCEND does not suggest that day', () => {
    expect(verdictOn(drag(week(), { illness: RAMP }), 'hi19', addDays(TODAY, 1))).toMatchObject({ kind: 'ask', askReason: 'Je bouwt op na ziekte, dus nog niets zwaars.', skipRules: ['ILL'] });
    const days = suggestMoveDates(week(), templates, 'hi19', [], program, undefined, 'automatic', TODAY, 7, { illness: RAMP }).map((d) => d.date);
    expect(days).not.toContain(addDays(TODAY, 1));
  });
  it('a heavy training you pinned yourself in the build up is in Let op, with a proposal', () => {
    const sessions = week().map((s) => (s.id === 'hi19' ? { ...s, scheduledDate: addDays(TODAY, 1), lock: LOCK, status: 'moved' as const, movedFromDate: addDays(MONDAY, 3) } : s));
    const input = check(sessions, { illness: RAMP });
    const c = weekConcerns(input, MONDAY).find((x) => x.rule === 'ILL')!;
    expect(c).toMatchObject({ headline: 'Je bouwt op na ziekte, en er staat een zware training.' });
    expect(planWeekFix(input, c, MONDAY)?.proposal?.changes).toEqual([expect.objectContaining({ plannedSessionId: 'hi19', action: 'remove' })]);
  });
});

describe('choice 1 of the owner: what you pinned yourself on a sick day is always in Let op', () => {
  it('sick: a pinned training of tomorrow', () => {
    const sessions = week().map((s) => (s.id === 'er17' ? { ...s, lock: LOCK } : s));
    const c = weekConcerns(check(sessions, { illness: [ill('stomach', TODAY)] }), MONDAY).filter((x) => x.rule === 'ILL');
    expect(c.map((x) => x.headline)).toEqual(['Je bent ziek, en er staat een training.']);
    expect(c[0].fact).toBe('Rustige duurloop op dinsdag 17 valt nog in je ziekte.');
    expect(c[0].notes).toEqual({ er17: 'je bent ziek' });
  });
  it('of the system: no report, reporting sick removes it', () => {
    expect(weekConcerns(check(week(), { illness: [ill('stomach', TODAY)] }), MONDAY).some((x) => x.rule === 'ILL')).toBe(false);
  });
  it('sick and without a gym at once: one report, sick goes first', () => {
    const sessions = week().map((s) => (s.id === 'ua18' ? { ...s, scheduledDate: addDays(TODAY, 1), lock: LOCK } : s));
    const c = weekConcerns(check(sessions, { illness: [ill('above_neck', TODAY)], leave: [period('no_gym', TODAY, addDays(TODAY, 3))] }), MONDAY);
    expect(c.filter((x) => x.finding.subjectId === 'ua18').map((x) => x.rule)).toEqual(['ILL']);
  });
  it('the planning does not read ILL: the round changes nothing about what is yours', () => {
    const sessions = week().map((s) => (s.id === 'er17' ? { ...s, lock: LOCK } : s));
    const input = check(sessions, { illness: [ill('stomach', TODAY)] });
    expect(validateWeeks(input).some((f) => f.rule === 'ILL')).toBe(false);
    expect(repairWeeks({ ...input, reportYours: true }).repairs.filter((r) => r.rule === 'ILL')).toEqual([]);
  });
});

describe('gap 10: lapsed and still catching up', () => {
  it('a training that lapsed on a sick day is not caught up', () => {
    const s = ps('x', 'tpl_easy_run', addDays(TODAY, -2));
    const t = byId.get('tpl_easy_run')!;
    expect(catchUpEligibility(s, t, { logged: false, today: TODAY, caughtUp: false }).ok).toBe(true);
    expect(catchUpEligibility(s, t, { logged: false, today: TODAY, caughtUp: false, pause: { illness: [ill('below_neck', addDays(TODAY, -3), addDays(TODAY, -1))] } })).toEqual({ ok: false, reason: 'paused' });
    expect(catchUpEligibility(s, t, { logged: false, today: TODAY, caughtUp: false, pause: { leave: [period('no_training', addDays(TODAY, -2), addDays(TODAY, -2))], templates } })).toEqual({ ok: false, reason: 'paused' });
  });
});

describe('gap 3 and 4: the calibration set knows sick, the week before a race and the quiet weeks', () => {
  const base = { date: TODAY, planned: [] as PlannedSession[], templates };
  it('gap 3: not when you are sick or building up, also not with nose or throat', () => {
    expect(calibrationBlock({ ...base, illness: [ill('above_neck', TODAY)] })).toBe('ill');
    expect(calibrationBlock({ ...base, illness: [ill('below_neck', addDays(TODAY, -3), addDays(TODAY, -1))] })).toBe('ill');
    expect(calibrationBlock(base)).toBeUndefined();
  });
  it('gap 4: the week before a race is the window of raceWeekGuard, not three days', () => {
    // The race is in the next week, five days after this Friday.
    const race = ps('race', 'tpl_race', addDays(TODAY, 9));
    expect(calibrationBlock({ ...base, planned: [race] })).toBeUndefined();
    expect(calibrationBlock({ ...base, date: addDays(TODAY, 4), planned: [race] })).toBe('test');
  });
  it('gap 4: no set to near failure in a quiet entry or the light week of a wave', () => {
    const quiet = quietWeeks({ reentryWeeks: [{ id: 'r', from: TODAY, until: addDays(TODAY, 6), factor: 0.75, reason: 'pause' }], around: TODAY });
    expect(quiet).toEqual([{ from: TODAY, until: addDays(TODAY, 6) }]);
    expect(calibrationBlock({ ...base, quietWeeks: quiet })).toBe('quiet');
    expect(calibrationBlock({ ...base, date: addDays(TODAY, 7), quietWeeks: quiet })).toBeUndefined();
  });
  it('gap 12: not with strength training off', () => {
    expect(calibrationBlock({ ...base, strengthOff: true })).toBe('off');
  });
});

describe('gap 8: adding something in a period without a gym, one answer', () => {
  const START = '2026-09-28';
  const prog: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, '2027-08-01', { [PHASE_BASE]: 4 })! };
  const DAYS: [string, number][] = [['tpl_herstel', 0], ['tpl_upper_a', 1], ['tpl_lower_a', 2], ['tpl_easy_run', 3], ['tpl_upper_b', 4], ['tpl_hill_intervals', 5], ['tpl_long_run', 6]];
  const planned: PlannedSession[] = [];
  for (let w = 0; w < 10; w++) {
    const monday = addDays(START, w * 7);
    for (const [templateId, d] of DAYS) planned.push(ps(`${monday}-${templateId}`, templateId, addDays(monday, d), { order: d }));
  }
  const logs = (before: string) => planned.filter((s) => s.scheduledDate < before && s.templateId !== 'tpl_herstel').map(log);
  const extra = (today: string, over: Partial<ExtraAdviceInputs> = {}) => proposeExtraSession({ today, program: prog, plannedSessions: planned, logs: logs(today), templates, planChangeLog: [], restDay: 1, gaps: [], respondedIds: new Set(), ...over })?.date;

  it('the extra training does not come on a day without a gym (owner: nothing is added)', () => {
    expect(extra('2026-11-02')).toBe('2026-11-03');
    expect(extra('2026-11-02', { leave: [period('no_gym', '2026-11-02', '2026-11-08')] })).not.toBe('2026-11-03');
    const days = extra('2026-11-02', { leave: [period('no_gym', '2026-11-02', '2026-11-08')] });
    expect(days === undefined || days > '2026-11-08').toBe(true);
  });
  it('how many per kind and the week prescription say the same: the added step', () => {
    const rules = dayRules({ today: TODAY, leave: [period('no_gym', TODAY, addDays(TODAY, 2))] });
    for (const t of [byId.get('tpl_easy_run')!, byId.get('tpl_upper_a')!, undefined]) expect(rules.may({ date: addDays(TODAY, 1), step: 'add', template: t })).toMatchObject({ ok: false, cause: 'nogym' });
    expect(rules.ok({ date: addDays(TODAY, 3), step: 'add' })).toBe(true);
  });
});

describe('gap 9: the week prescription knows sick', () => {
  it('adding refuses the days of your illness and your build up', () => {
    const sick = dayRules({ today: TODAY, illness: [ill('above_neck', TODAY)] });
    expect(sick.ok({ date: addDays(TODAY, 1), step: 'add' })).toBe(false);
    expect(sick.ok({ date: addDays(TODAY, 2), step: 'add' })).toBe(true);
    const ramp = dayRules({ today: TODAY, illness: [ill('below_neck', addDays(TODAY, -3), TODAY)] });
    const until = ramp.facts(TODAY).find((f) => f.cause === 'ramp')!.until!;
    expect(ramp.ok({ date: until, step: 'add' })).toBe(false);
    expect(ramp.ok({ date: addDays(until, 1), step: 'add' })).toBe(true);
  });
});

describe('gap 11: the build up after illness in every gate', () => {
  it('mayPropose is the old gate of the eleven proposals', () => {
    expect(mayPropose(TODAY, [])).toBe(true);
    expect(mayPropose(TODAY, [ill('above_neck', TODAY)])).toBe(false);
    expect(mayPropose(TODAY, [ill('stomach', addDays(TODAY, -3), addDays(TODAY, -1))])).toBe(false);
    expect(mayPropose(TODAY, [ill('stomach', addDays(TODAY, -30), addDays(TODAY, -28))])).toBe(true);
  });
  it('the extra training and the proposal on a bad morning wait during the build up too', () => {
    const RAMP = [ill('below_neck', addDays(TODAY, -3), addDays(TODAY, -1))];
    expect(extraRunEarned({ today: TODAY, program: null as unknown as Program, plannedSessions: [], logs: [], templates, planChangeLog: [], gaps: [], respondedIds: new Set(), illnessEpisodes: RAMP } as unknown as ExtraAdviceInputs, MONDAY)).toEqual({ earned: false, reason: 'Je bent ziek gemeld of bouwt op na ziekte.' });
    const morning = (illnessEpisodes: IllnessEpisode[]) => morningProposalCause({
      today: TODAY, rule: { date: TODAY, signals: [], offCount: 2, askTired: true, line: '' }, plannedSessions: [ps('h', 'tpl_hill_intervals', TODAY)], templates, logs: [], illnessEpisodes, enabled: true,
    });
    expect(morning([])?.session.id).toBe('h');
    expect(morning(RAMP)).toBeUndefined();
  });
});

describe('the drag sheet: two sentences at most, and Let op not double', () => {
  // A cold, Benen A done today, and Benen B dragged from Thursday to Tuesday, the rest day.
  const COLD = [ill('above_neck', TODAY)];
  const plan = [ps('la16', 'tpl_lower_a', TODAY), ps('lb19', 'tpl_lower_b', addDays(TODAY, 3))];
  const logs = [log(plan[0])];
  it('the strongest reason and the 48 hours short, with "al gedaan" and not "al geweest"', () => {
    const ctx: DragContext = { sessions: plan, templates, logs, program, asOf: TODAY, sameDayPairingPreference: 'automatic', move: { illness: COLD, restDay: 2 } };
    const verdict = dayVerdicts(ctx, 'lb19', MONDAY).find((v) => v.date === addDays(TODAY, 1))!;
    expect(verdict).toMatchObject({ kind: 'rest', askReason: 'Je bent verkouden, dus niets zwaars. Dit is je rustdag.', skipRules: ['REST-DAY', 'ILL'] });
    const proposal = proposeMove(plan, templates, 'lb19', addDays(TODAY, 1), logs, program, undefined, 'automatic', TODAY);
    expect(proposal.reason).not.toMatch(/al geweest/);
    const decision = decideMove(proposal, { verdict });
    expect(decision.action).toBe('ask');
    expect(decision.proposal.reason).toBe(`Je bent verkouden, dus niets zwaars. Dicht op ${byId.get('tpl_lower_a')!.name}, liefst 48 uur ertussen.`);
    expect(decision.proposal.reason.split('. ').length).toBeLessThanOrEqual(2);
  });
  it('the short sentence replaces only the conflict: a test run or what a period set down stays', () => {
    const ctx: DragContext = { sessions: plan, templates, logs, program, asOf: TODAY, sameDayPairingPreference: 'automatic', move: { illness: COLD, restDay: 2 } };
    const verdict = dayVerdicts(ctx, 'lb19', MONDAY).find((v) => v.date === addDays(TODAY, 1))!;
    const proposal = proposeMove(plan, templates, 'lb19', addDays(TODAY, 1), logs, program, undefined, 'automatic', TODAY);
    const short = `Dicht op ${byId.get('tpl_lower_a')!.name}, liefst 48 uur ertussen.`;
    expect(decideMove(proposal, { verdict, askAlways: PLACED_ASK_REASON }).proposal.reason).toBe(`Je bent verkouden, dus niets zwaars. ${PLACED_ASK_REASON} ${short}`);
    expect(decideMove(proposal, { verdict, askAlways: true }).proposal.reason).toBe(`Je bent verkouden, dus niets zwaars. ${TEST_ASK_REASON} ${short}`);
  });
  it('a day that already says what Let op would say skips that report', () => {
    const ctx = drag(week(), { illness: [ill('below_neck', addDays(TODAY, -3), TODAY)], leave: [period('no_gym', addDays(TODAY, 1), addDays(TODAY, 1))] });
    expect(verdictOn(ctx, 'ua18', addDays(TODAY, 1)).skipRules).toEqual(['NO-GYM', 'ILL']);
  });
});

describe('the date picker refuses a day that is closed, with the sentence of dragging', () => {
  const t = byId.get('tpl_easy_run')!;
  const tomorrow = addDays(TODAY, 1);
  it('koorts', () => {
    expect(keptRefusal({ illness: [ill('below_neck', TODAY)] }, t, tomorrow, TODAY)).toBe('Dinsdag 17 november valt nog in je ziekte.');
  });
  it('the day of your goal and later', () => {
    expect(keptRefusal({ goalDay: tomorrow }, t, tomorrow, TODAY)).toBe('Dinsdag 17 november ligt op of na je doel.');
    expect(keptRefusal({ goalDay: tomorrow }, t, addDays(tomorrow, 1), TODAY)).toBe('Woensdag 18 november ligt op of na je doel.');
    expect(keptRefusal({ goalDay: tomorrow }, t, TODAY, TODAY)).toBeUndefined();
  });
  it('vacation and trek ask first and do not refuse', () => {
    for (const [kind, ask] of [['no_training', 'Je hebt dan vakantie.'], ['trek', 'Je bent dan op tocht.']] as const) {
      const context = { leave: [period(kind, tomorrow, tomorrow)] };
      expect(keptRefusal(context, t, tomorrow, TODAY)).toBeUndefined();
      expect(keptAsk(context, t, tomorrow, TODAY)).toBe(ask);
    }
  });
  it('a day that asks first or is possible: no refusal', () => {
    expect(keptRefusal({ illness: [ill('above_neck', TODAY)] }, t, tomorrow, TODAY)).toBeUndefined();
    expect(keptRefusal({ illness: [ill('above_neck', TODAY)] }, byId.get('tpl_hill_intervals')!, tomorrow, TODAY)).toBeUndefined();
    expect(keptRefusal({}, t, tomorrow, TODAY)).toBeUndefined();
  });
});

describe('ILL in Let op: the second sentence belongs to the kind', () => {
  const mine = (id: string, date: string) => week().map((s) => (s.id === id ? { ...s, scheduledDate: date, lock: LOCK } : s));
  const why = (illness: IllnessEpisode[], id: string) => weekConcerns(check(mine(id, addDays(TODAY, 1)), { illness }), MONDAY).find((c) => c.rule === 'ILL')!;
  it('sick: what you miss does not count as missed', () => {
    const c = why([ill('stomach', TODAY)], 'er17');
    expect(c.finding.illness).toBe('ill');
    expect(c.why).toBe('Je zette deze training zelf hier of accepteerde hem in een voorstel, dus eerst komt de vraag. Wat je mist terwijl je ziek bent, telt niet als gemist.');
  });
  it('cold and build up: easy moving is allowed', () => {
    const cold = why([ill('above_neck', TODAY)], 'hi19');
    expect(cold.finding.illness).toBe('ill_light');
    expect(cold.why).toBe('Je zette deze training zelf hier of accepteerde hem in een voorstel, dus eerst komt de vraag. Rustig bewegen mag wel, niets zwaars.');
    const ramp = why([ill('below_neck', addDays(TODAY, -3), TODAY)], 'hi19');
    expect(ramp.finding.illness).toBe('ramp');
    expect(ramp.headline).toBe('Je bouwt op na ziekte, en er staat een zware training.');
  });
});

// A test or race on a day with a fever is reported in Let op, and a training may also move to a calm day.
describe('sick in Let op, also a test or race, and moving as a proposal', () => {
  const FEVER = [ill('below_neck', TODAY)];
  const COLD = [ill('above_neck', TODAY)];
  const TUE = addDays(MONDAY, 1);
  const withAnchor = (templateId: string): PlannedSession[] => [ps('an17', templateId, TUE), ps('ua18', 'tpl_upper_a', addDays(MONDAY, 2)), ps('lr21', 'tpl_long_run', addDays(MONDAY, 5))];
  const ills = (input: CheckInput) => weekConcerns(input, MONDAY).filter((c) => c.rule === 'ILL');

  it('a test run on a fever day: in Let op, with a proposal to move it, never to let it lapse', () => {
    const input = check(withAnchor('tpl_test_run'), { illness: FEVER });
    const [c] = ills(input);
    expect(c).toMatchObject({ headline: 'Je bent ziek, en er staat een testloop.', fact: 'Testloop 5 km op dinsdag 17 valt nog in je ziekte.', notes: { an17: 'je bent ziek' } });
    expect(c.finding.level).toBe(2);
    const fix = planWeekFix(input, c, MONDAY)!;
    const all = [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal!)].flatMap((p) => p.changes);
    expect(all.every((x) => x.action === 'move' && x.plannedSessionId === 'an17')).toBe(true);
    // Not to a day that the illness still holds, today and tomorrow.
    expect(all.every((x) => x.toDate! > addDays(TODAY, 1))).toBe(true);
  });

  it('a race on a fever day: in Let op, without a proposal; it does not shift', () => {
    const input = check(withAnchor('tpl_race'), { illness: FEVER });
    const [c] = ills(input);
    expect(c).toMatchObject({ headline: 'Je bent ziek, en je wedstrijd staat er.', why: 'Ziek train je niet. Je wedstrijd schuift niet mee. Of je start, kies je zelf.' });
    expect(planWeekFix(input, c, MONDAY)).toBeNull();
  });

  // With a lock, a test or race is level 1, so the choice looks at the role.
  it('with a slot: a test only move, a race never a proposal, always their own text', () => {
    const locked = (templateId: string) => withAnchor(templateId).map((s) => (s.id === 'an17' ? { ...s, lock: LOCK } : s));
    const testInput = check(locked('tpl_test_run'), { illness: FEVER });
    const [t] = ills(testInput);
    expect(t.finding.level).toBe(1);
    expect(t).toMatchObject({ headline: 'Je bent ziek, en er staat een testloop.', why: 'Ziek zegt een testloop niets over je vorm. Hij schuift alleen met jouw Akkoord.' });
    const fix = planWeekFix(testInput, t, MONDAY)!;
    const all = [fix.proposal!, ...(fix.options ?? []).map((o) => o.proposal!)].flatMap((p) => p.changes);
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((x) => x.action === 'move')).toBe(true);
    const raceInput = check(locked('tpl_race'), { illness: FEVER });
    const [r] = ills(raceInput);
    expect(r.finding.level).toBe(1);
    expect(r).toMatchObject({ headline: 'Je bent ziek, en je wedstrijd staat er.', why: 'Ziek train je niet. Je wedstrijd schuift niet mee. Of je start, kies je zelf.' });
    expect(planWeekFix(raceInput, r, MONDAY)).toBeNull();
  });

  it('stomach flu is sick too: the same text, without fever in it', () => {
    const [c] = ills(check(withAnchor('tpl_race'), { illness: [ill('stomach', TODAY)] }));
    expect(c.finding.illness).toBe('ill');
    expect(c.why).toBe('Ziek train je niet. Je wedstrijd schuift niet mee. Of je start, kies je zelf.');
    expect(`${c.headline} ${c.why}`).not.toMatch(/koorts/i);
    const [t] = ills(check(withAnchor('tpl_test_run'), { illness: [ill('stomach', TODAY)] }));
    expect(t.why).toBe('Ziek zegt een testloop niets over je vorm. Hij schuift alleen met jouw Akkoord.');
  });

  it('sick: a test goes to the furthest fitting day of the week', () => {
    // Only the test in the week: every day from Wednesday to Saturday fits and Sunday is the rest day.
    const input = check([ps('an17', 'tpl_test_run', TUE)], { illness: FEVER });
    const fix = planWeekFix(input, ills(input)[0], MONDAY)!;
    expect(fix.proposal!.changes).toEqual([expect.objectContaining({ plannedSessionId: 'an17', action: 'move', toDate: addDays(MONDAY, 5) })]);
  });

  it('with nose or throat a test is not there: only fever or stomach flu', () => {
    expect(ills(check(withAnchor('tpl_test_run'), { illness: COLD }))).toEqual([]);
    expect(ills(check(withAnchor('tpl_test_run')))).toEqual([]);
  });

  // Under the heading "Je bent verkouden" the explanation is about a cold, and never "Ziek train je niet".
  it('with a cold or in the build up: the help on a test or race fits the heading', () => {
    const locked = (templateId: string) => withAnchor(templateId).map((s) => (s.id === 'an17' ? { ...s, lock: LOCK } : s));
    const [race] = ills(check(locked('tpl_race'), { illness: COLD }));
    expect(race).toMatchObject({ headline: 'Je bent verkouden, en je wedstrijd staat er.', why: 'Verkouden loop je geen wedstrijd voluit. Je wedstrijd schuift niet mee. Of je start, kies je zelf.' });
    const [test] = ills(check(locked('tpl_test_run'), { illness: COLD }));
    expect(test).toMatchObject({ headline: 'Je bent verkouden, en er staat een testloop.', why: 'Verkouden zegt een testloop weinig over je vorm. Hij schuift alleen met jouw Akkoord.' });
    for (const c of [race, test]) expect(c.why).not.toMatch(/^Ziek/);
    const RAMP = [ill('below_neck', addDays(TODAY, -3), addDays(TODAY, -1))];
    const [rampRace] = ills(check(locked('tpl_race'), { illness: RAMP }));
    expect(rampRace.headline).toBe('Je bouwt op na ziekte, en je wedstrijd staat er.');
    expect(rampRace.why).toBe('In je opbouw na ziekte loop je nog niet voluit. Je wedstrijd schuift niet mee. Of je start, kies je zelf.');
  });

  it('with a cold: first to an easy day, then let it lapse', () => {
    const sessions = withAnchor('tpl_hill_intervals').map((s) => (s.id === 'an17' ? { ...s, lock: LOCK } : s));
    const input = check(sessions, { illness: COLD });
    const [c] = ills(input);
    const fix = planWeekFix(input, c, MONDAY)!;
    expect(fix.proposal!.changes).toEqual([expect.objectContaining({ plannedSessionId: 'an17', action: 'move' })]);
    expect(fix.options!.map((o) => o.proposal!.changes[0].action)).toEqual(['move', 'remove']);
    expect(fix.options![0].label).toBe('Heuvelintervallen verplaatsen');
  });

  it('with fever: first let it lapse, then to an easy day', () => {
    const sessions = withAnchor('tpl_easy_run').map((s) => (s.id === 'an17' ? { ...s, lock: LOCK } : s));
    const input = check(sessions, { illness: FEVER });
    const fix = planWeekFix(input, ills(input)[0], MONDAY)!;
    expect(fix.options!.map((o) => o.proposal!.changes[0].action)).toEqual(['remove', 'move']);
  });
});
