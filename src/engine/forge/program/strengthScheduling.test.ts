import type { PlanChangeItem } from '../../../models/planChange';
import { describe, it, expect } from 'vitest';
import { computeStrengthPlacementPlan, computeStrengthPlacementPlanForCommittedRange, EXERCISES_FROM_MACROFACTOR, EXERCISES_FROM_RULE, mostTrainedFirst, weeksToLookAt } from './strengthScheduling';
import { noDayLine } from './strengthBlockChange';
import { addDays } from '../../../utils/dates';
import { splitLabel } from '../../../utils/splitLabel';
import type { PlannedSession, SessionTemplate, SessionLog } from '../../../models/training';
import type { TrainingAvailability } from '../../../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import type { TrainingGoal, GoalRequirement } from '../../../models/goals';
import type { GoalOverview } from '../../goals/goalOverview';

// A Wednesday, so the forecast starts on the Monday of week +2.
const ASOF = '2026-09-09';
const FORECAST_MONDAY = '2026-09-21';

function availability(overrides: Partial<TrainingAvailability> = {}): TrainingAvailability {
  return { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [], ...overrides };
}

function session(id: string, templateId: string, scheduledDate: string, weekStartDate: string, status: PlannedSession['status'] = 'planned'): PlannedSession {
  return { id, templateId, scheduledDate, weekStartDate, status, order: 0 };
}

const tplUpperA: SessionTemplate = { id: 'tpl_upper_a', name: 'Upper A', type: 'strength', durationVariants: { full: 75 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate' } };
const tplLowerA: SessionTemplate = { id: 'tpl_lower_a', name: 'Lower A', type: 'strength', durationVariants: { full: 75 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high' } };
const tplUpperB: SessionTemplate = { id: 'tpl_upper_b', name: 'Upper B', type: 'strength', durationVariants: { full: 75 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'moderate' } };
const tplLowerB: SessionTemplate = { id: 'tpl_lower_b', name: 'Lower B', type: 'strength', durationVariants: { full: 70 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'light', eccentricLoad: 'moderate', intensity: 'high' } };
const tplLongRun: SessionTemplate = { id: 'tpl_long_run', name: 'Lange Duurloop', type: 'hiking', durationVariants: { full: 75 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'heavy', intensity: 'high' } };
// Like the real easy run: a hard run may not be next to heavy legs (scheduler.ts).
const tplEasyRun: SessionTemplate = { id: 'tpl_easy_run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 30 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'light', eccentricLoad: 'none', intensity: 'low' } };
const tplRecovery: SessionTemplate = { id: 'tpl_herstel', name: 'Herstel', type: 'recovery', durationVariants: { full: 20 } };
const tplHill: SessionTemplate = { id: 'tpl_hill', name: 'Hill Intervals', type: 'hiking', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'moderate', intensity: 'high' } };
const templates = [tplUpperA, tplLowerA, tplUpperB, tplLowerB, tplLongRun, tplEasyRun, tplRecovery, tplHill];

function goalOverview(overrides: {
  goalId: string;
  discipline: string;
  normalizedPct: number;
  status?: GoalOverview['feasibility']['status'];
  tapering?: boolean;
}): GoalOverview {
  const requirements: GoalRequirement[] = [
    { id: 'r1', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 20, unit: 'km' }, discipline: overrides.discipline },
  ];
  const goal: TrainingGoal = {
    id: overrides.goalId,
    name: overrides.goalId,
    requirements,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    status: 'active',
    targetDate: '2026-12-01',
  };
  return {
    goal,
    gaps: [],
    feasibility: { goalId: overrides.goalId, status: overrides.status ?? 'on_track', confidence: 'medium', explanation: '' },
    focus: {
      goalId: overrides.goalId,
      score: overrides.normalizedPct,
      normalizedPct: overrides.normalizedPct,
      reasons: overrides.tapering ? [{ component: 'phase', points: 15 }] : [{ component: 'base', points: 10 }],
      asOf: ASOF,
    },
  };
}

// Where an existing session ends up: its move target, its own date when untouched, undefined when removed.
function finalDate(changes: PlanChangeItem[], sessions: PlannedSession[], id: string): string | undefined {
  const change = changes.find((c) => c.plannedSessionId === id);
  if (change?.action === 'remove') return undefined;
  if (change?.action === 'move') return change.toDate;
  return sessions.find((s) => s.id === id)?.scheduledDate;
}

function strategy(overrides: Partial<StrengthProgramStrategy> = {}): StrengthProgramStrategy {
  return {
    id: 's1',
    source: 'macrofactor_workouts',
    startDate: '2026-09-01',
    sessionsPerWeek: 3,
    splitType: 'upper_lower',
    sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b'],
    status: 'active',
    createdAt: '2026-09-01T00:00:00.000Z',
    updatedAt: '2026-09-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('computeStrengthPlacementPlan', () => {
  it('produces no changes when the forecast week already matches the active strategy', () => {
    const sessions = [
      session('s1', 'tpl_upper_a', FORECAST_MONDAY, FORECAST_MONDAY),
      session('s2', 'tpl_lower_a', '2026-09-23', FORECAST_MONDAY),
      session('s3', 'tpl_upper_b', '2026-09-24', FORECAST_MONDAY),
    ];
    const proposal = computeStrengthPlacementPlan(strategy(), sessions, templates, availability(), ASOF, []);
    expect(proposal.changes).toEqual([]);
  });

  it('never proposes anything for the committed range, even with an off-strategy session there', () => {
    const committedSession = session('ps_committed', 'tpl_lower_b', '2026-09-07', '2026-09-07');
    const proposal = computeStrengthPlacementPlan(strategy(), [committedSession], templates, availability(), ASOF, []);
    expect(proposal.changes).toEqual([]);
  });

  it('removes an off-strategy strength session (old split leftover) in the forecast range', () => {
    const sessions = [session('leftover', 'tpl_lower_b', FORECAST_MONDAY, FORECAST_MONDAY)];
    const proposal = computeStrengthPlacementPlan(strategy(), sessions, templates, availability(), ASOF, []);
    const removeItem = proposal.changes.find((c) => c.plannedSessionId === 'leftover');
    expect(removeItem?.action).toBe('remove');
    expect(removeItem?.reason).toMatch(/Lower B/);
    // The fixed sentence of a proposal, with the word that is on the button (Akkoord).
    expect(proposal.consequences).toBe('Deze en volgende week blijven zoals ze zijn. Daarna volgt je planning het blok. Eerst een voorstel, pas na Akkoord verandert er iets.');
  });

  it('adds a missing on-strategy session when the week is short one', () => {
    const sessions = [
      session('s1', 'tpl_upper_a', FORECAST_MONDAY, FORECAST_MONDAY),
      session('s2', 'tpl_lower_a', '2026-09-23', FORECAST_MONDAY),
    ];
    const proposal = computeStrengthPlacementPlan(strategy(), sessions, templates, availability(), ASOF, []);
    const addItem = proposal.changes.find((c) => c.action === 'add');
    expect(addItem?.newSessionDraft?.templateId).toBe('tpl_upper_b');
    expect(addItem?.newSessionDraft?.weekStartDate).toBe(FORECAST_MONDAY);
  });

  it('never adds a new strength session on a day unavailable per TrainingAvailability', () => {
    const sessions: PlannedSession[] = [];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_upper_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      // Monday is blocked.
      availability({ allowedDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }),
      ASOF,
      [],
    );
    const addItem = proposal.changes.find((c) => c.action === 'add');
    expect(addItem?.newSessionDraft?.scheduledDate).not.toBe(FORECAST_MONDAY);
  });

  it('never places a leg-heavy strength session within 48h of another leg-heavy session', () => {
    // A hike that is heavy for the legs is already there; Lower A has to skip its day and the days within 48 hours of
    // it.
    const sessions = [session('hike', 'tpl_long_run', '2026-09-22', FORECAST_MONDAY)];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [],
    );
    const addItem = proposal.changes.find((c) => c.action === 'add');
    expect(addItem?.newSessionDraft?.scheduledDate).toBeDefined();
    const chosen = addItem!.newSessionDraft!.scheduledDate;
    const daysFromHike = Math.abs(new Date(chosen).getTime() - new Date('2026-09-22').getTime()) / 86400000;
    expect(daysFromHike).toBeGreaterThan(1);
  });

  // A swap tests the 48 hours like any other day. A week full of long runs leaves no day far enough from a heavy leg
  // day, so there is no swap and the proposal says that there is no day.
  it('swaps nothing in when every swap day would sit within 48 hours of a heavy leg day (test D)', () => {
    const sessions = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'].map((d, i) =>
      session(`filler${i}`, 'tpl_long_run', d, FORECAST_MONDAY),
    );
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [],
    );
    expect(proposal.changes.find((c) => c.action === 'remove')).toBeUndefined();
    expect(proposal.changes.find((c) => c.action === 'add')).toBeUndefined();
    expect(proposal.consequences).toMatch(/geen dag voor nog een krachttraining/);
  });

  // Every session of this week is protected, so there is no candidate for a swap. Only then may the text say that
  // there is no free day.
  it('honestly flags an unplaceable week in the proposal text only when hard capacity genuinely proves it (test E / F)', () => {
    const sessions = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'].map((d, i) =>
      session(`filler${i}`, 'tpl_herstel', d, FORECAST_MONDAY),
    );
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [],
    );
    expect(proposal.changes).toEqual([]);
    expect(proposal.consequences).toMatch(/geen dag voor nog een krachttraining/);
    expect(proposal.issue).not.toBe('Geen aanpassingen nodig');
  });

  // A week also counts when a day is free on which training is not allowed, and the sentence says so.
  it('counts a week with free days that are not training days, and the sentence says so', () => {
    const sessions = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24'].map((d, i) => session(`filler${i}`, 'tpl_herstel', d, FORECAST_MONDAY));
    const closed = computeStrengthPlacementPlan(strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }), sessions, templates, availability({ allowedDays: ['mon', 'tue', 'wed', 'thu'] }), ASOF, []);
    expect(closed.changes).toEqual([]);
    expect(closed.consequences).toMatch(/^Je hebt geen dag voor nog een krachttraining in de week van 21\sseptember(\s2026)?\. Elke dag heeft al een training, is geen trainingsdag van je of ligt te dicht op een zware dag, dus hij past alleen als je een andere training verplaatst of schrapt\.$/);
    // The same week with Friday as a training day: it goes on Friday and the sentence falls away.
    const open = computeStrengthPlacementPlan(strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }), sessions, templates, availability({ allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri'] }), ASOF, []);
    expect(open.changes.find((c) => c.action === 'add')?.newSessionDraft?.scheduledDate).toBe('2026-09-25');
    expect(open.consequences).not.toMatch(/geen dag voor nog een krachttraining/);
  });

  it('names this week and the next by their date, so you know which one is full', () => {
    const [week, next] = ['2026-09-07', '2026-09-14'];
    const full = (monday: string) => Array.from({ length: 7 }, (_, i) => session(`${monday}-${i}`, 'tpl_herstel', addDays(monday, i), monday));
    const plan = (sessions: PlannedSession[]) => computeStrengthPlacementPlanForCommittedRange(strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }), sessions, templates, availability(), [], week, []);
    const both = plan([...full(week), ...full(next)]);
    expect(both.changes).toEqual([]);
    expect(noDayLine(both.consequences)).toMatch(/^Je hebt geen dag voor nog een krachttraining in de weken van 7\sseptember(\s2026)? en 14\sseptember(\s2026)?\. /);
    // Only next week is full: this week gets its training, and the warning is there before Akkoord.
    const one = plan(full(next));
    expect(one.changes.some((c) => c.action === 'add')).toBe(true);
    expect(noDayLine(one.consequences)).toMatch(/^Je hebt geen dag voor nog een krachttraining in de week van 14\sseptember(\s2026)?\. .*schrapt\.$/);
  });

  it('never mentions the old 48-hour leg-heavy rule in the unplaceable note — load overlap is not a valid reason for it anymore', () => {
    const sessions = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24', '2026-09-25', '2026-09-26', '2026-09-27'].map((d, i) =>
      session(`filler${i}`, 'tpl_herstel', d, FORECAST_MONDAY),
    );
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [],
    );
    expect(proposal.consequences).not.toMatch(/48-uursregel/);
  });

  // The 48 hours are a hard rule: Monday and Wednesday are free but right next to the heavy long run of Tuesday, so
  // Lower A never lands there.
  it('never places a leg session next to another leg-heavy one, even when those are the only free days', () => {
    const sessions = [
      session('tue', 'tpl_long_run', '2026-09-22', FORECAST_MONDAY),
      session('thu', 'tpl_easy_run', '2026-09-24', FORECAST_MONDAY),
      session('fri', 'tpl_easy_run', '2026-09-25', FORECAST_MONDAY),
      session('sat', 'tpl_easy_run', '2026-09-26', FORECAST_MONDAY),
      session('sun', 'tpl_easy_run', '2026-09-27', FORECAST_MONDAY),
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [],
    );
    const addedDates = proposal.changes.filter((c) => c.action === 'add').map((c) => c.newSessionDraft?.scheduledDate);
    expect(addedDates).not.toContain('2026-09-21');
    expect(addedDates).not.toContain('2026-09-23');
  });

  // Of several possible weeks the cleanest one becomes `changes` and the others come back in `alternatives`.
  it('populates alternatives with the surviving, non-chosen week candidate', () => {
    const sessions = [
      session('thu', 'tpl_easy_run', '2026-09-24', FORECAST_MONDAY),
      session('fri', 'tpl_easy_run', '2026-09-25', FORECAST_MONDAY),
      session('sat', 'tpl_easy_run', '2026-09-26', FORECAST_MONDAY),
      session('sun', 'tpl_easy_run', '2026-09-27', FORECAST_MONDAY),
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [],
    );
    expect(proposal.alternatives.length).toBeGreaterThan(0);
    expect(proposal.alternatives[0].consequences.length).toBeGreaterThan(0);
  });

  // The only free day (Wednesday) lies between two heavy long runs, so it is no valid day, also not as a compromise.
  it('does not squeeze a leg session between two leg-heavy days', () => {
    const sessions = [
      session('mon', 'tpl_long_run', '2026-09-21', FORECAST_MONDAY),
      session('tue', 'tpl_long_run', '2026-09-22', FORECAST_MONDAY),
      session('thu', 'tpl_long_run', '2026-09-24', FORECAST_MONDAY),
      session('fri', 'tpl_long_run', '2026-09-25', FORECAST_MONDAY),
      session('sat', 'tpl_easy_run', '2026-09-26', FORECAST_MONDAY),
      session('sun', 'tpl_easy_run', '2026-09-27', FORECAST_MONDAY),
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [],
    );
    expect(proposal.changes.some((c) => c.newSessionDraft?.scheduledDate === '2026-09-23')).toBe(false);
  });

  it('a 4x block keeps Lower A and Lower B at least 48 hours apart (audit 2026-10)', () => {
    const sessions = [
      session('run', 'tpl_easy_run', '2026-09-24', FORECAST_MONDAY),
      session('long', 'tpl_long_run', '2026-09-27', FORECAST_MONDAY),
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'], sessionsPerWeek: 4 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [],
    );
    const legDates = [
      ...proposal.changes.filter((c) => c.action === 'add' && ['tpl_lower_a', 'tpl_lower_b'].includes(c.newSessionDraft!.templateId)).map((c) => c.newSessionDraft!.scheduledDate),
      '2026-09-27',
    ].sort();
    for (let i = 1; i < legDates.length; i++) {
      const gap = (Date.parse(legDates[i]) - Date.parse(legDates[i - 1])) / 86400000;
      expect(gap).toBeGreaterThanOrEqual(2);
    }
  });

  it('never emits a replace/reduce action — placement only, content stays MacroFactor\'s job', () => {
    const sessions = [session('leftover', 'tpl_lower_b', FORECAST_MONDAY, FORECAST_MONDAY)];
    const proposal = computeStrengthPlacementPlan(strategy(), sessions, templates, availability(), ASOF, []);
    expect(proposal.changes.every((c) => c.action === 'add' || c.action === 'remove')).toBe(true);
  });

  it('is idempotent — running again after a first reconciliation produces no further changes', () => {
    const sessions = [session('leftover', 'tpl_lower_b', FORECAST_MONDAY, FORECAST_MONDAY)];
    const first = computeStrengthPlacementPlan(strategy(), sessions, templates, availability(), ASOF, []);

    // As if the first proposal was applied: the leftover is skipped, the new sessions are added.
    const afterApply: PlannedSession[] = [
      { ...sessions[0], status: 'skipped' },
      ...first.changes
        .filter((c) => c.action === 'add')
        .map((c, i) => session(`new${i}`, c.newSessionDraft!.templateId, c.newSessionDraft!.scheduledDate, c.newSessionDraft!.weekStartDate)),
    ];
    const second = computeStrengthPlacementPlan(strategy(), afterApply, templates, availability(), ASOF, []);
    expect(second.changes).toEqual([]);
  });
});

describe('computeStrengthPlacementPlan, goal-relevance-ranked swap fallback', () => {
  // A full week with one cardio filler (Easy Run) among long runs that are heavy for the legs. Easy Run lies between
  // two days with an unknown template, which are never a candidate and never heavy, so Lower A in its place does not
  // touch the rule of 48 hours.
  function packedWeekWithFiller(): PlannedSession[] {
    return [
      session('herstel1', 'tpl_herstel_stub', '2026-09-21', FORECAST_MONDAY),
      session('easy', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY),
      session('herstel2', 'tpl_herstel_stub', '2026-09-23', FORECAST_MONDAY),
      session('h1', 'tpl_long_run', '2026-09-24', FORECAST_MONDAY),
      session('h2', 'tpl_long_run', '2026-09-25', FORECAST_MONDAY),
      session('h3', 'tpl_long_run', '2026-09-26', FORECAST_MONDAY),
      session('h4', 'tpl_long_run', '2026-09-27', FORECAST_MONDAY),
    ];
  }

  it('swaps in the missing strength session for a zero-relevance candidate when there are no active goals', () => {
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      packedWeekWithFiller(),
      templates,
      availability(),
      ASOF,
      [],
    );
    const removed = proposal.changes.find((c) => c.action === 'remove');
    const added = proposal.changes.find((c) => c.action === 'add');
    // The only session that may be swapped out.
    expect(removed?.plannedSessionId).toBe('easy');
    expect(added?.newSessionDraft?.templateId).toBe('tpl_lower_a');
    expect(added?.newSessionDraft?.scheduledDate).toBe('2026-09-22');
  });

  // Hiking has no protection of its own: the ranking by goal decides for every type. A hike without a goal can be
  // swapped out like any filler; one that serves an active goal stays because of its relevance.
  function packedWeekWithLoneHikingCandidate(): PlannedSession[] {
    return [
      session('herstel1', 'tpl_herstel_stub', '2026-09-21', FORECAST_MONDAY),
      session('h1', 'tpl_long_run', '2026-09-22', FORECAST_MONDAY),
      session('herstel2', 'tpl_herstel_stub', '2026-09-23', FORECAST_MONDAY),
      session('herstel3', 'tpl_herstel_stub', '2026-09-24', FORECAST_MONDAY),
      session('herstel4', 'tpl_herstel_stub', '2026-09-25', FORECAST_MONDAY),
      session('herstel5', 'tpl_herstel_stub', '2026-09-26', FORECAST_MONDAY),
      session('herstel6', 'tpl_herstel_stub', '2026-09-27', FORECAST_MONDAY),
    ];
  }

  it('never swaps out a hiking session either, even without an active-goal link (I-360)', () => {
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      packedWeekWithLoneHikingCandidate(),
      templates,
      availability(),
      ASOF,
      [],
    );
    expect(proposal.changes.find((c) => c.action === 'remove')).toBeUndefined();
    expect(proposal.changes.find((c) => c.action === 'add')).toBeUndefined();
    expect(proposal.consequences).toMatch(/geen dag voor nog een krachttraining/);
  });

  it('still never swaps out a hiking session that genuinely serves an active goal — protected by its own relevance, not its type', () => {
    const overviews = [goalOverview({ goalId: 'gr5', discipline: 'hiking', normalizedPct: 80 })];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      packedWeekWithLoneHikingCandidate(),
      templates,
      availability(),
      ASOF,
      overviews,
    );
    expect(proposal.changes.find((c) => c.action === 'add')).toBeUndefined();
    expect(proposal.consequences).toMatch(/geen dag voor nog een krachttraining/);
  });

  it('never swaps out the long run or hike of the week, and says so honestly when no day is left', () => {
    // One active running goal: Easy Run serves it (100%), the long runs serve nothing (0%). The long run is the
    // anchor of the week and is never a candidate. The recovery days are protected and Easy Run is relevant, so there
    // is no swap and the proposal says that there is no day.
    const overviews = [goalOverview({ goalId: 'g1', discipline: 'running', normalizedPct: 100 })];
    const week = [
      session('herstel1', 'tpl_herstel_stub', '2026-09-21', FORECAST_MONDAY),
      session('easy', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY),
      session('herstel2', 'tpl_herstel_stub', '2026-09-23', FORECAST_MONDAY),
      session('h1', 'tpl_long_run', '2026-09-24', FORECAST_MONDAY),
      session('herstel3', 'tpl_herstel_stub', '2026-09-25', FORECAST_MONDAY),
      session('herstel4', 'tpl_herstel_stub', '2026-09-26', FORECAST_MONDAY),
      session('h4', 'tpl_long_run', '2026-09-27', FORECAST_MONDAY),
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      week,
      templates,
      availability(),
      ASOF,
      overviews,
    );
    expect(proposal.changes.filter((c) => c.action === 'remove')).toEqual([]);
    expect(proposal.consequences).toMatch(/geen dag voor nog een krachttraining/);
  });

  it('allows swapping a modestly-relevant candidate once another active goal is under real pressure', () => {
    // Goal A (hiking, in its taper and so under pressure) has no link to Easy Run; goal B (running) has one of 15%.
    // The pressure of goal A raises the bar, and 15% still clears it.
    const overviews = [
      goalOverview({ goalId: 'gA', discipline: 'hiking', normalizedPct: 85, tapering: true }),
      goalOverview({ goalId: 'gB', discipline: 'running', normalizedPct: 15 }),
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      packedWeekWithFiller(),
      templates,
      availability(),
      ASOF,
      overviews,
    );
    const removed = proposal.changes.find((c) => c.action === 'remove');
    expect(removed?.plannedSessionId).toBe('easy');
    expect(removed?.reason).toMatch(/Goal Focus/);
  });

  // With a time budget for the day and pairing allowed, the missing session goes there directly, as an add without a
  // remove, and not through a swap.
  it('places the missing session by pairing it onto a day with budget room, instead of swapping', () => {
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      packedWeekWithFiller(),
      templates,
      // A Tuesday: Easy Run (30) + Lower A (75) = 105, within 110.
      availability({ dailyTimeBudget: { tue: { preferredMinutes: 90, softFlexMinutes: 20 } } }),
      ASOF,
      [],
    );
    expect(proposal.changes).toEqual([
      {
        action: 'add',
        newSessionDraft: { templateId: 'tpl_lower_a', scheduledDate: '2026-09-22', weekStartDate: FORECAST_MONDAY },
        reason: expect.stringContaining('toegevoegd'),
        generatedBy: ['engine/strengthScheduling.ts#computeStrengthPlacementPlan'],
        // Only information for the record: the other sessions on the same day as this placement.
        coPlacedWithSessionIds: ['easy'],
      },
    ]);
  });

  it('never touches an already-logged session as a swap candidate, even at zero relevance', () => {
    // The committed range starts on the Monday of the week of ASOF.
    const committedMonday = '2026-09-07';
    const sessions = [
      session('herstel', 'tpl_herstel_stub', '2026-09-07', committedMonday),
      session('easy', 'tpl_easy_run', '2026-09-08', committedMonday),
      session('easy2', 'tpl_easy_run', '2026-09-09', committedMonday),
      session('herstel2', 'tpl_herstel_stub', '2026-09-10', committedMonday),
      session('h2', 'tpl_long_run', '2026-09-11', committedMonday),
      session('h3', 'tpl_long_run', '2026-09-12', committedMonday),
      session('h4', 'tpl_long_run', '2026-09-13', committedMonday),
    ];
    const log: SessionLog = {
      id: 'log1',
      plannedSessionId: 'easy',
      templateId: 'tpl_easy_run',
      type: 'cardio',
      completedDate: '2026-09-08',
      completedAt: '2026-09-08T10:00:00.000Z',
      variant: 'full',
      durationMinutes: 30,
      source: 'manual',
    };
    // Nothing in the forecast can have a log, so this tests the same guard through the committed range.
    const proposal = computeStrengthPlacementPlanForCommittedRange(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      sessions,
      templates,
      availability(),
      [log],
      ASOF,
      [],
    );
    expect(proposal.changes.find((c) => c.action === 'remove' && c.plannedSessionId === 'easy')).toBeUndefined();
    // The twin without a log can still go, so 'easy' was skipped because it is logged and not because there was no
    // candidate.
    expect(proposal.changes.find((c) => c.action === 'remove' && c.plannedSessionId === 'easy2')).toBeDefined();
  });
});

// The committed range is the week of ASOF and the one after it.
const COMMITTED_MONDAY_1 = '2026-09-07';
const COMMITTED_MONDAY_2 = '2026-09-14';

describe('computeStrengthPlacementPlanForCommittedRange', () => {
  it('adds a missing on-strategy session into the committed range when explicitly requested', () => {
    const sessions = [
      session('s1', 'tpl_upper_a', COMMITTED_MONDAY_1, COMMITTED_MONDAY_1),
      session('s2', 'tpl_lower_a', '2026-09-09', COMMITTED_MONDAY_1),
    ];
    const proposal = computeStrengthPlacementPlanForCommittedRange(strategy(), sessions, templates, availability(), [], ASOF, []);
    const addItem = proposal.changes.find((c) => c.action === 'add' && c.newSessionDraft?.weekStartDate === COMMITTED_MONDAY_1);
    expect(addItem?.newSessionDraft?.templateId).toBe('tpl_upper_b');
    // The fixed sentence of a proposal, also in the second proposal of the wizard.
    expect(proposal.consequences).toContain('Eerst een voorstel, pas na Akkoord verandert er iets.');
  });

  it('removes an off-strategy committed-range session that has no log', () => {
    const leftover = session('leftover', 'tpl_lower_b', COMMITTED_MONDAY_2, COMMITTED_MONDAY_2);
    const proposal = computeStrengthPlacementPlanForCommittedRange(strategy(), [leftover], templates, availability(), [], ASOF, []);
    const removeItem = proposal.changes.find((c) => c.plannedSessionId === 'leftover');
    expect(removeItem?.action).toBe('remove');
  });

  it('never touches a committed-range session a SessionLog already references, even when it is off-strategy', () => {
    const logged = session('logged', 'tpl_lower_b', COMMITTED_MONDAY_1, COMMITTED_MONDAY_1);
    const log: SessionLog = {
      id: 'log1',
      plannedSessionId: 'logged',
      templateId: 'tpl_lower_b',
      type: 'strength',
      completedDate: COMMITTED_MONDAY_1,
      completedAt: '2026-09-07T10:00:00.000Z',
      variant: 'full',
      durationMinutes: 70,
      source: 'manual',
    };
    const proposal = computeStrengthPlacementPlanForCommittedRange(strategy(), [logged], templates, availability(), [log], ASOF, []);
    expect(proposal.changes.some((c) => c.plannedSessionId === 'logged')).toBe(false);
  });

  it('never produces changes outside the committed range', () => {
    const forecastLeftover = session('leftover', 'tpl_lower_b', FORECAST_MONDAY, FORECAST_MONDAY);
    const proposal = computeStrengthPlacementPlanForCommittedRange(strategy(), [forecastLeftover], templates, availability(), [], ASOF, []);
    expect(proposal.changes.some((c) => c.plannedSessionId === 'leftover')).toBe(false);
  });

  // A start on Wednesday leaves Upper A (Tuesday) in the past while Upper B stays on Friday. The missing Upper A must
  // not land after B.
  it('keeps Upper A before Upper B when the missing one is added mid-week, and never before today', () => {
    const week = [
      session('lower', 'tpl_lower_a', '2026-09-09', COMMITTED_MONDAY_1),
      session('easy', 'tpl_easy_run', '2026-09-10', COMMITTED_MONDAY_1),
      session('upperB', 'tpl_upper_b', '2026-09-11', COMMITTED_MONDAY_1),
      session('hill', 'tpl_hill', '2026-09-12', COMMITTED_MONDAY_1),
    ];
    // Sunday is the only free day left, so the search puts Upper A there.
    const proposal = computeStrengthPlacementPlanForCommittedRange(strategy(), week, templates, availability(), [], ASOF, []);
    const upperA = proposal.changes.find((c) => c.action === 'add' && c.newSessionDraft?.templateId === 'tpl_upper_a' && c.newSessionDraft.weekStartDate === COMMITTED_MONDAY_1)?.newSessionDraft?.scheduledDate;
    const upperB = finalDate(proposal.changes, week, 'upperB');
    // A reordered Upper B is moved and never removed, which would leave it in the week as "overgeslagen".
    expect(proposal.changes.some((c) => c.action === 'remove' && c.plannedSessionId === 'upperB')).toBe(false);
    expect(upperA).toBeDefined();
    expect(upperB).toBeDefined();
    expect(upperA! >= ASOF).toBe(true);
    expect(upperA! < upperB!).toBe(true);
  });

  it('widens the required gap around a session logged unusually heavy (RPE 9), sports-science review Fase 2', () => {
    // Tuesday.
    const hike = session('hike', 'tpl_long_run', '2026-09-08', COMMITTED_MONDAY_1);
    const heavyLog: SessionLog = {
      id: 'hikelog',
      plannedSessionId: 'hike',
      templateId: 'tpl_long_run',
      type: 'hiking',
      completedDate: '2026-09-08',
      completedAt: '2026-09-08T10:00:00.000Z',
      variant: 'full',
      durationMinutes: 180,
      rpe: 9,
      source: 'manual',
    };
    const proposal = computeStrengthPlacementPlanForCommittedRange(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      [hike],
      templates,
      availability(),
      [heavyLog],
      ASOF,
      [],
    );
    const addItem = proposal.changes.find((c) => c.action === 'add' && c.newSessionDraft?.weekStartDate === COMMITTED_MONDAY_1);
    expect(addItem?.newSessionDraft?.scheduledDate).toBeDefined();
    const chosen = addItem!.newSessionDraft!.scheduledDate;
    const daysFromHike = Math.abs(new Date(chosen).getTime() - new Date('2026-09-08').getTime()) / 86400000;
    // Thursday (2 days later) would pass the plain rule of 1 day; the wider gap after a log with RPE 9 pushes the
    // placement further.
    expect(daysFromHike).toBeGreaterThan(2);
  });
});

// The preview calls computeStrengthPlacementPlan with 6 arguments and the activation with 8. Both must reach the same
// placement for the same week.
describe('computeStrengthPlacementPlan — preview/activation parity (test A)', () => {
  it('produces identical placement whether called with the wizard-preview 6-arg shape or the activation 8-arg shape', () => {
    const budget = {
      mon: { preferredMinutes: 75, softFlexMinutes: 15 },
      tue: { preferredMinutes: 120, softFlexMinutes: 20 },
      wed: { preferredMinutes: 45, softFlexMinutes: 15 },
      thu: { preferredMinutes: 90, softFlexMinutes: 15 },
      fri: { preferredMinutes: 180, softFlexMinutes: 20 },
      sat: { preferredMinutes: 180, softFlexMinutes: 20 },
      sun: { preferredMinutes: 180, softFlexMinutes: 20 },
    };
    const sessions = [
      session('herstel', 'tpl_herstel', '2026-09-21', FORECAST_MONDAY),
      session('lowerA', 'tpl_lower_a', '2026-09-23', FORECAST_MONDAY),
      session('upperA', 'tpl_upper_a', '2026-09-24', FORECAST_MONDAY),
      session('upperB', 'tpl_upper_b', '2026-09-25', FORECAST_MONDAY),
      session('hill', 'tpl_hill', '2026-09-26', FORECAST_MONDAY),
      session('long', 'tpl_long_run', '2026-09-27', FORECAST_MONDAY),
    ];
    const availabilityWithBudget = availability({ dailyTimeBudget: budget });
    const strat = strategy({ sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'], sessionsPerWeek: 4 });

    // The shape of the preview leaves out program and sameDayPairingPreference.
    const previewShape = computeStrengthPlacementPlan(strat, sessions, templates, availabilityWithBudget, ASOF, []);
    // The shape of the activation passes them.
    const activationShape = computeStrengthPlacementPlan(strat, sessions, templates, availabilityWithBudget, ASOF, [], null, 'automatic');

    expect(activationShape.changes).toEqual(previewShape.changes);
    expect(activationShape.issue).toBe(previewShape.issue);
  });
});

// A split of 4 trainings on top of a week that already has heavy leg sessions on Wednesday, Saturday and Sunday.
// Tuesday is the only free day, next to Lower A on Wednesday. With only Lower B to place it would be forced there;
// moving the whole block along finds a better spread. This tests the outcome (Lower B is placed and the block is
// spread) and not one date, because the exact days depend on the cost search.
describe('computeStrengthPlacementPlan — 4x/week upper/lower stays placeable against a real weekly structure (test B)', () => {
  it('reflows the whole block so Lower B never has to force a 1-day leg-heavy cluster with Lower A', () => {
    const sessions = [
      session('herstel', 'tpl_herstel', '2026-09-21', FORECAST_MONDAY),
      session('lowerA', 'tpl_lower_a', '2026-09-23', FORECAST_MONDAY),
      session('upperA', 'tpl_upper_a', '2026-09-24', FORECAST_MONDAY),
      session('upperB', 'tpl_upper_b', '2026-09-25', FORECAST_MONDAY),
      session('hill', 'tpl_hill', '2026-09-26', FORECAST_MONDAY),
      session('long', 'tpl_long_run', '2026-09-27', FORECAST_MONDAY),
      // Tuesday is the only free day, 1 day from Lower A on Wednesday. Wednesday, Saturday and Sunday are heavy for
      // the legs.
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'], sessionsPerWeek: 4 }),
      sessions,
      templates,
      availability(),
      ASOF,
      // No active goals.
      [],
    );
    const addItem = proposal.changes.find((c) => c.action === 'add' && c.newSessionDraft?.templateId === 'tpl_lower_b');
    expect(addItem).toBeDefined();

    // Where Lower A and Lower B ended up (either may have moved): more than 1 day apart.
    const addedByTemplate = new Map(proposal.changes.filter((c) => c.action === 'add').map((c) => [c.newSessionDraft!.templateId, c.newSessionDraft!.scheduledDate]));
    const lowerADate = finalDate(proposal.changes, sessions, 'lowerA');
    const lowerBDate = addedByTemplate.get('tpl_lower_b')!;
    expect(lowerADate).toBeDefined();
    const daysApart = Math.abs(new Date(lowerADate!).getTime() - new Date(lowerBDate).getTime()) / 86400000;
    expect(daysApart).toBeGreaterThan(1);
  });

  // Easy Run (Tuesday, with a time budget) is next to Lower A on Wednesday, and pairing with it is the only valid day
  // for Lower B alone. Moving the whole block along costs less, and the engine has to choose that arrangement.
  it('picks the lower-cost complete strength reflow instead of forcing Lower B next to Lower A on the only free day', () => {
    const sessions = [
      session('herstel', 'tpl_herstel', '2026-09-21', FORECAST_MONDAY),
      session('easy', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY),
      session('lowerA', 'tpl_lower_a', '2026-09-23', FORECAST_MONDAY),
      session('upperA', 'tpl_upper_a', '2026-09-24', FORECAST_MONDAY),
      session('upperB', 'tpl_upper_b', '2026-09-25', FORECAST_MONDAY),
      session('hill', 'tpl_hill', '2026-09-26', FORECAST_MONDAY),
      session('long', 'tpl_long_run', '2026-09-27', FORECAST_MONDAY),
      // Only Tuesday has a time budget; every other day is taken by what is there. Wednesday, Saturday and Sunday are
      // heavy for the legs.
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'], sessionsPerWeek: 4 }),
      sessions,
      templates,
      availability({ dailyTimeBudget: { tue: { preferredMinutes: 120, softFlexMinutes: 18 } } }),
      ASOF,
      [],
    );

    const addedByTemplate = new Map(proposal.changes.filter((c) => c.action === 'add').map((c) => [c.newSessionDraft!.templateId, c.newSessionDraft!.scheduledDate]));
    const lowerBDate = addedByTemplate.get('tpl_lower_b');
    expect(lowerBDate).toBeDefined();
    // Never forced onto the day of Easy Run, next to Lower A.
    expect(lowerBDate).not.toBe('2026-09-22');

    // Easy Run itself is never removed, because a valid arrangement with it always exists.
    expect(proposal.changes.some((c) => c.action === 'remove' && c.plannedSessionId === 'easy')).toBe(false);

    const lowerADate = finalDate(proposal.changes, sessions, 'lowerA');
    expect(lowerADate).toBeDefined();
    const daysApart = Math.abs(new Date(lowerADate!).getTime() - new Date(lowerBDate!).getTime()) / 86400000;
    expect(daysApart).toBeGreaterThan(1);
  });
});

describe('the explanation of the proposal: layout and where the exercises come from', () => {
  it('a block of the wizard says Automatisch or Boven, onder, boven and does not name MacroFactor', () => {
    const sessions = [session('leftover', 'tpl_lower_b', FORECAST_MONDAY, FORECAST_MONDAY)];
    const auto = computeStrengthPlacementPlan(strategy({ splitType: 'auto', generated: true }), sessions, templates, availability(), ASOF, []);
    expect(auto.explanation).toBe(`Volgt je krachtblok: 3× per week · automatisch. ${EXERCISES_FROM_RULE}`);
    const ulu = computeStrengthPlacementPlan(strategy({ splitType: 'upper_lower_upper', generated: true }), sessions, templates, availability(), ASOF, []);
    expect(ulu.explanation).toContain('3× per week · upper, lower, upper.');
    expect(ulu.explanation).not.toContain('MacroFactor');
  });

  it('a block without generated keeps the old sentence', () => {
    const sessions = [session('leftover', 'tpl_lower_b', FORECAST_MONDAY, FORECAST_MONDAY)];
    const old = computeStrengthPlacementPlan(strategy(), sessions, templates, availability(), ASOF, []);
    expect(old.explanation).toBe(`Volgt je krachtblok: 3× per week · upper / lower. ${EXERCISES_FROM_MACROFACTOR}`);
    expect(splitLabel('auto')).toBe('Automatisch');
    expect(splitLabel('upper_lower_upper')).toBe('Upper, lower, upper');
    expect(splitLabel('Mijn eigen')).toBe('Mijn eigen');
  });
});

describe('mostTrainedFirst', () => {
  const light: SessionTemplate = { ...tplUpperA, id: 'light', baseStressProfile: { lowerBodyLoad: 'light', upperBodyLoad: 'moderate', impact: 'none', eccentricLoad: 'none', intensity: 'moderate' } };
  const whole: SessionTemplate = { ...light, id: 'whole', baseStressProfile: { lowerBodyLoad: 'heavy', upperBodyLoad: 'moderate', impact: 'none', eccentricLoad: 'none', intensity: 'high' } };
  const upper = (id: string): SessionTemplate => ({ ...light, id, baseStressProfile: { lowerBodyLoad: 'none', upperBodyLoad: 'heavy', impact: 'none', eccentricLoad: 'none', intensity: 'high' } });
  const legs: SessionTemplate = { ...light, id: 'legs', baseStressProfile: { lowerBodyLoad: 'heavy', upperBodyLoad: 'none', impact: 'none', eccentricLoad: 'none', intensity: 'high' } };
  const ids = (list: SessionTemplate[]) => list.map((t) => t.id);

  it('the whole body with heavy legs goes before the light one', () => expect(ids(mostTrainedFirst([light, whole], []))).toEqual(['whole', 'light']));
  it('legs first, then what the week lacks', () => expect(ids(mostTrainedFirst([upper('a'), legs, upper('b')], []))).toEqual(['legs', 'a', 'b']));
  it('a week that has its legs gets the upper body first', () => expect(ids(mostTrainedFirst([legs, upper('a')], [legs]))).toEqual(['a', 'legs']));
  it('keeps the order of the block when nothing differs', () => expect(ids(mostTrainedFirst([upper('a'), upper('b')], []))).toEqual(['a', 'b']));
});

describe('weeksToLookAt', () => {
  const planned = Array.from({ length: 14 }, (_, i) => addDays(FORECAST_MONDAY, 7 * i)).map((w, i) => session(`s${i}`, 'tpl_easy_run', w, w));
  it('spreads its weeks over the block and never takes one after the end', () => {
    const end = addDays(FORECAST_MONDAY, 7 * 12);
    const weeks = weeksToLookAt(planned, ASOF, end, 6);
    expect(weeks).toHaveLength(6);
    expect(weeks[0]).toBe(FORECAST_MONDAY);
    expect(weeks.every((w) => w < end)).toBe(true);
    expect(weeksToLookAt(planned, ASOF, end, 50)).toHaveLength(12);
  });
});

it('gives up no other training to put a second strength training on a day', () => {
  const light = (id: string): SessionTemplate => ({ ...tplUpperA, id, durationVariants: { full: 40 }, baseStressProfile: { lowerBodyLoad: 'light', impact: 'none', eccentricLoad: 'none', intensity: 'low' } });
  const pair = [light('a'), light('b')];
  const sessions = [session('run', 'tpl_easy_run', addDays(FORECAST_MONDAY, 1), FORECAST_MONDAY)];
  const strategy: StrengthProgramStrategy = { id: 's', source: 'manual', startDate: ASOF, sessionsPerWeek: 2, splitType: 'full_body', sessionTemplateIds: ['a', 'b'], status: 'active', createdAt: ASOF, updatedAt: ASOF };
  const time = availability({ allowedDays: ['tue'], dailyTimeBudget: { tue: { preferredMinutes: 90, softFlexMinutes: 15 } } });
  const { changes } = computeStrengthPlacementPlan(strategy, sessions, [...templates, ...pair], time, ASOF, []);
  expect(changes.map((c) => c.action)).toEqual(['add']);
});
