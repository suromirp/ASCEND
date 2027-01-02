import { describe, expect, it } from 'vitest';
import type { RecentPlanChange } from '../../models/planChange';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import type { PlannedSession } from '../../models/training';
import { strongerGoalText } from '../../text/strongerGoal';
import { joinGoalAndBlock } from './goalBlockNotice';

const row = (id: string, date: string): PlannedSession => ({ id, templateId: 'tpl_x', scheduledDate: date, status: 'planned' } as unknown as PlannedSession);
const strategy = (id: string, status: string, sessionsPerWeek = 2): StrengthProgramStrategy => ({ id, status, sessionsPerWeek } as unknown as StrengthProgramStrategy);

const goal: RecentPlanChange = {
  id: 'change_goal', trigger: 'goal_created', title: 'Sterker worden: zo verandert je planning', lines: ['Rustige duurloop korter'], why: 'Je doel.',
  before: [row('a', '2027-01-05')], addedIds: ['new_goal_row'], written: [row('a', '2027-01-06'), row('new_goal_row', '2027-01-07')],
  goalsBefore: [], goalsAdded: ['goal_1'], settingsBefore: { noGoalWaves: undefined }, createdAt: '2027-01-04T08:00:00.000Z',
} as unknown as RecentPlanChange;
const block: RecentPlanChange = {
  id: 'change_block', trigger: 'strength_program_changed', title: 'Nieuw krachtblok', lines: ['Kracht op dinsdag'], summary: '3 trainingen veranderen',
  // The block moved row a again, removed the row the goal added and added one of its own.
  before: [row('a', '2027-01-06'), row('new_goal_row', '2027-01-07'), row('b', '2027-01-08')], addedIds: ['new_block_row'],
  written: [row('a', '2027-01-09'), row('b', '2027-01-10'), row('new_block_row', '2027-01-11')],
  blockUndo: { strategiesBefore: [strategy('old', 'active')], strategiesAfter: [strategy('old', 'completed'), strategy('new', 'active')], modelBefore: undefined, modelAfter: { strengthAim: 'kracht' } },
  createdAt: '2027-01-04T08:00:05.000Z',
} as unknown as RecentPlanChange;

describe('one notice for the goal and its strength block', () => {
  it('keeps the oldest form of every row, the newest written form, and everything the goal needs to go back', () => {
    const one = joinGoalAndBlock(goal, block, 'change_goal')!;
    expect(one.id).toBe('change_goal');
    expect(one.title).toBe(strongerGoalText.notice.title);
    expect(one.lines).toEqual(['Rustige duurloop korter', 'Nieuw krachtblok', 'Kracht op dinsdag']);
    expect(one.before).toEqual([row('a', '2027-01-05'), row('b', '2027-01-08')]);
    expect(one.addedIds).toEqual(['new_goal_row', 'new_block_row']);
    expect(one.written).toEqual([row('a', '2027-01-09'), row('b', '2027-01-10'), row('new_block_row', '2027-01-11')]);
    expect(one.goalsAdded).toEqual(['goal_1']);
    expect(one.settingsBefore).toEqual(goal.settingsBefore);
    expect(one.blockUndo).toEqual(block.blockUndo);
    expect(one.createdAt).toBe(block.createdAt);
  });

  it('a block the plan of the goal moved first goes back to how it was before the goal', () => {
    const moved = { ...goal, strategiesBefore: [strategy('old', 'active', 3), strategy('other', 'completed')] } as RecentPlanChange;
    const one = joinGoalAndBlock(moved, block, 'change_goal')!;
    expect(one.blockUndo!.strategiesBefore).toEqual([strategy('old', 'active', 3)]);
    expect(one.strategiesBefore).toEqual([strategy('other', 'completed')]);
  });

  it('stays two notices when they do not belong together', () => {
    expect(joinGoalAndBlock(null, block, 'change_goal')).toBeUndefined();
    expect(joinGoalAndBlock(goal, block, 'another_change')).toBeUndefined();
    expect(joinGoalAndBlock({ ...goal, failed: true } as RecentPlanChange, block, 'change_goal')).toBeUndefined();
    expect(joinGoalAndBlock({ ...goal, blockUndo: block.blockUndo } as RecentPlanChange, block, 'change_goal')).toBeUndefined();
    // The goal's own undo would put the strength settings back over those of the block.
    expect(joinGoalAndBlock({ ...goal, settingsBefore: { strengthModel: undefined } } as RecentPlanChange, block, 'change_goal')).toBeUndefined();
    const { blockUndo: _none, ...bare } = block;
    void _none;
    expect(joinGoalAndBlock(goal, bare as RecentPlanChange, 'change_goal')).toBeUndefined();
  });
});
