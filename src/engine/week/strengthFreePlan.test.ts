// A week without strength that you take yourself.
import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { planPass } from '../planning/planPass';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { computeStrengthPlacementPlan, computeStrengthPlacementPlanForCommittedRange } from '../forge/program/strengthScheduling';
import { DEFAULT_GOAL_ENGINE_CONFIG } from '../../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { BODYWEIGHT_TEMPLATE_ID } from '../forge/exercises/noGymDetails';
import { planLeaveChange } from './leaveProposal';
import { asFreeWeek, freeWeekPeriod, noGymIn, openStrengthIn } from './strengthFreePlan';
import { strengthFreeWeek } from './strengthFreeWeek';
import { leftOutOfCount } from './weekLogs';

const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-05' };
const TODAY = '2026-11-10';
const NEXT = '2026-11-16';
const LOCK = { by: 'user' as const, at: `${TODAY}T08:00:00.000Z` };
const ps = (id: string, templateId: string, d: string, over: Partial<PlannedSession> = {}): PlannedSession => ({ id, templateId, scheduledDate: d, weekStartDate: mondayOfWeek(d), status: 'planned', order: 0, ...over });
const week = (monday: string): PlannedSession[] => [
  ps(`rest-${monday}`, 'tpl_herstel', monday),
  ps(`ua-${monday}`, 'tpl_upper_a', addDays(monday, 1)),
  ps(`er-${monday}`, 'tpl_easy_run', addDays(monday, 2)),
  // You put this one here yourself.
  ps(`la-${monday}`, 'tpl_lower_a', addDays(monday, 3), { status: 'moved', movedFromDate: addDays(monday, 2), lock: LOCK }),
  ps(`lr-${monday}`, 'tpl_long_run', addDays(monday, 5)),
];
const sessions = ['2026-11-09', NEXT, '2026-11-23'].flatMap(week);
const context = (logs: SessionLog[]) => (leave: LeavePeriod[]) => { let n = 0; return { today: TODAY, logs, templates, program, blocks: [], restDay: 1, leave, newId: () => `new-${n++}` }; };
const isStrength = (s: PlannedSession) => templates.find((t) => t.id === s.templateId)?.type === 'strength';
const planFor = (monday: string, logs: SessionLog[] = []) => {
  const period = freeWeekPeriod(monday, TODAY, 'vrij');
  const plan = asFreeWeek(planLeaveChange({ mode: 'add', period, existing: [], sessions, logs, templates, today: TODAY, context: context(logs) }), { sessions, logs, templates });
  const after = applyPlanChangeItems(plan.proposal.changes, sessions, () => 'x');
  return { period, plan, after };
};

describe('a week without strength', () => {
  it('every strength training of that week lapses, also one you put there yourself, and nothing else moves', () => {
    const { plan, after } = planFor(NEXT);
    expect(plan.proposal.changes.map((c) => [c.action, c.plannedSessionId])).toEqual([['remove', `ua-${NEXT}`], ['remove', `la-${NEXT}`]]);
    expect(plan.proposal.issue).toMatch(/^Week zonder kracht, /);
    const rows = after.sessions;
    const left = rows.filter((s) => s.status !== 'skipped');
    expect(left.filter((s) => isStrength(s) && mondayOfWeek(s.scheduledDate) === NEXT)).toEqual([]);
    expect(left.length).toBe(sessions.length - 2);
  });

  it('stays that way when the planner runs again, and other weeks keep their strength', () => {
    const { plan, after } = planFor(NEXT);
    const rows = after.sessions;
    const again = planPass(rows, context([])(plan.periodsAfter)).sessions.filter((s) => s.status !== 'skipped' && isStrength(s));
    expect(again.map((s) => s.id).sort()).toEqual(sessions.filter((s) => isStrength(s) && mondayOfWeek(s.scheduledDate) !== NEXT).map((s) => s.id).sort());
  });

  it('does not count as missed', () => {
    const { plan, after } = planFor(NEXT);
    const rows = after.sessions;
    const out = leftOutOfCount(rows, [{ ...plan.proposal, resolution: 'accepted' }], undefined, '2026-11-25', undefined, { periods: plan.periodsAfter, templates: new Map(templates.map((t) => [t.id, t])), loggedIds: new Set() });
    expect(out(`ua-${NEXT}`)).toBe(true);
    expect(out(`la-${NEXT}`)).toBe(true);
    expect(out(`er-${NEXT}`)).toBe(false);
  });

  it('removing the period in Week brings both back on their own day, yours with your lock', () => {
    const { period, plan, after } = planFor(NEXT);
    const rows = after.sessions;
    const back = planLeaveChange({ mode: 'remove', period, existing: plan.periodsAfter, sessions: rows, logs: [], templates, today: TODAY, context: context([]) });
    const restored = applyPlanChangeItems(back.proposal.changes, rows, () => 'y');
    expect(back.proposal.issue).toMatch(/^Zonder kracht verwijderd/);
    const list = restored.sessions;
    for (const id of [`ua-${NEXT}`, `la-${NEXT}`]) {
      const was = sessions.find((s) => s.id === id)!;
      expect(list.find((s) => s.id === id)).toMatchObject({ scheduledDate: was.scheduledDate, status: was.status, ...(was.lock ? { lock: { by: 'user' } } : {}) });
    }
  });

  it('letting a block start now puts no strength back in it', () => {
    const { plan, after } = planFor(NEXT);
    const block = { id: 'b', source: 'manual' as const, startDate: TODAY, sessionsPerWeek: 2, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_b', 'tpl_lower_b'], status: 'active' as const, createdAt: '', updatedAt: '' } as StrengthProgramStrategy;
    const added = (leave?: LeavePeriod[]) => computeStrengthPlacementPlanForCommittedRange(block, after.sessions, templates, DEFAULT_GOAL_ENGINE_CONFIG.availability, [], TODAY, [], null, undefined, leave)
      .changes.filter((c) => c.action === 'add').map((c) => mondayOfWeek(c.newSessionDraft?.scheduledDate ?? c.toDate ?? ''));
    expect(added()).toContain(NEXT);
    expect(added(plan.periodsAfter)).not.toContain(NEXT);
    expect(added(plan.periodsAfter)).toContain('2026-11-09');
  });

  it('a block that starts now leaves every day without strength alone, and uses the others', () => {
    const FRIDAY = '2026-11-13';
    const block = { id: 'b', source: 'manual' as const, startDate: FRIDAY, sessionsPerWeek: 2, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_b', 'tpl_lower_b'], status: 'active' as const, createdAt: '', updatedAt: '' } as StrengthProgramStrategy;
    const days = (leave: LeavePeriod[]) => computeStrengthPlacementPlanForCommittedRange(block, sessions, templates, DEFAULT_GOAL_ENGINE_CONFIG.availability, [], FRIDAY, [], null, undefined, leave)
      .changes.filter((c) => c.action === 'add').map((c) => c.newSessionDraft!.scheduledDate).filter((d) => d < NEXT);
    expect(days([])).not.toEqual([]);
    // Taken on Friday: only three days, and none of them gets strength.
    expect(days([freeWeekPeriod(FRIDAY, FRIDAY, 'v')])).toEqual([]);
    // A holiday that ends on Thursday leaves the rest of the week to the block.
    expect(days([{ id: 'h', kind: 'no_training', startDate: '2026-11-09', endDate: '2026-11-12' }])).toEqual(days([]));
    expect(days([{ ...freeWeekPeriod(FRIDAY, FRIDAY, 'v'), endDate: FRIDAY }]).every((d) => d > FRIDAY)).toBe(true);
  });

  it('a period without a gym in the same days is found, one beside it is not', () => {
    const period = freeWeekPeriod(NEXT, TODAY, 'v');
    const other: LeavePeriod = { id: 'o', kind: 'no_gym', startDate: addDays(NEXT, 5), endDate: addDays(NEXT, 9) };
    expect(noGymIn(period, [other])?.id).toBe('o');
    expect(noGymIn(period, [{ ...other, startDate: addDays(NEXT, 7) }])).toBeUndefined();
    expect(noGymIn(period, [{ ...other, kind: 'free_days' }])).toBeUndefined();
  });

  it('this week: from today, and what you did stays', () => {
    const ua = sessions.find((s) => s.id === 'ua-2026-11-09')!;
    const log = { id: 'l', templateId: ua.templateId, plannedSessionId: ua.id, type: 'strength', completedDate: TODAY, completedAt: `${TODAY}T07:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual' } as SessionLog;
    const { period, plan } = planFor('2026-11-09', [log]);
    expect(period).toMatchObject({ startDate: TODAY, endDate: '2026-11-15' });
    expect(plan.proposal.changes.map((c) => c.plannedSessionId)).toEqual(['la-2026-11-09']);
    expect(openStrengthIn(period, { sessions, logs: [log], templates }).map((s) => s.id)).toEqual(['la-2026-11-09']);
  });
});

describe('a week in which strength is off', () => {
  const p = (over: Partial<LeavePeriod>): LeavePeriod => ({ ...freeWeekPeriod(NEXT, TODAY, 'v'), ...over });
  it('needs most of the week', () => {
    expect(strengthFreeWeek([p({})], addDays(NEXT, 4))).toBe(true);
    expect(strengthFreeWeek([p({ startDate: addDays(NEXT, 3) })], NEXT)).toBe(true);
    expect(strengthFreeWeek([p({ startDate: addDays(NEXT, 4) })], NEXT)).toBe(false);
    expect(strengthFreeWeek([p({})], TODAY)).toBe(false);
    expect(strengthFreeWeek(undefined, NEXT)).toBe(false);
  });
  it('a holiday counts too, free days do not', () => {
    expect(strengthFreeWeek([{ id: 'h', kind: 'no_training', startDate: NEXT, endDate: addDays(NEXT, 6) }], NEXT)).toBe(true);
    expect(strengthFreeWeek([{ id: 'f', kind: 'free_days', startDate: NEXT, endDate: addDays(NEXT, 6) }], NEXT)).toBe(false);
  });
});

describe('a new block around a period without a gym', () => {
  const block = { id: 'b', source: 'manual' as const, startDate: TODAY, sessionsPerWeek: 2, splitType: 'upper_lower', sessionTemplateIds: ['tpl_upper_b', 'tpl_lower_b'], status: 'active' as const, createdAt: '', updatedAt: '' } as StrengthProgramStrategy;
  const FAR = '2026-11-23';
  const home = (from: string, until: string): LeavePeriod => ({ id: 'reis', kind: 'no_gym', startDate: from, endDate: until, noGym: { amount: 'normal', strength: 'bodyweight', hills: false } });
  const changesIn = (period: LeavePeriod) => {
    const rows = planPass(sessions, context([])([period])).sessions;
    const changes = computeStrengthPlacementPlan(block, rows, templates, DEFAULT_GOAL_ENGINE_CONFIG.availability, TODAY, [], null, undefined, [period]).changes;
    return { rows, changes, after: applyPlanChangeItems(changes, rows, () => 'x').sessions.filter((s) => s.status !== 'skipped' && isStrength(s) && mondayOfWeek(s.scheduledDate) === FAR) };
  };

  it('strength at home stays, and no gym strength comes in', () => {
    const { rows, changes } = changesIn(home(FAR, addDays(FAR, 6)));
    expect(rows.some((s) => s.templateId === BODYWEIGHT_TEMPLATE_ID && s.status !== 'skipped')).toBe(true);
    expect(changes).toEqual([]);
  });

  it('a smaller block keeps the trainings the rest of the week had', () => {
    const four = [ps('a1', 'tpl_upper_a', FAR), ps('b1', 'tpl_lower_a', addDays(FAR, 1)), ps('a2', 'tpl_upper_a', addDays(FAR, 3)), ps('b2', 'tpl_lower_a', addDays(FAR, 4))];
    const off: LeavePeriod = { ...freeWeekPeriod(FAR, FAR, 'v'), endDate: addDays(FAR, 1) };
    const rows = planPass(four, context([])([off])).sessions;
    const changes = computeStrengthPlacementPlan(block, rows, templates, DEFAULT_GOAL_ENGINE_CONFIG.availability, TODAY, [], null, undefined, [off]).changes;
    const left = applyPlanChangeItems(changes, rows, () => 'x').sessions.filter((s) => s.status !== 'skipped');
    expect(left.map((s) => s.templateId).sort()).toEqual(['tpl_lower_b', 'tpl_upper_b']);
    expect(left.every((s) => s.scheduledDate > addDays(FAR, 1))).toBe(true);
  });

  it('a period of part of the week: the rest gets the block, without a third training for the one that lapsed', () => {
    const { after } = changesIn(home(FAR, addDays(FAR, 1)));
    expect(after.filter((s) => s.templateId === BODYWEIGHT_TEMPLATE_ID).map((s) => s.scheduledDate <= addDays(FAR, 1))).toEqual([true]);
    const gym = after.filter((s) => s.templateId !== BODYWEIGHT_TEMPLATE_ID && !s.lock);
    expect(gym.length).toBe(1);
    expect(gym.every((s) => s.scheduledDate > addDays(FAR, 1))).toBe(true);
  });
});
