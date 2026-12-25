import { describe, it, expect } from 'vitest';
import { planPass, type PlanPassContext } from './planPass';
import { raceBlocks } from '../running/raceBlock';
import { afterGoalWindows } from '../running/afterGoalWindows';
import { lockLevel } from '../week/weekValidator';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';

// The planning run is one fixed order, first the race block and then the week check, and reads the label of the
// goal. Made-up weeks.
const { templates } = buildDefaultProgramData();
const TODAY = '2026-10-19';
const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const week = (monday: string): PlannedSession[] => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned', order: i }));
const sessions = [...week('2026-10-19'), ...week('2026-10-26'), ...week('2026-11-02')];

const race = (priority: TrainingGoal['priority'], chosen = priority === 'verkenning'): TrainingGoal => ({
  id: 'race', name: 'Wedstrijd', status: 'active', targetDate: '2026-10-24', createdAt: '', updatedAt: '', priority, ...(chosen ? { priorityChosen: true } : {}),
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
}) as TrainingGoal;

let n = 0;
const ctxFor = (priority: TrainingGoal['priority']): PlanPassContext => ({
  today: TODAY, logs: [], templates, program: null, blocks: raceBlocks([race(priority)], 'gr5', '2027-08-01', TODAY), restDay: 4,
  goalDay: '2027-08-01', newId: () => `new${++n}`,
});
const byTemplate = (list: PlannedSession[], date: string) => list.filter((s) => s.scheduledDate === date).map((s) => s.templateId);

describe('the planning run with the label of a race', () => {
  it('Voortop: the race on its day, and the heavy leg day within the recovery of 4 days moves or gets shorter, reported', () => {
    const result = planPass(sessions, ctxFor('voortop'));
    expect(byTemplate(result.sessions, '2026-10-24')).toEqual(['tpl_race']);
    const lower = result.sessions.find((s) => s.id === '2026-10-26-2')!;
    const short = templates.find((t) => t.id === 'tpl_lower_a')!.durationVariants.short;
    // Day 4 after the race is a Wednesday: no full training on that day.
    expect(lower.scheduledDate !== '2026-10-28' || lower.plannedMinutes === short).toBe(true);
    expect(result.repairs.some((r) => r.rule === 'AFTER-GOAL' && r.sessionId === lower.id)).toBe(true);
  });

  it('Voortop: a second run over the result changes nothing more', () => {
    const first = planPass(sessions, ctxFor('voortop'));
    const second = planPass(first.sessions, ctxFor('voortop'));
    expect(second.repairs).toEqual([]);
    expect(JSON.stringify(second.sessions)).toBe(JSON.stringify(first.sessions));
  });

  it('Verkenning: the race sits on its day as an anchor, the rest of the week stays as it was except the recovery after it', () => {
    const result = planPass(sessions, ctxFor('verkenning'));
    const placed = result.sessions.find((s) => s.templateId === 'tpl_race')!;
    expect(placed.scheduledDate).toBe('2026-10-24');
    expect(lockLevel(placed, new Set(), TODAY)).toBe(2);
    // No taper: the days before the race are not made shorter.
    for (const s of result.sessions.filter((x) => x.scheduledDate >= '2026-10-19' && x.scheduledDate < '2026-10-24')) expect(s.plannedMinutes).toBeUndefined();
    // The recovery after a 10 km (4 days) also holds for the lowest label.
    expect(result.repairs.some((r) => r.rule === 'AFTER-GOAL')).toBe(true);
    expect(planPass(result.sessions, ctxFor('verkenning')).repairs).toEqual([]);
  });

  it('a Verkenning you did not choose yourself (from the old "alleen volgen") gets no anchor, no block and no recovery', () => {
    const goals = [race('verkenning', false)];
    expect(raceBlocks(goals, 'gr5', '2027-08-01', TODAY)).toEqual([]);
    expect(afterGoalWindows(goals, 'gr5', '2027-08-01', TODAY)).toEqual([]);
    const result = planPass(sessions, { ...ctxFor('voortop'), blocks: [], afterGoals: [] });
    expect(result.sessions.some((s) => s.templateId === 'tpl_race')).toBe(false);
    // The same label, but chosen by you: then there is a block, without training, and recovery.
    expect(raceBlocks([race('verkenning', true)], 'gr5', '2027-08-01', TODAY)).toHaveLength(1);
    expect(afterGoalWindows([race('verkenning', true)], 'gr5', '2027-08-01', TODAY)).toEqual([{ date: '2026-10-24', days: 4 }]);
  });

  it('recovery continues when the block is gone: on day 2 after the race', () => {
    const today = '2026-10-26';
    const goals = [race('voortop')];
    // The race has passed, so the block is gone while the recovery is still there.
    expect(raceBlocks(goals, 'gr5', '2027-08-01', today)).toEqual([]);
    const windows = afterGoalWindows(goals, 'gr5', '2027-08-01', today);
    expect(windows).toEqual([{ date: '2026-10-24', days: 4 }]);
    expect(afterGoalWindows(goals, 'gr5', '2027-08-01', '2026-10-28')).toHaveLength(1);
    expect(afterGoalWindows(goals, 'gr5', '2027-08-01', '2026-10-29')).toEqual([]);
    expect(afterGoalWindows(goals, 'gr5', '2027-08-01', '2026-11-01')).toEqual([]);
    const result = planPass(sessions, { ...ctxFor('voortop'), today, blocks: [], afterGoals: windows });
    expect(result.repairs.some((r) => r.rule === 'AFTER-GOAL' && r.sessionId === '2026-10-26-2')).toBe(true);
    // Without the recovery windows the leg day stays where it was.
    const without = planPass(sessions, { ...ctxFor('voortop'), today, blocks: [], afterGoals: [] });
    expect(without.repairs.some((r) => r.rule === 'AFTER-GOAL')).toBe(false);
  });

  it('Voortop has a taper and Verkenning does not: Upper A on Tuesday before the race', () => {
    const leadUp = planPass(sessions, ctxFor('voortop')).sessions.find((s) => s.id === '2026-10-19-1')!;
    const exploring = planPass(sessions, ctxFor('verkenning')).sessions.find((s) => s.id === '2026-10-19-1')!;
    expect(leadUp.plannedMinutes).toBe(templates.find((t) => t.id === 'tpl_upper_a')!.durationVariants.short);
    expect(exploring.plannedMinutes).toBeUndefined();
  });
});
