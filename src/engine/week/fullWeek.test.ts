import { describe, it, expect } from 'vitest';
import { fullWeek, fullWeekAdvice, shapeText, fullWeekConcern, fullWeekFollowed, fullWeekId, fullWeekOpen, fullWithExtra, weekLoss, weekShape, FULL_WEEK_RULE, type FullWeekAdviceInput } from './fullWeek';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { proposeExtraSession } from '../history/extraRun';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { validateWeeks } from './weekValidator';
import { noticeCard, noticeHeadline, rowNotes, withPlainConcern, type WeekConcern } from './weekConcerns';
import { weekFixId } from './weekFixProposal';
import type { PlanChangeProposal } from '../../models/planChange';
import { layoutPhasesForGoal, PHASE_BASE } from '../planning/programLayout';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays } from '../../utils/dates';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { Program } from '../../models/program';

// Monday the 2nd is in the second phase of the program.
const { templates } = buildDefaultProgramData();
const START = '2026-09-28';
const program: Program = { id: 'p', name: 'P', startDate: START, phases: layoutPhasesForGoal(START, '2027-08-01', { [PHASE_BASE]: 4 })! };
const MON = '2026-11-02';
const day = (n: number) => addDays(MON, n);

const row = (templateId: string, d: number, over: Partial<PlannedSession> = {}): PlannedSession =>
  ({ id: `${templateId}@${d}`, templateId, scheduledDate: day(d), weekStartDate: MON, status: 'planned', order: d, ...over });
const logOf = (s: PlannedSession): SessionLog =>
  ({ id: `l-${s.id}`, plannedSessionId: s.id, templateId: s.templateId, type: templates.find((t) => t.id === s.templateId)!.type, completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T10:00:00Z`, variant: 'full', durationMinutes: 40, source: 'manual' });
const byProposal = { lock: { by: 'proposal' as const, at: `${day(2)}T06:17:00Z` } };
const byUser = { lock: { by: 'user' as const, at: `${day(1)}T08:00:00Z` } };

// The standard week: recovery, upper body A, legs A, easy run, upper body B, hills, long run.
const standard = (): PlannedSession[] => [
  row('tpl_herstel', 0), row('tpl_upper_a', 1), row('tpl_lower_a', 2), row('tpl_easy_run', 3), row('tpl_upper_b', 4), row('tpl_hill_intervals', 5), row('tpl_long_run', 6),
];

// A made-up crammed week: the recovery walk of Monday was not done, you moved Bovenlichaam A to the next week, and
// Benen A was done on Wednesday. Then an accepted extra run came on Friday, and the period without a gym put bodyweight
// strength on Sunday.
const noGym: LeavePeriod[] = [{ id: 'lv', kind: 'no_gym', startDate: day(5), endDate: day(9) } as LeavePeriod];
function crammed(): { sessions: PlannedSession[]; logs: SessionLog[] } {
  const legs = row('tpl_lower_a', 2);
  const sessions = [
    row('tpl_herstel', 0),
    { ...row('tpl_upper_a', 1), scheduledDate: day(9), weekStartDate: day(7), status: 'moved' as const, movedFromDate: day(1), ...byUser },
    legs, row('tpl_easy_run', 3), row('tpl_upper_b', 4), row('tpl_strides_run', 4, byProposal), row('tpl_hill_intervals', 5),
    row('tpl_long_run', 6), row('tpl_bodyweight', 6, byProposal),
  ];
  return { sessions, logs: [logOf(legs)] };
}

const THU = day(3);
function input(today: string, sessions: PlannedSession[], logs: SessionLog[] = [], over: Partial<FullWeekAdviceInput> = {}): FullWeekAdviceInput {
  return { today, sessions, logs, templates, respondedIds: new Set(), ask: true, check: { restDay: 1, program }, ...over };
}

describe('WEEK-FULL: when', () => {
  it('one missed day without a full week: no proposal', () => {
    // Bovenlichaam A of Tuesday was missed and the rest stands as usual.
    const inp = input(day(2), standard());
    expect(weekLoss(inp).map((l) => l.name)).toEqual(['Bovenlichaam A']);
    expect(weekShape(inp).full).toBe(false);
    expect(fullWeekAdvice(inp)).toEqual([]);
  });

  it('a full rest without loss: no proposal (the rule only looks after a day that dropped)', () => {
    const { sessions, logs } = crammed();
    const kept = sessions.filter((s) => s.templateId !== 'tpl_upper_a').concat(row('tpl_upper_a', 1));
    const all = [...logs, logOf(row('tpl_upper_a', 1))];
    expect(weekShape(input(THU, kept, all)).full).toBe(true);
    expect(fullWeekAdvice(input(THU, kept, all))).toEqual([]);
  });

  it('a missed recovery walk is no loss', () => {
    const sessions = standard();
    expect(weekLoss(input(day(1), sessions))).toEqual([]);
  });

  it('a missed ordinary walk is no loss either', () => {
    const sessions = [...standard().filter((s) => s.templateId !== 'tpl_herstel'), row('tpl_walk', 0)];
    expect(weekLoss(input(day(1), sessions))).toEqual([]);
  });
});

describe('WEEK-FULL: the made-up week', () => {
  const { sessions, logs } = crammed();
  const inp = input(THU, sessions, logs, { leave: noGym });

  it('sees six trainings in four days, two double days and four running days in a row', () => {
    const state = fullWeek(inp)!;
    expect(state.lost).toEqual([{ date: day(1), name: 'Bovenlichaam A', how: 'moved' }]);
    expect(state.shape).toMatchObject({ trainings: 6, days: 4, doubles: [day(4), day(6)], runStreak: 4, full: true });
  });

  it('gives one proposal: the advice falls first on the extra run, with the reason and an alternative', () => {
    const [advice, ...more] = fullWeekAdvice(inp);
    expect(more).toEqual([]);
    expect(advice.id).toBe(fullWeekId(THU));
    expect(advice.ruleId).toBe(FULL_WEEK_RULE);
    expect(advice.proposal!.changes).toEqual([expect.objectContaining({ plannedSessionId: 'tpl_strides_run@4', action: 'remove' })]);
    // The sheet shows the line with the facts, the change and the tip: one sentence of facts and at most two of advice.
    expect(advice.lead).toBe('Je verloor deze week een dag. Tot en met zondag staan er nog 6 trainingen in 4 dagen, 2 dagen met twee trainingen en 4 loopdagen op rij.');
    expect(advice.tip).toBe('Duurloop met versnellingen van vr 6 november vervalt: die kwam er als extra bij. Dan staan er nog 5 trainingen in 4 dagen en 1 dag met twee trainingen.');
    expect(advice.effect).toBe('Je verloor deze week een dag. Tot en met zondag staan er nog 6 trainingen in 4 dagen, 2 dagen met twee trainingen en 4 loopdagen op rij. Duurloop met versnellingen van vr 6 november vervalt: die kwam er als extra bij. Dan staan er nog 5 trainingen in 4 dagen en 1 dag met twee trainingen.');
    expect(advice.options![1].effect).toBe('Je verloor deze week een dag. Tot en met zondag staan er nog 6 trainingen in 4 dagen, 2 dagen met twee trainingen en 4 loopdagen op rij. Rustige duurloop van do 5 november vervalt: een rustige loop kost je het minst. Ook dan is je week nog vol: 5 trainingen in 4 dagen en 2 dagen met twee trainingen.');
    // The alternative is the easy run, the least important after the extra one.
    expect(advice.options!.map((o) => o.proposal.changes[0].plannedSessionId)).toEqual(['tpl_strides_run@4', 'tpl_easy_run@3']);
    expect(advice.effect).not.toMatch(/[\u2013\u2014]/);
  });

  it('Akkoord leaves the row as skipped; nothing disappears and the logs stay', () => {
    const [advice] = fullWeekAdvice(inp);
    const before = JSON.stringify(logs);
    const after = applyPlanChangeItems(advice.proposal!.changes, sessions, undefined, { by: 'proposal', at: `${THU}T07:00:00Z` }).sessions;
    expect(after).toHaveLength(sessions.length);
    expect(after.find((s) => s.id === 'tpl_strides_run@4')!.status).toBe('skipped');
    expect(after.filter((s) => s.status === 'skipped')).toHaveLength(1);
    expect(JSON.stringify(logs)).toBe(before);
    // After that the week is no longer full, and after Akkoord Week says nothing in any case.
    expect(fullWeek({ ...inp, sessions: after })).toBeUndefined();
    expect(fullWeekConcern(inp, MON, 'accepted')).toBeUndefined();
  });

  it('Liever niet: opening again gives no new proposal, Let op says it in the fact', () => {
    const answered = { ...inp, respondedIds: new Set([fullWeekId(THU)]) };
    expect(fullWeekAdvice(answered)).toEqual([]);
    expect(fullWeekAdvice({ ...answered, today: day(4) })).toEqual([]);
    expect(fullWeekConcern(inp, MON, 'declined')?.fact).toBe('6 trainingen in 4 dagen, 2 dagen met twee trainingen en 4 loopdagen op rij. Je liet alles staan.');
    expect(fullWeekConcern(inp, MON, 'open')?.fact).toBe('6 trainingen in 4 dagen, 2 dagen met twee trainingen en 4 loopdagen op rij. Op Vandaag staat een voorstel.');
    // Another week than the present one says nothing.
    expect(fullWeekConcern(inp, day(7), 'declined')).toBeUndefined();
  });

  it('the setting off: no proposal, the point in Let op stays', () => {
    expect(fullWeekAdvice({ ...inp, ask: false })).toEqual([]);
    expect(fullWeekConcern(inp, MON)?.fact).toBe('6 trainingen in 4 dagen, 2 dagen met twee trainingen en 4 loopdagen op rij.');
  });

  it('via computeAdvice: the proposal is in it, and not with the setting off', () => {
    const inputs: AdviceInputs = {
      logs, plannedSessions: sessions, templates, injuries: [], program, dailyTimeBudget: undefined, sameDayPairingPreference: 'automatic',
      respondedIds: new Set(), asOf: THU, leave: noGym, restDay: 1, missedLink: { on: false, declined: [] },
    } as AdviceInputs;
    const ids = (list: { id: string }[]) => list.map((a) => a.id).filter((id) => id.startsWith('week-full:'));
    const first = computeAdvice(inputs);
    expect(ids(first)).toEqual([fullWeekId(THU)]);
    // Working it out twice gives the same advice.
    expect(ids(computeAdvice(inputs))).toEqual(ids(first));
    expect(ids(computeAdvice({ ...inputs, fullWeekAsk: false }))).toEqual([]);
    expect(ids(computeAdvice({ ...inputs, respondedIds: new Set([fullWeekId(THU)]) }))).toEqual([]);
  });
});

describe('WEEK-FULL: what is never in the advice', () => {
  it('only own sessions left: no card on Vandaag, Week names the lightest of your own and nothing extra comes in', () => {
    const { sessions, logs } = crammed();
    const mine = sessions.map((s) => (s.scheduledDate >= THU && s.scheduledDate <= day(6) ? { ...s, ...byUser } : s));
    const inp = input(THU, mine, logs);
    expect(fullWeekAdvice(inp)).toEqual([]);
    expect(fullWeekOpen(inp)).toBe(true);
    const fact = fullWeekConcern(inp, MON)!.fact;
    // Never the key training.
    expect(fact).toContain('Wil je lucht, sla dan duurloop met versnellingen op vr 6 november over.');
    expect(fact).not.toContain('lange duurloop op');
  });

  it('with a training that ASCEND may suggest, Week points to Vandaag and names no training itself', () => {
    const { sessions, logs } = crammed();
    expect(fullWeekConcern(input(THU, sessions, logs), MON)!.fact).not.toContain('Wil je lucht');
  });

  it('a test in the week: never in the advice or the alternative', () => {
    const { sessions, logs } = crammed();
    // Here the extra run is a test run of ASCEND itself, and you placed the hills yourself.
    const withTest = sessions.map((s) => (s.id === 'tpl_strides_run@4' ? row('tpl_test_run', 4) : s.id === 'tpl_hill_intervals@5' ? { ...s, ...byUser } : s));
    const [advice] = fullWeekAdvice(input(THU, withTest, logs));
    const touched = [advice.proposal, ...(advice.options ?? []).map((o) => o.proposal)].flatMap((p) => p?.changes.map((c) => c.plannedSessionId) ?? []);
    expect(touched.length).toBeGreaterThan(0);
    expect(touched).not.toContain('tpl_test_run@4');
    expect(touched).not.toContain('tpl_hill_intervals@5');
    expect(touched).not.toContain('tpl_long_run@6');
  });

  it('a fixed appointment and a caught up training are yours', () => {
    const { sessions, logs } = crammed();
    const caught = sessions.map((s) => (s.id === 'tpl_strides_run@4' ? { ...s, lock: undefined, catchUp: { fromId: 'x', fromDate: day(1) } } : s));
    const [advice] = fullWeekAdvice(input(THU, caught, logs));
    expect(advice.proposal!.changes[0].plannedSessionId).not.toBe('tpl_strides_run@4');
  });
});

describe('WEEK-FULL: what is loss and what was added', () => {
  it('the role extra alone is not enough: the Saturday run of the race block is no extra', () => {
    const { sessions, logs } = crammed();
    // The same strides run, but placed by the race block instead of a proposal.
    const block = sessions.map((s) => (s.id === 'tpl_strides_run@4' ? { ...s, lock: undefined, blockQuiet: true as const } : s));
    const [advice] = fullWeekAdvice(input(THU, block, logs));
    expect(advice.tip).not.toContain('kwam er als extra bij');
    expect(advice.tip).toBe('Rustige duurloop van do 5 november vervalt: een rustige loop kost je het minst. Ook dan is je week nog vol: 5 trainingen in 4 dagen en 2 dagen met twee trainingen.');
    expect(advice.why).toContain('Na Liever niet komt de vraag deze week niet terug.');
    expect(advice.proposal!.changes[0].plannedSessionId).toBe('tpl_easy_run@3');
  });

  it('a loose log within two days counts as done: no loss, and the run you did is not in the advice', () => {
    const upper = row('tpl_upper_a', 1);
    const loose: SessionLog = { ...logOf(upper), plannedSessionId: undefined, completedDate: day(2) };
    expect(weekLoss(input(THU, standard(), [loose, logOf(row('tpl_lower_a', 2))]))).toEqual([]);
    // Logged loose today: the row of today is done and does not count twice.
    const { sessions, logs } = crammed();
    const ran: SessionLog = { ...logOf(row('tpl_easy_run', 3)), plannedSessionId: undefined };
    const inp = input(THU, sessions, [...logs, ran]);
    expect(weekShape(inp).doubles).toEqual([day(4), day(6)]);
    const touched = fullWeekAdvice(inp).flatMap((a) => [a.proposal, ...(a.options ?? []).map((o) => o.proposal)]).flatMap((p) => p?.changes.map((c) => c.plannedSessionId) ?? []);
    expect(touched).not.toContain('tpl_easy_run@3');
  });

  it('a swap within the week is no loss: the day of origin is taken again', () => {
    const base = standard().map((s) => (s.scheduledDate < day(4) && s.templateId !== 'tpl_herstel' ? s : s));
    const swapped = base.map((s) => (s.id === 'tpl_upper_a@1' ? { ...s, scheduledDate: day(4), status: 'moved' as const, movedFromDate: day(1), ...byProposal }
      : s.id === 'tpl_upper_b@4' ? { ...s, scheduledDate: day(1), status: 'moved' as const, movedFromDate: day(4), ...byProposal } : s));
    const logs = swapped.filter((s) => s.scheduledDate < THU && s.templateId !== 'tpl_herstel').map(logOf);
    expect(weekLoss(input(THU, swapped, logs))).toEqual([]);
  });

  it('what ASCEND itself left out or replaced, and a vacation or sick day, is no loss', () => {
    const logs = [logOf(row('tpl_lower_a', 2))];
    const dropped = standard().map((s) => (s.id === 'tpl_upper_a@1' ? { ...s, status: 'skipped' as const, leave: { periodId: 'lv', role: 'dropped' } as PlannedSession['leave'] } : s));
    expect(weekLoss(input(THU, dropped, logs))).toEqual([]);
    expect(weekLoss(input(THU, standard(), logs, { removedByPlanIds: new Set(['tpl_upper_a@1']) }))).toEqual([]);
    const off: LeavePeriod[] = [{ id: 'off', kind: 'no_training', startDate: day(1), endDate: day(1) } as LeavePeriod];
    expect(weekLoss(input(THU, standard(), logs, { leave: off }))).toEqual([]);
    expect(weekLoss(input(THU, standard(), logs, { illnessEpisodes: [{ id: 'i', startDate: day(0), endDate: day(1) }] as FullWeekAdviceInput['illnessEpisodes'] }))).toEqual([]);
    // Without those reasons the same Tuesday is a loss.
    expect(weekLoss(input(THU, standard(), logs)).map((l) => l.how)).toEqual(['missed']);
  });

  it('reported sick: the rule is silent', () => {
    const { sessions, logs } = crammed();
    const ill = [{ id: 'i', startDate: day(3) }] as FullWeekAdviceInput['illnessEpisodes'];
    expect(fullWeekAdvice(input(THU, sessions, logs, { illnessEpisodes: ill }))).toEqual([]);
  });
});

describe('WEEK-FULL: after your answer and the week check', () => {
  it('Begrepen is no Akkoord: you derive followed from the stored proposal, not from the answer', () => {
    const { sessions, logs } = crammed();
    const inp = input(THU, sessions, logs, { leave: noGym });
    const [advice] = fullWeekAdvice(inp);
    // Nothing was accepted, so Week keeps the line.
    expect(fullWeekFollowed([], sessions, THU)).toBe(false);
    expect(fullWeekConcern(inp, MON)?.headline).toBe('Je week is vol.');
    const accepted: PlanChangeProposal = { ...advice.proposal!, resolution: 'accepted' };
    expect(fullWeekFollowed([accepted], sessions, THU)).toBe(true);
    // Undone, so no longer followed. Another proposal that let something go does not count either.
    const undo = { ...advice.proposal!, id: 'undo', revertsProposalId: accepted.id, resolution: 'accepted' } as PlanChangeProposal;
    expect(fullWeekFollowed([accepted, undo], sessions, THU)).toBe(false);
    expect(fullWeekFollowed([{ ...accepted, resolution: 'rejected' }], sessions, THU)).toBe(false);
    const other = { ...accepted, changes: accepted.changes.map((c) => ({ ...c, generatedBy: ['engine/adviceEngine.ts', 'TEST-RETRY'] })) };
    expect(fullWeekFollowed([other], sessions, THU)).toBe(false);
    // The next week is another week.
    expect(fullWeekFollowed([accepted], sessions, day(7))).toBe(false);
  });

  it('what the week check finds does not make the week full: one double day with two hard runs', () => {
    const sessions = [row('tpl_herstel', 0), row('tpl_upper_a', 1), row('tpl_lower_a', 2), row('tpl_upper_b', 3), row('tpl_tempo_run', 4), row('tpl_intervals', 4), row('tpl_easy_run', 5), row('tpl_long_run', 6)];
    const logs = [logOf(row('tpl_lower_a', 2))];
    const inp = input(THU, sessions, logs);
    expect(validateWeeks({ sessions, logs, templates, today: THU, restDay: 1, program, reportYours: true }, new Set([MON])).map((f) => f.rule)).toContain('TWO-HARD-RUNS');
    expect(weekLoss(inp)).toHaveLength(1);
    expect(weekShape(inp)).toMatchObject({ trainings: 5, days: 4, doubles: [day(4)], full: false });
    expect(fullWeekAdvice(inp)).toEqual([]);
  });

  it('names how many trainings are left', () => {
    const { sessions, logs } = crammed();
    const [advice] = fullWeekAdvice(input(THU, sessions, logs));
    expect(advice.lead).toContain('staan er nog 6 trainingen');
  });
});

describe('WEEK-FULL: edges of the week', () => {
  it('an overlapping free period: a vacation day does not count as a day that is left', () => {
    const { sessions, logs } = crammed();
    const off: LeavePeriod[] = [{ id: 'off', kind: 'no_training', startDate: day(5), endDate: day(5) } as LeavePeriod];
    // The holiday already took the hills of Saturday away. Friday and Sunday stay double.
    const left = sessions.filter((s) => s.id !== 'tpl_hill_intervals@5');
    const shape = weekShape(input(THU, left, logs, { leave: off }));
    expect(shape).toMatchObject({ trainings: 5, days: 3, runStreak: 2, full: true });
  });

  it('a walking day of a trek is no training of the week and is never in the advice', () => {
    const { sessions, logs } = crammed();
    const trek: LeavePeriod[] = [{ id: 'trek', kind: 'trek', startDate: day(6), endDate: day(6) } as LeavePeriod];
    const withWalk = sessions.filter((s) => s.scheduledDate !== day(6)).concat(row('tpl_mountain_hike', 6));
    const shape = weekShape(input(THU, withWalk, logs, { leave: trek }));
    expect(shape).toMatchObject({ trainings: 4, days: 3 });
  });

  it('the last day of the week: two trainings on Sunday is no full week', () => {
    const { sessions, logs } = crammed();
    const done = [...logs, ...sessions.filter((s) => s.scheduledDate >= THU && s.scheduledDate < day(6)).map(logOf)];
    const inp = input(day(6), sessions, done);
    expect(weekShape(inp)).toMatchObject({ trainings: 2, days: 1, doubles: [day(6)], full: false });
    expect(fullWeekAdvice(inp)).toEqual([]);
  });

  it('Sunday to Monday: a training that moved across the week boundary is no loss of the new week', () => {
    const nextMon = day(7);
    const next = standard().map((s) => ({ ...s, id: `n-${s.id}`, scheduledDate: addDays(s.scheduledDate, 7), weekStartDate: nextMon }));
    // You moved the long run of Sunday to Monday, and last week lost all sorts of trainings.
    const moved: PlannedSession = { ...row('tpl_long_run', 6), scheduledDate: nextMon, weekStartDate: nextMon, status: 'moved', movedFromDate: day(6), ...byUser };
    const all = [...standard().filter((s) => s.id !== 'tpl_long_run@6'), moved, ...next, { ...row('tpl_strides_run', 8), weekStartDate: nextMon }, { ...row('tpl_bodyweight', 8), weekStartDate: nextMon }];
    const inp = input(nextMon, all);
    expect(weekLoss(inp)).toEqual([]);
    expect(fullWeekAdvice(inp)).toEqual([]);
    // On the Sunday itself that day is not past yet, and the move is no loss then either.
    expect(weekLoss(input(day(6), all)).some((l) => l.how === 'moved')).toBe(false);
  });
});

describe('the extra training looks along', () => {
  // Wednesday morning in the crammed week, before the extra run was there.
  const { sessions } = crammed();
  const before = sessions.filter((s) => s.id !== 'tpl_strides_run@4' && s.id !== 'tpl_bodyweight@6');
  const WED = day(2);
  // The weeks before went well.
  const history: PlannedSession[] = [];
  for (let w = 1; w <= 4; w++) for (const s of standard()) history.push({ ...s, id: `h${w}-${s.id}`, scheduledDate: addDays(s.scheduledDate, -7 * w), weekStartDate: addDays(MON, -7 * w) });
  const logs = history.filter((s) => s.templateId !== 'tpl_herstel').map(logOf);
  const extra = (planned: PlannedSession[], done: SessionLog[] = []) => proposeExtraSession({ today: WED, program, plannedSessions: [...history, ...planned], logs: [...logs, ...done], templates, planChangeLog: [], restDay: 1, gaps: [], respondedIds: new Set() });

  it('without loss the extra run just comes', () => {
    const whole = standard();
    const p = extra(whole, [logOf(whole[1])]);
    expect(p?.weekStart).toBe(MON);
    expect(p?.date).toBe(day(4));
  });

  it('the week already lost a day and gets full from the extra run: no proposal for this week', () => {
    expect(fullWithExtra({ today: WED, sessions: before, logs: [], templates, check: { restDay: 1, program } }, { templateId: 'tpl_strides_run', date: day(4) })).toBe(true);
    const p = extra(before);
    expect(p?.weekStart).not.toBe(MON);
  });
});

// The full week is a concern in Let op, with an amber dot on the days with two trainings.
describe('WEEK-FULL: a point in Let op', () => {
  const { sessions, logs } = crammed();
  const inp = input(THU, sessions, logs, { leave: noGym });

  it('alone: the sentence, the fact after it and "volle dag" on the rows of the double days; no proposal in Week', () => {
    const c = fullWeekConcern(inp, MON)!;
    expect(c).toMatchObject({ rule: 'WEEK-FULL', plain: true, headline: 'Je week is vol.', fact: '6 trainingen in 4 dagen, 2 dagen met twee trainingen en 4 loopdagen op rij.' });
    expect(Object.keys(c.notes).sort()).toEqual(['tpl_bodyweight@6', 'tpl_long_run@6', 'tpl_strides_run@4', 'tpl_upper_b@4']);
    expect(Object.values(c.notes).every((n) => n === 'volle dag')).toBe(true);
    expect(noticeHeadline([c])).toBe('Je week is vol.');
    expect(weekFixId(c, sessions)).toBe(`weekfix:${c.key}`);
  });

  it('together with another point it counts in the heading; on the row the point of the week check goes first', () => {
    const c = fullWeekConcern(inp, MON)!;
    const other: WeekConcern = { ...c, key: 'LEG-SPACING:x', rule: 'LEG-SPACING', plain: undefined, title: 't', why: 'w', finding: {} as never, headline: 'Twee zware beendagen.', fact: 'f', notes: { 'tpl_long_run@6': '1 dag na Benen A' } } as WeekConcern;
    expect(noticeHeadline([c, other])).toBe('Deze week heeft 2 punten die niet kloppen.');
    expect(rowNotes([c, other]).get('tpl_long_run@6')).toBe('1 dag na Benen A');
    expect(rowNotes([c, other]).get('tpl_bodyweight@6')).toBe('volle dag');
  });

  it('the fact after your answer; after Akkoord or in another week nothing', () => {
    expect(fullWeekConcern(inp, MON, 'declined')!.fact).toMatch(/Je liet alles staan\.$/);
    expect(fullWeekConcern(inp, MON, 'open')!.fact).toMatch(/Op Vandaag staat een voorstel\.$/);
    expect(fullWeekConcern(inp, MON, 'accepted')).toBeUndefined();
    expect(fullWeekConcern(inp, day(7))).toBeUndefined();
  });
});

// A heading Let op without a button promises no more than it is. The card is an outcome of the engine (`noticeCard`).
describe('WEEK-FULL: what the card Let op promises', () => {
  const { sessions, logs } = crammed();
  const inp = input(THU, sessions, logs, { leave: noGym });
  const full = fullWeekConcern(inp, MON, 'open')!;
  const legs = (key: string, kept?: boolean): WeekConcern => ({ key, rule: 'LEG-SPACING', title: 't', why: 'w', finding: {} as never, headline: 'Twee zware beendagen.', fact: 'f', notes: {}, kept });
  const card = (concerns: WeekConcern[], answered: string[] = [], over: Partial<Parameters<typeof noticeCard>[0]> = {}) =>
    noticeCard({ concerns, covered: [], proposalsOn: true, answered: (c) => answered.includes(c.key), ...over });

  it('only the full week: no button, no count, no sentence that there is no proposal', () => {
    expect(card([full])).toEqual({ noFix: false });
    // Not after working it out either, because there is nothing to work out.
    expect(card([full], [], { hasFix: () => false })).toEqual({ noFix: false });
  });

  it('together with an open point: the button belongs to that point, and the count does not include the full week', () => {
    expect(card([full, legs('a')])).toEqual({ button: 'primary', openLine: undefined, noFix: false });
    expect(card([full, legs('a'), legs('b')], ['a'])).toEqual({ button: 'primary', openLine: 'Nog 1 voorstel open.', noFix: false });
  });

  it('the other point answered: "Toch een voorstel", no count; you chose on Vandaag: a text button', () => {
    expect(card([full, legs('a')], ['a'])).toEqual({ button: 'again', openLine: undefined, noFix: false });
    expect(card([full, legs('a', true)])).toEqual({ button: 'kept', openLine: undefined, noFix: false });
  });

  it('after calculating without a proposal for the open point: the sentence, no button', () => {
    expect(card([full, legs('a')], [], { hasFix: () => false })).toEqual({ noFix: true });
  });

  it('proposals off or the point already on Vandaag: no button', () => {
    expect(card([full, legs('a')], [], { proposalsOn: false })).toEqual({ noFix: false });
    expect(card([full, legs('a')], [], { covered: ['a'] })).toEqual({ noFix: false });
  });

  it('in the list in front, once; without a point the list does not change', () => {
    const notice = { concerns: [legs('a')], fixes: {}, covered: [] };
    expect(withPlainConcern(notice, full).concerns.map((c) => c.key)).toEqual([full.key, 'a']);
    expect(withPlainConcern(withPlainConcern(notice, full), full).concerns).toHaveLength(2);
    expect(withPlainConcern(notice, undefined)).toBe(notice);
  });
});

describe('WEEK-FULL: edge cases of the point', () => {
  it('a rest week with fewer trainings and one missed day: not full, no point', () => {
    // A rest week with recovery, upper body A, an easy run and the long run. Tuesday was missed.
    const rest = [row('tpl_herstel', 0), row('tpl_upper_a', 1), row('tpl_easy_run', 3), row('tpl_long_run', 6)];
    const inp = input(THU, rest, [logOf(rest[0])]);
    expect(fullWeekConcern(inp, MON)).toBeUndefined();
  });

  it('a vacation in the week: only the days with two trainings outside the vacation get "volle dag"', () => {
    const { sessions, logs } = crammed();
    const off: LeavePeriod[] = [{ id: 'off', kind: 'no_training', startDate: day(5), endDate: day(5) } as LeavePeriod];
    const left = sessions.filter((s) => s.id !== 'tpl_hill_intervals@5');
    const c = fullWeekConcern(input(THU, left, logs, { leave: off }), MON);
    expect(c).toBeDefined();
    expect(Object.keys(c!.notes).every((id) => !id.endsWith('@5'))).toBe(true);
    expect(new Set(Object.keys(c!.notes).map((id) => id.split('@')[1]))).toEqual(new Set(['4', '6']));
  });

  it('the week of today against another week: only this week, also when you page ahead or back', () => {
    const { sessions, logs } = crammed();
    const inp = input(THU, sessions, logs, { leave: noGym });
    expect(fullWeekConcern(inp, MON)).toBeDefined();
    // A day in the middle of the week counts as the same week.
    expect(fullWeekConcern(inp, day(3))).toBeDefined();
    expect(fullWeekConcern(inp, day(7))).toBeUndefined();
    expect(fullWeekConcern(inp, day(-7))).toBeUndefined();
  });

  it('a day with two trainings: both rows "volle dag"; full for another reason: no dot', () => {
    const { sessions, logs } = crammed();
    const skipped = sessions.map((s) => s.id === 'tpl_bodyweight@6' ? { ...s, status: 'skipped' as const } : s);
    const doneFriday = [...logs, logOf(sessions.find((s) => s.id === 'tpl_upper_b@4')!)];
    const base = fullWeekConcern(input(THU, sessions, logs, { leave: noGym }), MON)!;
    expect(base.notes['tpl_upper_b@4']).toBe('volle dag');
    expect(base.notes['tpl_strides_run@4']).toBe('volle dag');
    const c = fullWeekConcern(input(THU, skipped, doneFriday, { leave: noGym }), MON);
    // Still full because of the running days in a row, but no day has two trainings any more, so no row gets a dot.
    expect(c).toMatchObject({ headline: 'Je week is vol.', fact: '4 trainingen in 4 dagen en 4 loopdagen op rij.', notes: {} });
  });
  it('a done training on a full day gets no dot; the open training next to it does', () => {
    // You did an extra Bovenlichaam B today and the easy run is still open. That makes today a double day, but "volle
    // dag" belongs only to what still has to be done.
    const { sessions, logs } = crammed();
    const doneToday = row('tpl_upper_b', 3);
    const c = fullWeekConcern(input(THU, [...sessions, doneToday], [...logs, logOf(doneToday)], { leave: noGym }), MON)!;
    expect(c).toBeDefined();
    expect(c.notes['tpl_easy_run@3']).toBe('volle dag');
    expect(c.notes['tpl_upper_b@3']).toBeUndefined();
  });

  it('every day double: one dry sentence, not the count twice', () => {
    const shape = { trainings: 4, days: 2, doubles: [day(5), day(6)], runStreak: 0, heavyStreak: 0, full: true };
    expect(shapeText(shape)).toBe('2 dagen met elk twee trainingen');
    expect(shapeText({ ...shape, runStreak: 4 })).toBe('2 dagen met elk twee trainingen en 4 loopdagen op rij');
    // A day with three: the count stays and the double days add nothing.
    expect(shapeText({ ...shape, trainings: 5 })).toBe('5 trainingen in 2 dagen');
    // Not every day is double.
    expect(shapeText({ ...shape, trainings: 6, days: 4 })).toBe('6 trainingen in 4 dagen en 2 dagen met twee trainingen');
  });
});
