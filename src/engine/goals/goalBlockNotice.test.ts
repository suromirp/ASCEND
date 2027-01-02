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
    expect(one.blockUndo).toEqual({ ...block.blockUndo, joined: { id: 'change_block', trigger: 'strength_program_changed', title: 'Nieuw krachtblok', lines: ['Kracht op dinsdag'] } });
    // Both moved trainings, so one line says both.
    expect(one.summary).toBe(strongerGoalText.notice.both);
    expect(one.why).toBe(strongerGoalText.notice.why);
    expect(one.createdAt).toBe(block.createdAt);
  });

  it('a block the plan of the goal moved first goes back to how it was before the goal', () => {
    const moved = { ...goal, strategiesBefore: [strategy('old', 'active', 3), strategy('other', 'completed')] } as RecentPlanChange;
    const one = joinGoalAndBlock(moved, block, 'change_goal')!;
    expect(one.blockUndo!.strategiesBefore).toEqual([strategy('old', 'active', 3)]);
    expect(one.strategiesBefore).toEqual([strategy('other', 'completed')]);
  });

  it('never says the planning stayed the same when one of the two moved trainings', () => {
    const still = { ...block, before: [], addedIds: [], written: [], summary: 'Je planning verandert niet' } as RecentPlanChange;
    // Only the goal moved trainings: its own line stands, or none.
    expect(joinGoalAndBlock({ ...goal, summary: '18 trainingen anders' } as RecentPlanChange, still, 'change_goal')!.summary).toBe('18 trainingen anders');
    expect(joinGoalAndBlock(goal, still, 'change_goal')!.summary).toBe(goal.lines.length === 1 ? goal.lines[0] : strongerGoalText.notice.changed(goal.lines.length));
    // Neither moved a training: the notice says so, and never counts its lines as trainings.
    const nothing = { ...goal, lines: ['Je planning hoefde niet te veranderen.'], before: [], addedIds: [], written: [] } as RecentPlanChange;
    expect(joinGoalAndBlock(nothing, still, 'change_goal')!.summary).toBe('Je planning hoefde niet te veranderen.');
    expect(joinGoalAndBlock({ ...nothing, lines: ['11 trainingen korter'] } as RecentPlanChange, still, 'change_goal')!.summary).toBe('11 trainingen korter');
    // Only the block moved trainings: the goal's line that nothing moved is left out.
    const same = { ...goal, lines: ['Je planning hoefde niet te veranderen.'], before: [], addedIds: [], written: [] } as RecentPlanChange;
    const one = joinGoalAndBlock(same, block, 'change_goal')!;
    expect(one.lines).toEqual(['Nieuw krachtblok', 'Kracht op dinsdag']);
    expect(one.summary).toBe('3 trainingen veranderen');
  });

  it('says what undo does to a goal that was there already', () => {
    const edited = { ...goal, goalsAdded: [], goalsBefore: [{ id: 'goal_1' }] } as unknown as RecentPlanChange;
    expect(joinGoalAndBlock(edited, block, 'change_goal')!.why).toBe(strongerGoalText.notice.whyChanged);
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
