// When a week is full the placement swaps a training out for strength. It must respect the 48 hours between heavy
// days, and never take out a test or the run of today. A made-up week without a goal.
import { describe, it, expect } from 'vitest';
import { computeStrengthPlacementPlanForCommittedRange } from '../forge/program/strengthScheduling';
import { firstOpenDay } from '../forge/program/strengthProgram';
import { openWeeks } from '../week/floorWeeks';
import { mondayOfWeek } from '../../utils/dates';
import { applyPlanChangeItems } from './proposalEngine';
import { findHeavyConflicts } from './scheduler';
import { isTestOrRace } from './templateRoles';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import type { TrainingAvailability } from '../../models/goalEngineConfig';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';

const MONDAY = '2026-12-07';
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));

const availability: TrainingAvailability = { allowedDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], dailyTimeBudget: {}, longSessionDays: ['sun'], temporaryExceptions: [] };

const row = (id: string, templateId: string, scheduledDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MONDAY, status: 'planned', order: 0 });

const strategy = (ids: string[]): StrengthProgramStrategy => ({
  id: 'blok', source: 'macrofactor_workouts', startDate: MONDAY, sessionsPerWeek: ids.length, splitType: 'upper_lower', sessionTemplateIds: ids,
  status: 'active', createdAt: `${MONDAY}T00:00:00.000Z`, updatedAt: `${MONDAY}T00:00:00.000Z`,
});

const logOf = (plannedSessionId: string, templateId: string, date: string): SessionLog => ({
  id: `log_${plannedSessionId}`, plannedSessionId, templateId, type: 'strength', completedDate: date, completedAt: `${date}T08:00:00`, variant: 'full', durationMinutes: 60, rpe: 7, source: 'manual',
});

function weekAfter(sessions: PlannedSession[], asOf: string, logs: SessionLog[], ids: string[]) {
  const proposal = computeStrengthPlacementPlanForCommittedRange(strategy(ids), sessions, templates, availability, logs, asOf, [], null, undefined);
  const { sessions: after } = applyPlanChangeItems(proposal.changes, sessions);
  return { proposal, week: after.filter((s) => s.weekStartDate === MONDAY && s.status !== 'skipped') };
}

// Every strength training the proposal adds that stands too close to a heavy day, logged days included.
function addedStrengthClashes(before: PlannedSession[], week: PlannedSession[], logs: SessionLog[]): string[] {
  const added = week.filter((s) => !before.some((b) => b.id === s.id) && byId.get(s.templateId)?.type === 'strength');
  return added.flatMap((s) => findHeavyConflicts(s.id, byId.get(s.templateId)!, s.scheduledDate, week, byId, logs).map((c) => `${s.templateId} ${s.scheduledDate} tegen ${c.templateId} ${c.scheduledDate}`));
}

describe('swap fallback tests the 48 hours', () => {
  // Monday upper A, Tuesday easy, Wednesday lower A, Friday upper B, Saturday tempo and Sunday the long run. Today
  // is Wednesday.
  const week = [
    row('upA', 'tpl_upper_a', '2026-12-07'),
    row('easy', 'tpl_easy_run', '2026-12-08'),
    row('loA', 'tpl_lower_a', '2026-12-09'),
    row('upB', 'tpl_upper_b', '2026-12-11'),
    row('tempo', 'tpl_tempo_run', '2026-12-12'),
    row('long', 'tpl_long_run', '2026-12-13'),
  ];

  it('does not put Benen B on Saturday instead of Tempo, the day before the long endurance run', () => {
    const { week: after } = weekAfter(week, '2026-12-09', [], ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b']);
    expect(addedStrengthClashes(week, after, [])).toEqual([]);
    expect(after.some((s) => s.templateId === 'tpl_lower_b' && s.scheduledDate === '2026-12-12')).toBe(false);
  });

  it('never removes a TEST for a strength training', () => {
    const withTest = week.map((s) => (s.id === 'tempo' ? row('test', 'tpl_test_run', '2026-12-12') : s));
    const { proposal } = weekAfter(withTest, '2026-12-09', [], ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b']);
    const removed = proposal.changes.filter((c) => c.action === 'remove').map((c) => withTest.find((s) => s.id === c.plannedSessionId)!);
    expect(removed.filter((s) => isTestOrRace(byId.get(s.templateId)!))).toEqual([]);
  });

  it('never removes the endurance run of today', () => {
    // Sunday: only the long run is still open.
    const { proposal } = weekAfter(week, '2026-12-13', [], ['tpl_upper_a', 'tpl_lower_a', 'tpl_upper_b', 'tpl_lower_b']);
    expect(proposal.changes.some((c) => c.plannedSessionId === 'long')).toBe(false);
  });

  // Lower A of today is logged, and a new block starts.
  it('after Akkoord leaves no week that goes against the 48 hours', () => {
    const demo = [
      row('loA', 'tpl_lower_a', '2026-12-09'),
      row('easy', 'tpl_easy_run', '2026-12-10'),
      row('upB', 'tpl_upper_b', '2026-12-11'),
      row('hill', 'tpl_hill_intervals', '2026-12-12'),
      row('long', 'tpl_long_run', '2026-12-13'),
    ];
    const logs = [logOf('loA', 'tpl_lower_a', '2026-12-09')];
    const { week: after } = weekAfter(demo, '2026-12-09', logs, ['tpl_upper_a', 'tpl_lower_b', 'tpl_upper_b']);
    expect(addedStrengthClashes(demo, after, logs)).toEqual([]);
  });
});

describe('a week that holds only what matters most', () => {
  const ids = ['tpl_upper_a', 'tpl_lower_a'];
  const NEXT = '2026-12-14';
  const range = (sessions: PlannedSession[], floors?: ReadonlySet<string>) =>
    computeStrengthPlacementPlanForCommittedRange(strategy(ids), sessions, templates, availability, [], MONDAY, [], null, undefined, undefined, floors);
  const weeksOf = (proposal: ReturnType<typeof range>) => new Set(proposal.changes.map((c) => mondayOfWeek(c.newSessionDraft?.scheduledDate ?? c.toDate ?? c.fromDate!)));

  it('gets no strength back, and the next week still does', () => {
    const sessions = [row('easy', 'tpl_easy_run', '2026-12-08'), { ...row('easy2', 'tpl_easy_run', '2026-12-15'), weekStartDate: NEXT }];
    expect(weeksOf(range(sessions))).toEqual(new Set([MONDAY, NEXT]));
    const kept = range(sessions, new Set([MONDAY]));
    expect(weeksOf(kept)).toEqual(new Set([NEXT]));
    expect(kept.consequences).toContain('Ook volgende week verandert.');
    expect(openWeeks(new Set([MONDAY]), MONDAY)).toBe('next');
    expect(openWeeks(new Set([NEXT]), MONDAY)).toBe('this');
    expect(openWeeks(new Set(), MONDAY)).toBe('both');
  });

  it('a block that starts now then starts the week after', () => {
    expect(firstOpenDay('2026-12-09', new Set())).toBe('2026-12-09');
    expect(firstOpenDay('2026-12-09', new Set([MONDAY]))).toBe(NEXT);
  });
});
