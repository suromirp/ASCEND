import { describe, expect, it } from 'vitest';
import { planPass, type PlanPassContext } from '../planning/planPass';
import { ALL_MOVE_DAYS, lighterWeekDays, lighterWeekLead, lighterWeekLeave, planLighterWeek, sameLighterWeek, type LighterWeekInput, type LighterWeekPlan } from './lighterWeek';
import { isFloorWeek } from './floorWeeks';
import { weekKeySession } from '../planning/keySession';
import { suggestMoveDates, type MoveSuggestion } from './moveSuggestions';
import { withOpenDays } from './openDays';
import type { Weekday } from '../../models/goalEngineConfig';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { leftOutOfCount } from './weekLogs';
import { replacedByPlanRows } from '../forge/program/replacedRows';
import { skipReason } from '../history/skipReason';
import { extraRunEarned } from '../history/extraRun';
import { layoutPhasesForGoal, PHASE_BASE } from '../planning/programLayout';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { addDays, weekdayLongNL } from '../../utils/dates';
import { coachText } from '../../text/coach';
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
/** A day "Verplaatsen" would offer: the training goes there and nothing else moves. */
const to = (sessionId: string, d: number, over: Partial<MoveSuggestion> = {}): MoveSuggestion => ({
  date: day(d), free: true, note: 'Vrije dag',
  proposal: { changes: [{ sessionId, templateName: 'x', fromDate: day(0), toDate: day(d) }], reason: 'x', resolved: true } as unknown as MoveSuggestion['proposal'],
  ...over,
});
const input = (today: string, sessions: PlannedSession[], days: number[] = [], over: Partial<LighterWeekInput> = {}): LighterWeekInput =>
  ({ today, sessions, logs: [], templates, suggest: (id) => days.map((d) => to(id, d)), ...over });
const plan = (...args: Parameters<typeof input>) => planLighterWeek(input(...args));

/** The proposal to leave a training after Akkoord: the rows with its lock, and the change log. */
function accept(p: LighterWeekPlan, sessions: PlannedSession[], today: string): { sessions: PlannedSession[]; log: PlanChangeProposal[] } {
  const proposal = lighterWeekLeave(p, templates)!.proposal!;
  const after = applyPlanChangeItems(proposal.changes, [...sessions], undefined, { by: 'proposal', at: 'x', proposalId: proposal.id });
  return { sessions: after.sessions, log: [{ ...proposal, resolution: 'accepted', resolvedAt: `${today}T10:00:00Z` }] };
}

describe('LIGHTER-WEEK: later in the week comes first', () => {
  it('is about the first open training from today and takes the nearest later day of this week', () => {
    const p = plan(day(1), week(), [0, 1, 3, 5, 9])!;
    expect(p.session.id).toBe('tpl_upper_a@1');
    expect(p.today).toBe(true);
    expect(p.move?.date).toBe(day(3));
    expect(p.leave).toBeUndefined();
    // Not today again, not a day that is past, not next week.
    expect(plan(day(1), week(), [0, 1, 9])!.move).toBeUndefined();
  });

  it('a day that asks a question first stays with Verplaatsen', () => {
    const asks = (id: string) => [to(id, 2, { twice: 'Nog een keer?' }), to(id, 3, { proposal: { changes: [{ sessionId: id, fromDate: day(1), toDate: day(3) }], reason: 'x', resolved: true, confirm: { yes: 'Ja', no: 'Nee' } } as unknown as MoveSuggestion['proposal'] }), to(id, 4)];
    expect(plan(day(1), week(), [], { suggest: asks })!.move?.date).toBe(day(4));
  });

  it('prefers a day that keeps two empty days and at most five in a row, and never refuses on them', () => {
    // Six trainings on five days, the one of Tuesday is the subject. Sunday would be the sixth training day and leave
    // one empty day; Thursday beside the easy run keeps two.
    const full = [row('tpl_easy_run', 0), row('tpl_upper_a', 1), row('tpl_lower_a', 2), row('tpl_easy_run', 3), row('tpl_upper_b', 4), row('tpl_hill_intervals', 5)];
    const done = { logs: [logOf(full[0])] };
    expect(plan(day(1), full, [6, 3], done)!.move?.date).toBe(day(3));
    expect(plan(day(1), full, [6], done)!.move?.date).toBe(day(6));
    // A stored rest row is an empty day and does not count, and neither does a training you missed.
    expect(plan(day(1), [row('tpl_herstel', 0), ...full.slice(1)], [6, 3])!.move?.date).toBe(day(6));
    expect(plan(day(1), full, [6, 3])!.move?.date).toBe(day(6));
  });

  // The list of Verplaatsen puts a day you do not train behind the days of next week. Asked for all of them, the
  // Saturday of this week is still found.
  it('finds a later day of this week through the real suggestions, also one you do not usually train on', () => {
    const open = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri'] as Weekday[], temporaryExceptions: [] };
    const next = week().map((s) => ({ ...s, id: `${s.id}/7`, scheduledDate: addDays(s.scheduledDate, 7), weekStartDate: day(7) }));
    const sessions = [row('tpl_upper_b', 4), ...next];
    const real = (max: number) => withOpenDays(open, () => planLighterWeek(input(day(0), sessions, [], { suggest: (id) => suggestMoveDates(sessions, templates, id, [], program, undefined, 'automatic', day(0), max) })));
    const found = real(ALL_MOVE_DAYS)!;
    expect(found.session.id).toBe('tpl_upper_b@4');
    expect(found.move && found.move.date > day(4) && found.move.date <= day(6)).toBe(true);
    expect(found.leave).toBeUndefined();
    // A short list hides that day behind next week.
    expect(real(3)!.move).toBeUndefined();
  });
});

describe('LIGHTER-WEEK: only without a later day the training is left', () => {
  it('says what the week loses', () => {
    expect(plan(day(1), week())!.leave).toEqual({ why: 'again', kind: 'upper' });
    expect(plan(day(2), week())!.leave).toEqual({ why: 'only', kind: 'legs' });
    const doneUpper = week()[1];
    expect(plan(day(4), week(), [], { logs: [logOf(doneUpper)] })!.leave).toEqual({ why: 'covered', kind: 'upper' });
    // The same training missed earlier this week is gone, not "once more"; done earlier it reads as covered.
    const again = [row('tpl_upper_b', 0), row('tpl_lower_a', 1), row('tpl_upper_b', 3), row('tpl_long_run', 6)];
    expect(plan(day(3), again)!.leave).toEqual({ why: 'only', kind: 'upper' });
    expect(plan(day(3), again, [], { logs: [logOf(again[0])] })!.leave).toEqual({ why: 'covered', kind: 'upper' });
    // A logged walk or a rest row is no training: it covers nothing.
    const walk = row('tpl_walk', 0);
    expect(plan(day(3), [walk, ...week()], [], { logs: [logOf(walk), logOf(week()[0])] })!.leave).toEqual({ why: 'again', kind: 'endurance' });
    const twice = [...week().slice(0, 4), row('tpl_upper_b', 3), row('tpl_upper_b', 5), row('tpl_long_run', 6)];
    expect(plan(day(3), twice.filter((s) => s.templateId !== 'tpl_easy_run'))!.leave).toEqual({ why: 'twice', kind: 'upper' });
  });

  // The old rule never proposed a training the person had moved or locked. With most of a week moved by hand, the
  // one training left over was the only one it could take, whatever kind it was.
  it('a training you moved yourself is proposed like any other, and the double one goes before the only leg day', () => {
    const yours = { lock: { by: 'user' as const, at: 'x' } };
    const sessions = [row('tpl_easy_run', 1, yours), row('tpl_upper_b', 3, yours), row('tpl_lower_a', 4), row('tpl_upper_b', 5, yours), row('tpl_long_run', 6)];
    const p = plan(day(3), sessions)!;
    expect(p.session.id).toBe('tpl_upper_b@3');
    expect(p.leave).toEqual({ why: 'twice', kind: 'upper' });
    const advice = lighterWeekLeave(p, templates)!;
    expect(advice.proposal!.changes.map((c) => [c.plannedSessionId, c.action])).toEqual([['tpl_upper_b@3', 'remove']]);
    // With a later day it moves, and nothing lapses at all.
    expect(plan(day(3), sessions, [5])!.leave).toBeUndefined();
  });

  it('never leaves the long training or the key training: you can still skip those yourself', () => {
    expect(plan(day(6), week())).toBeUndefined();
    expect(plan(day(6), week(), [6])).toBeUndefined();
    // With strength as the direction the key training is a strength training: that one is never left either.
    const focus = { direction: 'stronger' } as const;
    const key = weekKeySession(week(), templates, focus)!;
    expect(templates.find((t) => t.id === key.templateId)!.type).toBe('strength');
    expect(plan(key.scheduledDate, week(), [], { keyFocus: focus })).toBeUndefined();
    expect(plan(key.scheduledDate, week(), [6], { keyFocus: focus })!.move?.date).toBe(day(6));
    // A key training that was missed or done earlier does not free the next one: among what is still open, the
    // hard run is the key training now.
    const late = [row('tpl_intervals', 0), row('tpl_upper_a', 1), row('tpl_hill_intervals', 3), row('tpl_easy_run', 5)];
    const running = { goal: 'run_race' } as never;
    const openKey = weekKeySession(late.slice(2), templates, running);
    expect(openKey?.templateId).toBe('tpl_hill_intervals');
    expect(plan(day(3), late, [], { keyFocus: running })).toBeUndefined();
    expect(plan(day(3), late, [], { keyFocus: running, logs: [logOf(late[0])] })).toBeUndefined();
  });

  it('the advice is one removal under the trigger of a week with lapsed trainings, in whole sentences without dashes', () => {
    const p = plan(day(2), week())!;
    const advice = lighterWeekLeave(p, templates)!;
    expect(advice.ruleId).toBe('LIGHTER-WEEK');
    expect(advice.proposal!.trigger).toBe('week_floor');
    const lowerName = templates.find((t) => t.id === 'tpl_lower_a')!.name;
    expect(advice.title).toBe(`${lowerName} overgeslagen`);
    expect(advice.lead).toBe(coachText.floor.leaveLead(lowerName));
    expect(advice.proposal!.issue).toBe(advice.lead);
    expect(advice.effect).toBe('Het is deze week je enige krachttraining voor je benen.');
    expect(`${advice.title}${advice.effect}${advice.why}${advice.proposal!.changes[0].reason}`).not.toMatch(/[\u2013\u2014]|\bik\b/);
    expect(lighterWeekLeave(plan(day(2), week(), [4])!, templates)).toBeUndefined();
  });
});

describe('LIGHTER-WEEK: when there is nothing to propose', () => {
  it('nothing open, ill, the week before a race, a test, or the training that runs', () => {
    const done = week().map(logOf);
    expect(plan(day(3), week(), [5], { logs: done })).toBeUndefined();
    expect(plan(day(1), week(), [3], { illness: [{ id: 'i', startDate: day(1), kind: 'fever' } as never] })).toBeUndefined();
    expect(plan(day(1), week(), [3], { raceGoals: [{ raceDate: day(6) }] })).toBeUndefined();
    expect(plan(day(1), week(), [3], { openDraft: 'tpl_upper_a@1' })).toBeUndefined();
    for (const id of ['tpl_test_run', 'tpl_race', 'tpl_ijktocht']) {
      expect(templates.some((t) => t.id === id), id).toBe(true);
      expect(plan(day(1), [row(id, 1), row('tpl_long_run', 6)], [3]), id).toBeUndefined();
    }
    // The recovery after a closed goal has rules of its own.
    expect(plan(day(1), week(), [3], { closingRecoveries: [{ from: day(0), noHardUntil: day(3), until: day(6) }] })).toBeUndefined();
  });

  it('a training a holiday decides about is passed over', () => {
    const away = week().map((s) => (s.templateId === 'tpl_upper_a' ? { ...s, leave: { periodId: 'v1', role: 'placed' as const } } : s));
    expect(plan(day(1), away, [4])!.session.id).toBe('tpl_lower_a@2');
    const holiday = [{ id: 'v1', kind: 'no_training', startDate: day(1), endDate: day(1) }] as never;
    expect(plan(day(1), week(), [4], { leave: holiday })!.session.id).toBe('tpl_lower_a@2');
  });

  it('a stored rest row, a walk, a skipped and a past training are not what it is about', () => {
    expect(plan(day(0), week(), [2])!.session.id).toBe('tpl_upper_a@1');
    expect(plan(day(0), [row('tpl_walk', 0), ...week()], [2])!.session.id).toBe('tpl_upper_a@1');
    const skipped = week().map((s) => (s.templateId === 'tpl_upper_a' ? { ...s, status: 'skipped' as const } : s));
    expect(plan(day(1), skipped, [4])!.session.id).toBe('tpl_lower_a@2');
    expect(plan(day(2), week(), [4])!.session.id).toBe('tpl_lower_a@2');
  });
});

describe('LIGHTER-WEEK: after Akkoord on leaving a training', () => {
  const today = day(2);
  const left = () => accept(plan(today, week())!, week(), today);

  it('it is not missed, reads Vervallen, and the planning run leaves the row in the week', () => {
    const { sessions, log } = left();
    const lapsed = sessions.filter((s) => s.status === 'skipped');
    expect(lapsed.map((s) => s.id)).toEqual(['tpl_lower_a@2']);
    const out = leftOutOfCount(sessions, log, [], day(6), undefined, { periods: [], templates: new Map(templates.map((t) => [t.id, t])), loggedIds: new Set() });
    expect(out('tpl_lower_a@2')).toBe(true);
    expect(out('tpl_upper_a@1')).toBe(false);
    expect(skipReason({ session: lapsed[0], today: day(3), logged: false, proposals: log, template: templates.find((t) => t.id === 'tpl_lower_a') } as Parameters<typeof skipReason>[0])?.word).toBe('Vervallen');
    expect(replacedByPlanRows(sessions, log, [], templates)).toEqual([]);
    expect(replacedByPlanRows(sessions, log.map((p) => ({ ...p, trigger: 'training_time_changed' as never })), [], templates)).toHaveLength(1);
  });

  it('the week asks for nothing more until you undo it, and it earns no extra run', () => {
    const { sessions, log } = left();
    expect(isFloorWeek(day(4), log, sessions)).toBe(true);
    expect(isFloorWeek(day(7), log, sessions)).toBe(false);
    expect(isFloorWeek(day(4), log, week())).toBe(false);
    expect(isFloorWeek(day(4), [{ ...log[0], resolution: 'declined' } as unknown as PlanChangeProposal], sessions)).toBe(false);
    expect(isFloorWeek(day(4), [...log, { ...log[0], id: 'undo', trigger: 'plan_update', changes: [], revertsProposalId: log[0].id } as unknown as PlanChangeProposal], sessions)).toBe(false);
    const inputs = (planChangeLog: PlanChangeProposal[]): AdviceInputs => ({
      logs: [], plannedSessions: planChangeLog.length ? sessions : week(), templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: day(3), restDay: 1,
      extraSession: { planChangeLog } as unknown as AdviceInputs['extraSession'],
    });
    const asking = ['MISSED', 'SKIPPED-KEY-TO-REST', 'WEEK-FULL', 'EXTRA-SESSION', 'REPEAT-WEEK'];
    expect(computeAdvice(inputs([])).length).toBeGreaterThan(0);
    expect(computeAdvice(inputs(log)).filter((a) => asking.some((r) => a.ruleId.startsWith(r)))).toEqual([]);
    const earned = extraRunEarned({ today: day(8), program, plannedSessions: sessions, logs: [], templates, planChangeLog: log, ambition: 'balanced' } as never, day(7));
    expect(earned.earned).toBe(false);
    expect(earned.reason).toBe(coachText.floor.noExtraRun);
  });

  it.each(['strength', 'long', 'easy', 'hard'] as const)('Meer and Minder of %s leave the week alone', (kind) => {
    const next = week().map((s) => ({ ...s, id: `${s.id}/7`, scheduledDate: addDays(s.scheduledDate, 7), weekStartDate: day(7) }));
    const all = [...week(), ...next];
    const { sessions, log } = accept(plan(today, all)!, all, today);
    for (const amount of ['more', 'less'] as const) {
      let n = 0;
      const after = planPass(sessions, { today, logs: [], templates, program, blocks: [], restDay: 1, newId: () => `n${n++}`, kindAmounts: { [kind]: amount }, planChangeLog: log } as PlanPassContext).sessions;
      const open = (rows: PlannedSession[]) => rows.filter((s) => s.scheduledDate >= today && s.scheduledDate <= day(6) && s.status !== 'skipped').map((s) => s.id).sort();
      expect(open(after), `${kind} ${amount}`).toEqual(open(sessions));
    }
  });

  // Until this proposal a week went back to what matters most in one go. Those accepted proposals stay in stored
  // plans and must still read as such a week.
  it('an older proposal that removed several trainings at once still reads as such a week', () => {
    const lapses = week().filter((s) => ['tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hill_intervals'].includes(s.templateId));
    const old: PlanChangeProposal = {
      id: 'old', trigger: 'week_floor', issue: 'x', alternatives: [], consequences: 'x', explanation: 'x', createdAt: 'x', resolution: 'accepted', resolvedAt: `${day(0)}T10:00:00Z`,
      changes: lapses.map((s) => ({ plannedSessionId: s.id, action: 'remove' as const, fromDate: s.scheduledDate, toDate: s.scheduledDate, reason: 'x' })),
    } as PlanChangeProposal;
    const sessions = applyPlanChangeItems(old.changes, week(), undefined, { by: 'proposal', at: 'x', proposalId: 'old' }).sessions;
    expect(sessions.filter((s) => s.status === 'skipped')).toHaveLength(4);
    expect(isFloorWeek(day(4), [old], sessions)).toBe(true);
    // One of them back without a replan leaves the week as it is; skipped again with your own lock it no longer counts.
    const back = sessions.map((s) => (s.templateId === 'tpl_easy_run' ? week().find((w) => w.id === s.id)! : s));
    expect(isFloorWeek(day(4), [old], back)).toBe(true);
    const yours = week().map((s) => (s.templateId === 'tpl_easy_run' ? { ...s, status: 'skipped' as const, lock: { by: 'user' as const, at: 'x' } } : s));
    expect(isFloorWeek(day(4), [old], yours)).toBe(false);
    expect(isFloorWeek(day(4), [{ ...old, resolution: 'declined' } as unknown as PlanChangeProposal], sessions)).toBe(false);
    const out = leftOutOfCount(sessions, [old], [], day(6), undefined, { periods: [], templates: new Map(templates.map((t) => [t.id, t])), loggedIds: new Set() });
    for (const s of lapses) expect(out(s.id), s.id).toBe(true);
  });
});

describe('LIGHTER-WEEK: what the screen shows', () => {
  const names = (rows: PlannedSession[]) => rows.map((s) => ({ id: s.id, date: s.scheduledDate, name: templates.find((t) => t.id === s.templateId)!.name }));
  const lower = templates.find((t) => t.id === 'tpl_lower_a')!.name;

  it('one sentence: the later day, or that no later day fits', () => {
    expect(lighterWeekLead(plan(day(2), week(), [4])!, lower, weekdayLongNL)).toBe(`${lower} past ook vrijdag.`);
    expect(lighterWeekLead(plan(day(2), week())!, lower, weekdayLongNL)).toBe(`${lower} past later deze week niet meer, dus je kunt hem overslaan.`);
  });

  it('a proposal of a moment ago is the same only for the same training with the same move or still a skip', () => {
    const move = plan(day(2), week(), [4])!;
    expect(sameLighterWeek(move, plan(day(2), week(), [4]))).toBe(true);
    expect(sameLighterWeek(move, plan(day(2), week(), [5]))).toBe(false);
    expect(sameLighterWeek(move, plan(day(2), week()))).toBe(false);
    expect(sameLighterWeek(move, undefined)).toBe(false);
    // Logged in the meantime: the next training is the subject now.
    expect(sameLighterWeek(move, plan(day(2), week(), [4], { logs: [logOf(week()[2])] }))).toBe(false);
    // Moved by hand in the meantime.
    expect(sameLighterWeek(move, plan(day(2), week().map((s) => (s.templateId === 'tpl_lower_a' ? { ...s, scheduledDate: day(5) } : s)), [6]))).toBe(false);
    const skip = plan(day(2), week())!;
    expect(sameLighterWeek(skip, plan(day(2), week()))).toBe(true);
    expect(sameLighterWeek(skip, plan(day(2), week(), [4]))).toBe(false);
  });

  it('the days now and after: the move, or the one day without the training', () => {
    const moved = plan(day(2), week(), [], { suggest: (id) => [{ ...to(id, 4), proposal: { changes: [{ sessionId: id, templateName: lower, fromDate: day(2), toDate: day(4) }], reason: 'x', resolved: true } as unknown as MoveSuggestion['proposal'] }] })!;
    const days = lighterWeekDays(moved, names(week()));
    expect(days.map((d) => d.date)).toEqual([day(2), day(4)]);
    expect(days[0]).toMatchObject({ now: [lower], later: [] });
    expect(days[1].later).toContain(lower);
    expect(lighterWeekDays(plan(day(2), week())!, names(week()))).toEqual([{ date: day(2), now: [lower], later: [] }]);
  });

  it('the texts hold no dash and no "ik", in both languages', async () => {
    const { en } = await import('../../text/coach/en');
    for (const t of [coachText.floor, en.floor]) {
      const all = [t.sheetTitle, t.rowTitle, t.rowSub, t.own, t.left('X'), t.notMissed, ...Object.values(t.because), t.moveLead('X', 'vrijdag'), t.leaveLead('X'), ...Object.values(t.leaveWhy).map((f) => f('x')), t.choice, t.reason, t.notFitHint, t.noExtraRun].join(' ');
      expect(all).not.toMatch(/[\u2013\u2014]|\bik\b|\bI\b/);
    }
  });
});
