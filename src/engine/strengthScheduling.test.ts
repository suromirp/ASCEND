import type { PlanChangeItem } from '../models/planChange';
import { describe, it, expect } from 'vitest';
import { computeStrengthPlacementPlan, computeStrengthPlacementPlanForCommittedRange, EXERCISES_FROM_MACROFACTOR, EXERCISES_FROM_RULE } from './strengthScheduling';
import { splitLabel } from '../utils/splitLabel';
import type { PlannedSession, SessionTemplate, SessionLog } from '../models/training';
import type { TrainingAvailability } from '../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../models/strengthProgram';
import type { TrainingGoal, GoalRequirement } from '../models/goals';
import type { GoalOverview } from './goalOverview';

const ASOF = '2026-09-09'; // Wednesday — forecast is week +2 onward: 2026-09-21 Monday and later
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
const tplEasyRun: SessionTemplate = { id: 'tpl_easy_run', name: 'Easy Run', type: 'cardio', durationVariants: { full: 30 }, baseStressProfile: { lowerBodyLoad: 'none', impact: 'light', eccentricLoad: 'none', intensity: 'low' } }; // like the real easy run: a hard run may not sit next to heavy legs (engine/scheduler.ts)
const tplHerstel: SessionTemplate = { id: 'tpl_herstel', name: 'Herstel', type: 'recovery', durationVariants: { full: 20 } };
const tplHill: SessionTemplate = { id: 'tpl_hill', name: 'Hill Intervals', type: 'hiking', durationVariants: { full: 60 }, baseStressProfile: { lowerBodyLoad: 'heavy', impact: 'moderate', eccentricLoad: 'moderate', intensity: 'high' } };
const templates = [tplUpperA, tplLowerA, tplUpperB, tplLowerB, tplLongRun, tplEasyRun, tplHerstel, tplHill];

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

// Where an existing session ends up: its move target, its own date when
// untouched, undefined when removed.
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
    // De vaste voorstelzin van de stemgids, met de knop die er staat (Akkoord).
    expect(proposal.consequences).toBe('Geldt vanaf over twee weken. Deze en volgende week blijven zoals ze zijn. Eerst een voorstel, pas na Akkoord verandert er iets.');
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
      availability({ allowedDays: ['tue', 'wed', 'thu', 'fri', 'sat', 'sun'] }), // Monday blocked
      ASOF,
      [],
    );
    const addItem = proposal.changes.find((c) => c.action === 'add');
    expect(addItem?.newSessionDraft?.scheduledDate).not.toBe(FORECAST_MONDAY);
  });

  it('never places a leg-heavy strength session within 48h of another leg-heavy session', () => {
    // A leg-heavy hike already sits on Tuesday/Wednesday; placing Lower A
    // must skip both the hike's day and the days within 48h of it.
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

  // Test D, sinds I-354 andersom: de ruil toetst de 48 uur net als elke andere dag. Een week vol lange duurlopen
  // laat geen dag over waar Benen A ver genoeg van een zware beendag staat, dus er komt geen ruil en het voorstel
  // zegt eerlijk dat er geen dag is (testrapport planning bij blokwissel, 10 december).
  it('swaps nothing in when every swap day would sit within 48 hours of a heavy leg day (I-354, test D)', () => {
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

  // Test E / F: hard capacity exhaustion is still a real, honestly-reported
  // outcome — just never driven by load overlap. A week with NO swappable
  // candidate at all (every existing session is a protected type) is
  // genuinely unplaceable, and the "geen vrije dag" note in the proposal
  // text may only appear in exactly this situation.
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

  // Backlog Nakijken: de zin zei "staat er al op elke dag een training", maar een week telt ook mee als er een dag
  // vrij is waar het niet mag. De telling en de zin, met vrije dagen die geen trainingsdag zijn.
  it('telt een week met vrije dagen die geen trainingsdag zijn, en de zin zegt dat', () => {
    const sessions = ['2026-09-21', '2026-09-22', '2026-09-23', '2026-09-24'].map((d, i) => session(`filler${i}`, 'tpl_herstel', d, FORECAST_MONDAY));
    const closed = computeStrengthPlacementPlan(strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }), sessions, templates, availability({ allowedDays: ['mon', 'tue', 'wed', 'thu'] }), ASOF, []);
    expect(closed.changes).toEqual([]);
    expect(closed.consequences).toBe('In 1 week is er geen dag voor nog een krachttraining: elke dag heeft al een training, is geen trainingsdag van je of ligt te dicht op een zware dag. Daar past hij alleen als je een andere training verplaatst of schrapt.');
    // Dezelfde week met vrijdag als trainingsdag: hij komt op vrijdag en de zin valt weg.
    const open = computeStrengthPlacementPlan(strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }), sessions, templates, availability({ allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri'] }), ASOF, []);
    expect(open.changes.find((c) => c.action === 'add')?.newSessionDraft?.scheduledDate).toBe('2026-09-25');
    expect(open.consequences).not.toMatch(/geen dag voor nog een krachttraining/);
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

  // The 48-hour rule is hard (CLAUDE.md): Monday and Wednesday are both
  // free but sit right next to Tuesday's leg-heavy long run, so Lower A
  // never lands on either of them.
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

  // Groep C, Fase 8 — several feasible week candidates; the cleanest wins
  // as `changes`, and the rejected ones come back in `alternatives` instead
  // of a hardcoded [] — never silently thrown away.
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

  // The only free day (Wednesday) sits between two leg-heavy long runs: it
  // is not a valid day at all anymore, not even as a compromise.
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

    // Simulate applying the first proposal: leftover skipped, new sessions added.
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

describe('computeStrengthPlacementPlan — goal-relevance-ranked swap fallback', () => {
  // A fully-booked week (the normal ASCEND state) with one cardio filler
  // (Easy Run) among otherwise leg-heavy long-run days — a genuine,
  // honestly-scoreable swap candidate distinct from recovery/hiking, which
  // are never candidates regardless of score.
  // Easy Run sits between two unrecognized-template stub days (never
  // candidates, never leg-heavy) so placing the missing (leg-heavy) Lower A
  // there never trips the unrelated 48h rule — the long-run days are kept
  // safely >1 day away.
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
    expect(removed?.plannedSessionId).toBe('easy'); // the only eligible (non-recovery, non-hiking) candidate
    expect(added?.newSessionDraft?.templateId).toBe('tpl_lower_a');
    expect(added?.newSessionDraft?.scheduledDate).toBe('2026-09-22');
  });

  // Production feedback (Fase 6 follow-up): hiking sessions used to be
  // hard-protected here regardless of relevance — "core to ASCEND's
  // mountain adventure identity". Now the same Goal Focus ranking used for
  // every other session type decides: a hiking session with no real
  // current goal link is just as swappable as an off-strategy cardio
  // filler, while one that genuinely serves an active goal stays protected
  // via its own high relevance score, not a type-based exemption.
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

  it('swaps out a hiking session with no active-goal link, just like any other zero-relevance candidate', () => {
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      packedWeekWithLoneHikingCandidate(),
      templates,
      availability(),
      ASOF,
      [],
    );
    const removed = proposal.changes.find((c) => c.action === 'remove');
    const added = proposal.changes.find((c) => c.action === 'add');
    expect(removed?.plannedSessionId).toBe('h1');
    expect(added?.newSessionDraft?.templateId).toBe('tpl_lower_a');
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

  it('never swaps out the one candidate with meaningful goal relevance when a lower-relevance candidate is available instead', () => {
    // A single active running goal — Easy Run genuinely serves it, so its
    // relevance is 100% (the only goal always gets the full share). The
    // week's long-run fillers don't serve a running goal at all (0%
    // relevance) and remain fully legitimate, lower-relevance swap
    // candidates — ranked ascending, the swap must give one of THOSE up,
    // never the 100%-relevant Easy Run. (Previously this fixture also
    // happened to pass with NO swap at all, but only because the old
    // hard leg-heavy rule accidentally blocked every long-run candidate
    // too — not because the algorithm was protecting Easy Run on purpose.)
    const overviews = [goalOverview({ goalId: 'g1', discipline: 'running', normalizedPct: 100 })];
    // Twee lange duurlopen met dagen ertussen: een ruil voor Benen A kan dan binnen de 48 uur (I-354).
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
    const removed = proposal.changes.find((c) => c.action === 'remove');
    expect(removed).toBeDefined();
    expect(removed?.plannedSessionId).not.toBe('easy');
    expect(proposal.changes.find((c) => c.action === 'add')).toBeDefined();
  });

  it('allows swapping a modestly-relevant candidate once another active goal is under real pressure', () => {
    // Goal A (hiking, tapering — under pressure) has no link to the Easy
    // Run candidate at all; Goal B (running, calm) does, at a modest 15%
    // share. Goal A being under pressure raises the bar enough for Goal
    // B's own 15% to still clear it.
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

  // Time-budget scheduling redesign (Fase 3): once a real DailyTimeBudget is
  // configured for the day and pairing is allowed, the missing session
  // should land there directly (an 'add' alongside the existing session,
  // no 'remove') rather than falling through to the swap fallback — the
  // concrete bug this redesign exists to fix ("Lower B has nowhere to go").
  it('places the missing session by pairing it onto a day with budget room, instead of swapping', () => {
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_lower_a'], sessionsPerWeek: 1 }),
      packedWeekWithFiller(),
      templates,
      availability({ dailyTimeBudget: { tue: { preferredMinutes: 90, softFlexMinutes: 20 } } }), // 2026-09-22 is a Tuesday; Easy Run (30) + Lower A (75) = 105 <= 110
      ASOF,
      [],
    );
    expect(proposal.changes).toEqual([
      {
        action: 'add',
        newSessionDraft: { templateId: 'tpl_lower_a', scheduledDate: '2026-09-22', weekStartDate: FORECAST_MONDAY },
        reason: expect.stringContaining('toegevoegd'),
        generatedBy: ['engine/strengthScheduling.ts#computeStrengthPlacementPlan'],
        // Groep C, Fase 8 — puur informatief audit-veld: welke andere
        // sessie(s) dezelfde dag delen met deze PAIR-plaatsing.
        coPlacedWithSessionIds: ['easy'],
      },
    ]);
  });

  it('never touches an already-logged session as a swap candidate, even at zero relevance', () => {
    // ASOF = 2026-09-09 (Wednesday) — committed range starts 2026-09-07.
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
    // computeStrengthPlacementPlan itself never receives sessionLogs (the
    // forecast range has none by definition), so this exercises the same
    // guard through computeStrengthPlacementPlanForCommittedRange instead,
    // which does — a forecast-only equivalent isn't meaningfully
    // constructible since nothing in the forecast range can be logged yet.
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
    // The unlogged twin is still fair game — proves 'easy' was skipped
    // specifically because it's logged, not because no candidate existed.
    expect(proposal.changes.find((c) => c.action === 'remove' && c.plannedSessionId === 'easy2')).toBeDefined();
  });
});

// ASOF = 2026-09-09 (Wednesday) — committed range is the Monday of that
// week (2026-09-07) and the following Monday (2026-09-14).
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
    // De vaste voorstelzin van de stemgids, ook in het tweede voorstel van de wizard (knop Akkoord).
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

  // Production feedback: "waarom plant hij upper b voor a?" A clean start on
  // Wednesday leaves Upper A (Tuesday) behind in the past, Upper B stays on
  // Friday, and the missing Upper A used to land on Sunday, after B.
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
    // A reordered Upper B is moved, never removed (which would leave it
    // behind in the week as "overgeslagen").
    expect(proposal.changes.some((c) => c.action === 'remove' && c.plannedSessionId === 'upperB')).toBe(false);
    expect(upperA).toBeDefined();
    expect(upperB).toBeDefined();
    expect(upperA! >= ASOF).toBe(true);
    expect(upperA! < upperB!).toBe(true);
  });

  it('widens the required gap around a session logged unusually heavy (RPE 9), sports-science review Fase 2', () => {
    const hike = session('hike', 'tpl_long_run', '2026-09-08', COMMITTED_MONDAY_1); // Tuesday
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
    // Thursday (2 days out) would pass the plain 1-day rule — the widened
    // gap from the heavy RPE 9 log must push placement further out than that.
    expect(daysFromHike).toBeGreaterThan(2);
  });
});

// Test A — components/forge/KrachtblokSheet.tsx (de dagen) calls
// computeStrengthPlacementPlan with only 6 args (program/
// sameDayPairingPreference default to undefined); AppDataContext.tsx#
// activateStrengthProgram calls it with the full 8-arg shape. Both must
// reach the same placement decision for the same effective week — this was
// investigated as "Bug A" and disproven for a realistic budget, but never
// had a permanent regression test pinning it down.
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

    // Preview shape — omits program/sameDayPairingPreference (both undefined).
    const previewShape = computeStrengthPlacementPlan(strat, sessions, templates, availabilityWithBudget, ASOF, []);
    // Activation shape — passes them explicitly.
    const activationShape = computeStrengthPlacementPlan(strat, sessions, templates, availabilityWithBudget, ASOF, [], null, 'automatic');

    expect(activationShape.changes).toEqual(previewShape.changes);
    expect(activationShape.issue).toBe(previewShape.issue);
  });
});

// Test B — the reported production scenario: a 4x/week upper/lower split
// activated on top of a week whose non-strength structure already occupies
// Wed/Sat/Sun with leg-heavy sessions (exactly ASCEND's real weekly
// template — data/defaultProgram.ts). Under the old hard 48h rule, Tuesday
// (the only remaining free day) sits 1 day from Wednesday's Lower A and
// would have been hard-rejected, making Lower B "impossible" regardless of
// active goals — the bug an earlier fix addressed. Lower B must stay
// placeable.
//
// STRENGTH BLOCK REFLOW (weekReconciliation.ts#ReconciliationTarget.reflowOnChange)
// goes one step further: with only Lower B in toPlace, Tuesday is the ONLY
// hard-valid day, so it gets forced there directly next to Wednesday's
// Lower A — placeable, but a real 1-day leg-heavy cluster (a second
// production report, confirmed via direct cost trace: totalCost 1.0 vs a
// reflow of the whole block finding 0.6 by also moving Upper A/Lower A).
// Reflow pulls Lower A/Upper A/Upper B into the same batch and finds that
// better arrangement instead — this test now asserts the qualitative
// outcome (Lower B stays placeable, AND the block ends up genuinely
// spread out) rather than one specific date, since which exact days the
// optimizer picks is an implementation detail of its cost search.
describe('computeStrengthPlacementPlan — 4x/week upper/lower stays placeable against a real weekly structure (test B)', () => {
  it('reflows the whole block so Lower B never has to force a 1-day leg-heavy cluster with Lower A', () => {
    const sessions = [
      session('herstel', 'tpl_herstel', '2026-09-21', FORECAST_MONDAY), // Monday, recovery
      session('lowerA', 'tpl_lower_a', '2026-09-23', FORECAST_MONDAY), // Wednesday, leg-heavy
      session('upperA', 'tpl_upper_a', '2026-09-24', FORECAST_MONDAY), // Thursday
      session('upperB', 'tpl_upper_b', '2026-09-25', FORECAST_MONDAY), // Friday
      session('hill', 'tpl_hill', '2026-09-26', FORECAST_MONDAY), // Saturday, leg-heavy
      session('long', 'tpl_long_run', '2026-09-27', FORECAST_MONDAY), // Sunday, leg-heavy
      // Tuesday (2026-09-22) is the only free day — 1 day from Wednesday's Lower A.
    ];
    const proposal = computeStrengthPlacementPlan(
      strategy({ sessionTemplateIds: ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b'], sessionsPerWeek: 4 }),
      sessions,
      templates,
      availability(),
      ASOF,
      [], // no active goals — matches the user's reported "geen doelen actief" scenario exactly
    );
    const addItem = proposal.changes.find((c) => c.action === 'add' && c.newSessionDraft?.templateId === 'tpl_lower_b');
    expect(addItem).toBeDefined();

    // Reconstruct where Lower A and Lower B actually ended up (either may
    // have moved during the reflow) and assert they landed more than 1 day
    // apart — the whole point of giving the optimizer the rest of the
    // block to work with.
    const addedByTemplate = new Map(proposal.changes.filter((c) => c.action === 'add').map((c) => [c.newSessionDraft!.templateId, c.newSessionDraft!.scheduledDate]));
    const lowerADate = finalDate(proposal.changes, sessions, 'lowerA');
    const lowerBDate = addedByTemplate.get('tpl_lower_b')!;
    expect(lowerADate).toBeDefined();
    const daysApart = Math.abs(new Date(lowerADate!).getTime() - new Date(lowerBDate).getTime()) / 86400000;
    expect(daysApart).toBeGreaterThan(1);
  });

  // Direct regression for the reported bug: Easy Run (Tue, budget 120min)
  // sat right next to Wednesday's Lower A, and activating a 4x split added
  // ONLY Lower B to toPlace — the only hard-valid day left was Tuesday
  // (paired with Easy Run), forcing Lower B directly next to Lower A
  // (totalCost 1.0, confirmed by direct trace). A joint reflow of Lower A/
  // Lower B/Upper A/Upper B finds totalCost 0.6 by also moving Upper A and
  // Lower A — this asserts the engine actually PICKS that lower-cost
  // complete strength arrangement, not just that a better one theoretically
  // exists somewhere in the search space.
  it('picks the lower-cost complete strength reflow instead of forcing Lower B next to Lower A on the only free day', () => {
    const sessions = [
      session('herstel', 'tpl_herstel', '2026-09-21', FORECAST_MONDAY), // Monday, recovery
      session('easy', 'tpl_easy_run', '2026-09-22', FORECAST_MONDAY), // Tuesday
      session('lowerA', 'tpl_lower_a', '2026-09-23', FORECAST_MONDAY), // Wednesday, leg-heavy
      session('upperA', 'tpl_upper_a', '2026-09-24', FORECAST_MONDAY), // Thursday
      session('upperB', 'tpl_upper_b', '2026-09-25', FORECAST_MONDAY), // Friday
      session('hill', 'tpl_hill', '2026-09-26', FORECAST_MONDAY), // Saturday, leg-heavy
      session('long', 'tpl_long_run', '2026-09-27', FORECAST_MONDAY), // Sunday, leg-heavy
      // Only Tuesday has a configured daily time budget — every other day
      // is hard-occupied by whatever already sits there.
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
    expect(lowerBDate).not.toBe('2026-09-22'); // never forced directly onto Easy Run's day next to Lower A

    // Easy Run itself must never be evicted — a hard-valid co-placement
    // (or, via reflow, a hard-valid arrangement elsewhere) always exists.
    expect(proposal.changes.some((c) => c.action === 'remove' && c.plannedSessionId === 'easy')).toBe(false);

    const lowerADate = finalDate(proposal.changes, sessions, 'lowerA');
    expect(lowerADate).toBeDefined();
    const daysApart = Math.abs(new Date(lowerADate!).getTime() - new Date(lowerBDate!).getTime()) / 86400000;
    expect(daysApart).toBeGreaterThan(1);
  });
});

describe('de uitleg van het voorstel: opzet en waar de oefeningen vandaan komen', () => {
  it('een blok van de wizard zegt Automatisch of Boven, onder, boven en noemt MacroFactor niet', () => {
    const sessions = [session('leftover', 'tpl_lower_b', FORECAST_MONDAY, FORECAST_MONDAY)];
    const auto = computeStrengthPlacementPlan(strategy({ splitType: 'auto', generated: true }), sessions, templates, availability(), ASOF, []);
    expect(auto.explanation).toBe(`Volgt je krachtblok: 3× per week · automatisch. ${EXERCISES_FROM_RULE}`);
    const ulu = computeStrengthPlacementPlan(strategy({ splitType: 'upper_lower_upper', generated: true }), sessions, templates, availability(), ASOF, []);
    expect(ulu.explanation).toContain('3× per week · bovenlichaam, benen, bovenlichaam.');
    expect(ulu.explanation).not.toContain('MacroFactor');
  });

  it('een blok zonder generated houdt de oude zin', () => {
    const sessions = [session('leftover', 'tpl_lower_b', FORECAST_MONDAY, FORECAST_MONDAY)];
    const old = computeStrengthPlacementPlan(strategy(), sessions, templates, availability(), ASOF, []);
    expect(old.explanation).toBe(`Volgt je krachtblok: 3× per week · bovenlichaam en benen. ${EXERCISES_FROM_MACROFACTOR}`);
    expect(splitLabel('auto')).toBe('Automatisch');
    expect(splitLabel('upper_lower_upper')).toBe('Bovenlichaam, benen, bovenlichaam');
    expect(splitLabel('Mijn eigen')).toBe('Mijn eigen');
  });
});
