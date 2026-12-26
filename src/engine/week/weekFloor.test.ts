import { describe, expect, it } from 'vitest';
import { planPass, type PlanPassContext } from '../planning/planPass';
import { planWeekFloor, resolveWeekFloor, weekFloorAdvice, weekFloorSub, weekFloorTitle, type WeekFloorInput } from './weekFloor';
import { isFloorWeek } from './floorWeeks';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { leftOutOfCount } from './weekLogs';
import { replacedByPlanRows } from '../forge/program/replacedRows';
import { skipReason } from '../history/skipReason';
import { extraRunEarned } from '../history/extraRun';
import { layoutPhasesForGoal, PHASE_BASE } from '../planning/programLayout';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';

const { templates } = buildDefaultProgramData();
const START = '2026-09-28';
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, '2027-08-01', { [PHASE_BASE]: 4 })! };
const MON = '2026-11-02';
const day = (n: number) => addDays(MON, n);
const row = (templateId: string, d: number, over: Partial<PlannedSession> = {}): PlannedSession =>
  ({ id: `${templateId}@${d}`, templateId, scheduledDate: day(d), weekStartDate: MON, status: 'planned', order: d, ...over });
const logOf = (s: PlannedSession): SessionLog =>
  ({ id: `l-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: templates.find((t) => t.id === s.templateId)!.type, completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T10:00:00Z`, variant: 'full', durationMinutes: 45, source: 'manual' } as SessionLog);
// Recovery, upper body A, legs A, easy run, upper body B, hills, long run.
const week = (): PlannedSession[] => [
  row('tpl_herstel', 0), row('tpl_upper_a', 1), row('tpl_lower_a', 2), row('tpl_easy_run', 3), row('tpl_upper_b', 4), row('tpl_hill_intervals', 5), row('tpl_long_run', 6),
];
// One strength training stays here, unless a test says otherwise.
const input = (today: string, sessions: PlannedSession[], over: Partial<WeekFloorInput> = {}): WeekFloorInput =>
  ({ floor: resolveWeekFloor({ floorStrength: 1 }), today, sessions, logs: [], templates, planChangeLog: [], ...over });
const ids = (rows: PlannedSession[]) => rows.map((s) => s.templateId);

/** The proposal after Akkoord: the rows with its lock, and the change log. */
function accept(inp: WeekFloorInput): { sessions: PlannedSession[]; log: PlanChangeProposal[] } {
  const proposal = weekFloorAdvice(planWeekFloor(inp)!, templates).proposal!;
  const { sessions } = applyPlanChangeItems(proposal.changes, [...inp.sessions], undefined, { by: 'proposal', at: 'x', proposalId: proposal.id });
  return { sessions, log: [...inp.planChangeLog, { ...proposal, resolution: 'accepted', resolvedAt: `${inp.today}T10:00:00Z` }] };
}

describe('WEEK-FLOOR: what stays', () => {
  it('the advice follows the plan: two strength trainings with three or more in the week, otherwise one', () => {
    const plan = (sessions: PlannedSession[], over: Partial<WeekFloorInput> = {}, today = day(0)) => planWeekFloor(input(today, sessions, { floor: resolveWeekFloor({}), ...over }))!;
    const strength = (p: { stays: PlannedSession[] }) => ids(p.stays).filter((id) => /upper|lower/.test(id));
    const three = plan(week());
    expect(ids(three.stays)).toEqual(['tpl_upper_a', 'tpl_lower_a', 'tpl_long_run']);
    expect(three.twoByPlan).toBe(true);
    expect(weekFloorAdvice(three, templates).why).toContain('Je houdt er twee, omdat er in je plan drie of meer');
    const noUpperB = week().filter((s) => s.templateId !== 'tpl_upper_b');
    expect(strength(plan(noUpperB))).toEqual(['tpl_upper_a']);
    expect(plan(noUpperB).twoByPlan).toBe(false);
    // Done and missed ones are part of the plan, and so is one you skipped yourself.
    expect(strength(plan(week(), { logs: [logOf(week()[1])] }, day(2)))).toEqual(['tpl_lower_a']);
    expect(strength(plan(week(), {}, day(2)))).toEqual(['tpl_lower_a', 'tpl_upper_b']);
    const skipped = (by: 'user' | 'proposal') => week().map((s) => (s.templateId === 'tpl_upper_b' ? { ...s, status: 'skipped' as const, lock: { by, at: 'x' } } : s));
    expect(strength(plan(skipped('user')))).toHaveLength(2);
    expect(strength(plan(skipped('proposal')))).toHaveLength(1);
    // A missed one that ASCEND set to skipped itself has no lock; one that Minder left out is not in the plan.
    const auto = (over: Partial<PlannedSession>) => week().map((s) => (s.templateId === 'tpl_upper_a' ? { ...s, status: 'skipped' as const, ...over } : s));
    expect(strength(plan(auto({}), {}, day(2)))).toEqual(['tpl_lower_a', 'tpl_upper_b']);
    expect(strength(plan(auto({ amount: { kind: 'strength', change: 'left_out' } }), {}, day(2)))).toEqual(['tpl_lower_a']);
    // Three that stay because you moved them: the why does not speak of two.
    const yours = plan(week().map((s) => (/upper|lower/.test(s.templateId) ? { ...s, lock: { by: 'user' as const, at: 'x' } } : s)));
    expect(strength(yours)).toHaveLength(3);
    expect(weekFloorAdvice(yours, templates).why).not.toContain('Je houdt er twee');
    // A training caught up within the week counts once, one from the week before not at all.
    const caught = (fromDate: string) => ({ id: 'c', templateId: 'tpl_upper_a', scheduledDate: day(6), weekStartDate: MON, status: 'planned', order: 9, catchUp: { fromId: 'tpl_upper_a@1', fromDate } } as PlannedSession);
    expect(plan([...noUpperB.map((s) => (s.templateId === 'tpl_upper_a' ? { ...s, status: 'skipped' as const, lock: { by: 'user' as const, at: 'x' } } : s)), caught(day(1))], {}, day(2)).twoByPlan).toBe(false);
    expect(plan([...noUpperB, caught(day(-3))]).twoByPlan).toBe(false);
  });

  it('a heavy leg day you did counts on its real day for the 48 hours', () => {
    // Legs on Monday, Wednesday and Friday; the one of Monday was done on Tuesday.
    const legs = [row('tpl_lower_a', 0), { ...row('tpl_lower_a', 2), id: 'wed' }, { ...row('tpl_lower_a', 4), id: 'fri' }, row('tpl_easy_run', 5)];
    const done = { ...logOf(legs[0]), completedDate: day(1) };
    const kept = planWeekFloor(input(day(2), legs, { floor: resolveWeekFloor({}), logs: [done] }))!;
    expect(kept.stays.map((s) => s.id)).toEqual(['fri']);
    // Without another choice the near one stays.
    expect(planWeekFloor(input(day(2), legs.filter((s) => s.id !== 'fri'), { floor: resolveWeekFloor({ floorStrength: 2 }), logs: [done] }))!.stays.map((s) => s.id)).toEqual(['wed']);
  });

  it('with one kept, one strength training and the long training stay; the rest lapses', () => {
    const plan = planWeekFloor(input(day(0), week()))!;
    expect(ids(plan.stays)).toEqual(['tpl_upper_a', 'tpl_long_run']);
    expect(ids(plan.lapses)).toEqual(['tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hill_intervals']);
  });

  it('the training Ascend calls the key training stays, beside the long one', () => {
    const keyFocus = { goal: 'run_race', variant: '10k' } as const;
    const plan = planWeekFloor(input(day(0), week(), { keyFocus }))!;
    expect(ids(plan.stays)).toEqual(['tpl_upper_a', 'tpl_hill_intervals', 'tpl_long_run']);
    expect(weekFloorAdvice(plan, templates).why).toContain('Je sleuteltraining blijft staan');
    // Intervals go before hills for a 10 km, so the hills lapse then.
    const both = [...week(), row('tpl_intervals', 3, { id: 'blocks' })];
    expect(ids(planWeekFloor(input(day(0), both, { keyFocus }))!.stays)).toEqual(['tpl_upper_a', 'tpl_intervals', 'tpl_long_run']);
    // Done this week: nothing more is asked.
    const done = both.find((s) => s.id === 'blocks')!;
    const after = planWeekFloor(input(day(4), both, { keyFocus, logs: [logOf(done)] }))!;
    expect(ids(after.stays)).toEqual(['tpl_upper_b', 'tpl_long_run']);
    expect(after.key).toBe(false);
    // For a trek the long training is the key one, and whether it stays is your choice.
    const trek = planWeekFloor(input(day(0), week(), { keyFocus: { goal: 'trek_hut' }, floor: resolveWeekFloor({ floorStrength: 1, floorLong: false }) }))!;
    expect(ids(trek.stays)).toEqual(['tpl_upper_a']);
  });

  it('follows the choice: two strength trainings, none, or without the long training', () => {
    const stays = (s: Parameters<typeof resolveWeekFloor>[0]) => ids(planWeekFloor(input(day(0), week(), { floor: resolveWeekFloor(s) }))!.stays);
    expect(stays({ floorStrength: 2 })).toEqual(['tpl_upper_a', 'tpl_lower_a', 'tpl_long_run']);
    expect(stays({ floorStrength: 0 })).toEqual(['tpl_long_run']);
    expect(stays({ floorStrength: 1, floorLong: false })).toEqual(['tpl_upper_a']);
    expect(resolveWeekFloor({ floorStrength: 7, floorLong: 'ja' })).toEqual({ strength: 'plan', long: true });
  });

  it('what you did this week counts, also a loose log', () => {
    const sessions = week();
    expect(ids(planWeekFloor(input(day(2), sessions, { logs: [logOf(sessions[1])] }))!.stays)).toEqual(['tpl_long_run']);
    // The long run was yesterday, so upper body goes before the heavy legs of today.
    const loose = { ...logOf(sessions[6]), id: 'loose', plannedSessionId: undefined, completedDate: day(1) } as SessionLog;
    expect(ids(planWeekFloor(input(day(2), sessions, { logs: [loose] }))!.stays)).toEqual(['tpl_upper_b']);
  });

  it('two leg days do not stand next to each other when there is another choice', () => {
    const sessions = [row('tpl_lower_a', 5), row('tpl_lower_b', 6), row('tpl_upper_b', 6, { order: 9 }), row('tpl_easy_run', 4)];
    expect(ids(planWeekFloor(input(day(3), sessions, { floor: { strength: 2, long: true } }))!.stays)).toEqual(['tpl_lower_a', 'tpl_upper_b']);
  });

  it('never takes a test, what you moved yourself, a fixed appointment or the training running in Forge', () => {
    const sessions = week().map((s) => (s.templateId === 'tpl_easy_run' ? { ...s, status: 'moved' as const, lock: { by: 'user' as const, at: 'x' } }
      : s.templateId === 'tpl_hill_intervals' ? { ...s, templateId: 'tpl_test_run' } : s));
    const plan = planWeekFloor(input(day(2), sessions, { openDraft: 'tpl_lower_a@2' }))!;
    expect(ids(plan.lapses)).toEqual(['tpl_upper_b']);
    const fixed = week().map((s) => (s.templateId === 'tpl_easy_run' ? { ...s, fixed: true } : s)) as PlannedSession[];
    expect(ids(planWeekFloor(input(day(2), fixed))!.lapses)).not.toContain('tpl_easy_run');
  });

  it('the calibration walk stays', () => {
    const sessions = [...week(), row('tpl_ijktocht', 5)];
    expect(ids(planWeekFloor(input(day(0), sessions))!.stays)).toContain('tpl_ijktocht');
  });

  it('what is past stays as it was and is only named', () => {
    const plan = planWeekFloor(input(day(3), week()))!;
    expect(plan.missed).toBe(2);
    expect(ids([...plan.stays, ...plan.lapses])).not.toContain('tpl_upper_a');
    expect(weekFloorAdvice(plan, templates).effect).toContain('Wat je eerder deze week miste, blijft gemist.');
  });
});

describe('WEEK-FLOOR: when there is nothing to propose', () => {
  it('nothing would lapse, ill, the week before a race, or already such a week', () => {
    expect(planWeekFloor(input(day(6), week()))).toBeUndefined();
    expect(planWeekFloor(input(day(0), week(), { illness: [{ id: 'i', startDate: day(0), kind: 'fever' } as never] }))).toBeUndefined();
    expect(planWeekFloor(input(day(0), week(), { raceGoals: [{ raceDate: day(6) }] }))).toBeUndefined();
    const after = accept(input(day(0), week()));
    expect(planWeekFloor(input(day(1), after.sessions, { planChangeLog: after.log }))).toBeUndefined();
  });
});

describe('WEEK-FLOOR: after Akkoord', () => {
  const base = input(day(0), week());

  it('what lapses is not missed, reads Vervallen, and the logs stay out of it', () => {
    const { sessions, log } = accept(base);
    const out = leftOutOfCount(sessions, log, [], day(6), undefined, { periods: [], templates: new Map(templates.map((t) => [t.id, t])), loggedIds: new Set() });
    const lapsed = sessions.filter((s) => s.status === 'skipped');
    expect(lapsed).toHaveLength(4);
    for (const s of lapsed) {
      expect(out(s.id), s.id).toBe(true);
      expect(skipReason({ session: s, today: day(1), logged: false, proposals: log, template: templates.find((t) => t.id === s.templateId) } as Parameters<typeof skipReason>[0])?.word).toBe('Vervallen');
    }
    expect(out('tpl_upper_a@1')).toBe(false);
  });

  it('the planning run leaves the lapsed rows in the week', () => {
    const { sessions, log } = accept(base);
    expect(replacedByPlanRows(sessions, log, [], templates)).toEqual([]);
    expect(replacedByPlanRows(sessions, log.map((p) => ({ ...p, trigger: 'training_time_changed' as never })), [], templates)).toHaveLength(4);
  });

  it('is such a week until you undo it', () => {
    const { sessions, log } = accept(base);
    expect(isFloorWeek(day(4), log, sessions)).toBe(true);
    expect(isFloorWeek(day(7), log, sessions)).toBe(false);
    // Week opnieuw plannen put the lapsed rows back.
    expect(isFloorWeek(day(4), log, week())).toBe(false);
    // One of them back without a replan leaves the week as it is; skipped again with your own lock it no longer counts.
    const back = sessions.map((s) => (s.templateId === 'tpl_easy_run' ? week().find((w) => w.id === s.id)! : s));
    expect(isFloorWeek(day(4), log, back)).toBe(true);
    const yours = week().map((s) => (s.templateId === 'tpl_easy_run' ? { ...s, status: 'skipped' as const, lock: { by: 'user' as const, at: 'x' } } : s));
    expect(isFloorWeek(day(4), log, yours)).toBe(false);
    expect(isFloorWeek(day(4), [...log, { ...log[0], id: 'undo', trigger: 'plan_update', changes: [], revertsProposalId: log[0].id } as unknown as PlanChangeProposal], sessions)).toBe(false);
    expect(isFloorWeek(day(4), [{ ...log[0], resolution: 'declined' } as unknown as PlanChangeProposal], sessions)).toBe(false);
  });

  it('nothing asks for more in such a week, and it earns no extra run', () => {
    const { sessions, log } = accept(base);
    const inputs = (planChangeLog: PlanChangeProposal[]): AdviceInputs => ({
      logs: [], plannedSessions: planChangeLog.length ? sessions : week(), templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: day(3), restDay: 1,
      extraSession: { planChangeLog } as unknown as AdviceInputs['extraSession'],
    });
    const asking = ['MISSED', 'SKIPPED-KEY-TO-REST', 'WEEK-FULL', 'EXTRA-SESSION', 'REPEAT-WEEK'];
    // Without the floor the missed training of Tuesday or Wednesday is asked back.
    expect(computeAdvice(inputs([])).length).toBeGreaterThan(0);
    expect(computeAdvice(inputs(log)).filter((a) => asking.some((r) => a.ruleId.startsWith(r)))).toEqual([]);
    const earned = extraRunEarned({ today: day(8), program, plannedSessions: sessions, logs: [], templates, planChangeLog: log, ambition: 'balanced' } as never, day(7));
    expect(earned.earned).toBe(false);
    expect(earned.reason).toContain('alleen het belangrijkste');
  });

  it('the reason follows the choice', () => {
    const why = (floorStrength: number, floorLong: boolean) => weekFloorAdvice(planWeekFloor(input(day(0), week(), { floor: resolveWeekFloor({ floorStrength, floorLong }) }))!, templates).why;
    expect(why(1, true)).toContain('Met één krachttraining per week');
    expect(why(0, true)).toContain('Kracht vervalt, want jij koos');
    expect(why(0, true)).not.toContain('Met één krachttraining');
    // Both strength trainings are past and missed: the week holds no strength, whatever the setting says.
    const late = planWeekFloor(input(day(5), week()));
    expect(late).toBeDefined();
    expect(weekFloorAdvice(late!, templates).why).toContain('Er staat deze week geen krachttraining meer.');
    // Nothing would stay: the row and the sheet say so.
    const none = planWeekFloor(input(day(5), week().slice(0, 6)))!;
    expect(weekFloorTitle(none)).toBe('De rest van je week laten vervallen');
    expect(weekFloorAdvice(none, templates).title).toBe(weekFloorTitle(none));
    expect(why(1, false)).toContain('Je lange training hoeft niet');
  });

  it('a training from before the start of the program was never missed', () => {
    expect(planWeekFloor(input(day(3), week(), { programStart: day(2) }))!.missed).toBe(1);
  });

  it.each(['strength', 'long', 'easy', 'hard'] as const)('Meer and Minder of %s leave the week alone, whatever stays', (kind) => {
    for (const floorStrength of [0, 1, 2, 3]) {
      const next = week().map((s) => ({ ...s, id: `${s.id}/7`, scheduledDate: addDays(s.scheduledDate, 7), weekStartDate: day(7) }));
      const plan = planWeekFloor(input(day(0), [...week(), ...next], { floor: resolveWeekFloor({ floorStrength }) }));
      if (!plan) continue;
      const { sessions, log } = accept(input(day(0), [...week(), ...next], { floor: resolveWeekFloor({ floorStrength }) }));
      for (const amount of ['more', 'less'] as const) {
        let n = 0;
        const after = planPass(sessions, { today: day(0), logs: [], templates, program, blocks: [], restDay: 1, newId: () => `n${n++}`, kindAmounts: { [kind]: amount }, planChangeLog: log } as PlanPassContext).sessions;
        const open = (all: PlannedSession[]) => all.filter((s) => s.scheduledDate <= day(6) && s.status !== 'skipped').map((s) => s.id).sort();
        expect(open(after), `${kind} ${amount} ${floorStrength}`).toEqual(open(sessions));
      }
    }
  });

  it('three weeks in a row says that the plan itself may be too much', () => {
    let log: PlanChangeProposal[] = [];
    let all: PlannedSession[] = [];
    let streak = 0;
    for (const w of [-14, -7, 0]) {
      const shifted = week().map((s) => ({ ...s, id: `${s.id}/${w}`, scheduledDate: addDays(s.scheduledDate, w), weekStartDate: addDays(MON, w) }));
      const inp = input(day(w), [...all, ...shifted], { planChangeLog: log });
      const plan = planWeekFloor(inp)!;
      streak = plan.streak;
      expect(weekFloorAdvice(plan, templates).effect.includes('week op rij')).toBe(w === 0);
      ({ log, sessions: all } = accept(inp));
    }
    expect(streak).toBe(3);
  });
});

it('names what else stays: a planned walk and a training a holiday decides about', () => {
  // Kracht and the long training switched off, so no training stays by choice.
  const none = { floor: resolveWeekFloor({ floorStrength: 0, floorLong: false }) };
  const only = (over: PlannedSession[], more: Partial<WeekFloorInput> = {}) => planWeekFloor(input(day(3), [...week(), ...over], { ...none, ...more }))!;
  const bare = only([]);
  expect(weekFloorTitle(bare)).toBe('De rest van je week laten vervallen');
  expect(weekFloorAdvice(bare, templates).effect).toContain('Er blijft deze week geen training meer staan.');

  const walk = only([row('tpl_walk', 5)]);
  expect(ids(walk.also)).toEqual(['tpl_walk']);
  expect(ids(walk.lapses)).toEqual(ids(bare.lapses));
  const advice = weekFloorAdvice(walk, templates);
  expect(advice.effect).toMatch(/^Dit blijft staan: wandeling van za 7 november\. De rest vervalt/);
  expect(advice.title).toBe('Je andere trainingen laten vervallen');
  expect(weekFloorTitle(walk)).toBe(advice.title);
  expect(weekFloorSub(walk)).toBe('Druk of moe? 1 blijft, 4 vervallen.');

  // Beside a training that does stay, in the order of the days.
  const both = planWeekFloor(input(day(3), [...week(), row('tpl_walk', 5)]))!;
  expect(weekFloorAdvice(both, templates).effect).toMatch(/^Dit blijft staan: bovenlichaam B van vr 6 november, wandeling van za 7 november en lange /);
  expect(weekFloorTitle(both)).toBe('Alleen het belangrijkste deze week');

  // Past, skipped or done: it is no longer standing.
  expect(only([row('tpl_walk', 1)]).also).toEqual([]);
  expect(only([row('tpl_walk', 5, { status: 'skipped' })]).also).toEqual([]);
  const done = row('tpl_walk', 3);
  expect(only([done], { logs: [logOf(done)] }).also).toEqual([]);

  // A strength training that belongs to a holiday stays, so the reason may not say that there is none left.
  const held = only([row('tpl_upper_a', 5, { id: 'held', leave: { periodId: 'v1', role: 'placed' } })]);
  expect(held.also.map((s) => s.id)).toEqual(['held']);
  expect(weekFloorAdvice(held, templates).why).not.toMatch(/geen krachttraining meer|Kracht vervalt/);
});

it('the texts: singular, plural and no dash characters', () => {
  const plan = planWeekFloor(input(day(0), week()))!;
  expect(weekFloorSub(plan)).toBe('Druk of moe? 2 blijven, 4 vervallen.');
  expect(weekFloorSub({ ...plan, stays: plan.stays.slice(0, 1), lapses: plan.lapses.slice(0, 1) })).toBe('Druk of moe? 1 blijft, 1 vervalt.');
  expect(weekFloorSub({ ...plan, stays: [] })).toBe('Druk of moe? 4 trainingen vervallen.');
  const a = weekFloorAdvice(plan, templates);
  expect(a.effect).toMatch(/^Dit blijft staan: bovenlichaam A van di 3 november en lange .* van zo 8 november\. De rest vervalt en telt niet als gemist\.$/);
  expect(`${a.effect}${a.why}`).not.toMatch(/[\u2013\u2014]/);
});
