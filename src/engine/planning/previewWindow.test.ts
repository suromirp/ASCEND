import { describe, expect, it } from 'vitest';
import { planPass, previewPlanPass, type PlanPassContext } from './planPass';
import { raceBlocks } from '../running/raceBlock';
import { afterGoalWindows } from '../running/afterGoalWindows';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import type { PlannedSession } from '../../models/training';
import { addDays } from '../../utils/dates';

// Made-up weeks with a race on a Monday, four weeks ahead.
const { templates, program } = buildDefaultProgramData();
const MONDAY = '2026-10-19';
const TODAY = '2026-10-23';
const RACE = '2026-11-16';
const DAYS = ['tpl_easy_run', 'tpl_upper_a', 'tpl_lower_a', 'tpl_herstel', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run'];
const rows: PlannedSession[] = Array.from({ length: 7 }, (_, w) => addDays(MONDAY, 7 * w))
  .flatMap((monday) => DAYS.map((templateId, i) => ({ id: `${monday}-${i}`, templateId, scheduledDate: addDays(monday, i), weekStartDate: monday, status: 'planned' as const, order: i })));
const goals = [{
  id: 'race', name: 'Wedstrijd', status: 'active', targetDate: RACE, createdAt: '', updatedAt: '', priority: 'voortop',
  requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }],
}] as unknown as TrainingGoal[];
const context = (): PlanPassContext => {
  let n = 0;
  return { today: TODAY, logs: [], templates, program, blocks: raceBlocks(goals, 'gr5', '2027-08-01', TODAY), afterGoals: afterGoalWindows(goals, 'gr5', '2027-08-01', TODAY), restDay: 4, goalDay: '2027-08-01', newId: () => `new${++n}` };
};

describe('the preview of a proposal', () => {
  it('puts the leg day after a race where the next opening puts it, also when its window ends in that week', () => {
    const opening = planPass(rows, context()).sessions;
    const legs = (list: PlannedSession[]) => list.find((s) => s.id === `${RACE}-2`)!.scheduledDate;
    expect(legs(opening)).toBe('2026-11-18');
    expect(previewPlanPass(rows, { ...context(), until: addDays(TODAY, 28) })).toEqual(opening);
  });
});
