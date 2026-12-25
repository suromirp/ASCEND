import { describe, it, expect } from 'vitest';
import { planPass } from '../planning/planPass';
import { afterGoalWindows } from './afterGoalWindows';
import { isHardRun } from '../planning/scheduler';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { GoalClosing, TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';

// Closing sets a sub goal to completed; its recovery (rule AFTER-GOAL) must stay when replanning after
// Akkoord. Made up: a 10 km Voortop on a Saturday, a half marathon later, closed on the Sunday; hill intervals
// on the Tuesday after.
const { templates } = buildDefaultProgramData();
const RACE = '2026-10-24';
const TODAY = '2026-10-25';
const MAIN = 'hm';
const DAYS = ['tpl_easy_run', 'tpl_hill_intervals', 'tpl_upper_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_easy_run', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const sessions = [...week('2026-10-26'), ...week('2026-11-02')];

const closing = (outcome: GoalClosing['outcome']): GoalClosing => ({ outcome, next: 'onward', closedAt: `${TODAY}T09:00:00.000Z` });
const subGoal = (patch: Partial<TrainingGoal>): TrainingGoal => ({
  id: 'tien', name: 'Je 10 km', status: 'active', targetDate: RACE, createdAt: '', updatedAt: '', priority: 'voortop', kind: 'run_race',
  details: { distanceKm: 10 },
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
  ...patch,
}) as TrainingGoal;
const mainGoal = { id: MAIN, name: 'Halve marathon', status: 'active', targetDate: '2027-04-10', createdAt: '', updatedAt: '', priority: 'top', kind: 'run_race', details: { distanceKm: 21.1 }, requirements: [] } as unknown as TrainingGoal;
const windows = (g: TrainingGoal) => afterGoalWindows([g, mainGoal], MAIN, '2027-04-10', TODAY);
const byId = new Map(templates.map((t) => [t.id, t]));
const hardIn = (list: PlannedSession[], from: string, days: number) =>
  list.filter((s) => s.scheduledDate > from && s.scheduledDate <= addDays(from, days) && isHardRun(byId.get(s.templateId)!) && !s.plannedMinutes);

describe('the recovery after a closed interim goal', () => {
  it('an open (waiting) and a closed interim goal give the same window', () => {
    const open = windows(subGoal({}));
    expect(open).toHaveLength(1);
    expect(windows(subGoal({ status: 'completed', closing: closing('done') }))).toEqual(open);
    expect(windows(subGoal({ status: 'completed', closing: closing('cut_short') }))).toEqual(open);
  });

  it('Niet gestart, a broken closing or an archived goal give no window', () => {
    expect(windows(subGoal({ status: 'completed', closing: closing('not_started') }))).toEqual([]);
    expect(windows(subGoal({ status: 'completed', closing: { outcome: 'raar' } as unknown as GoalClosing }))).toEqual([]);
    expect(windows(subGoal({ status: 'completed' }))).toEqual([]);
    expect(windows(subGoal({ status: 'archived', closing: closing('done') }))).toEqual([]);
  });

  it('closed and replanned: no hard run full in the window, the Tuesday is repaired', () => {
    const afterGoals = windows(subGoal({ status: 'completed', closing: closing('done') }));
    const [w] = afterGoals;
    expect(hardIn(sessions, w.date, w.days).length).toBeGreaterThan(0);
    let n = 0;
    const result = planPass(sessions, { today: TODAY, logs: [], templates, program: null, blocks: [], afterGoals, restDay: 4, goalDay: '2027-04-10', newId: () => `new${++n}` });
    expect(hardIn(result.sessions, w.date, w.days)).toEqual([]);
    expect(result.repairs.some((r) => r.rule === 'AFTER-GOAL' && r.sessionId === '2026-10-26-1')).toBe(true);
  });
});
