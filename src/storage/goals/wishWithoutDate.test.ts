// A wish, a goal without a date, does not steer the planning. The data is made up.
import { describe, expect, it } from 'vitest';
import type { TrainingGoal } from '../../models/goals';
import { mountainClosedLine, MOUNTAIN_CLOSED_LINE } from '../../engine/goals/blockGoalClosed';
import { activeDirection, planDirection } from '../../engine/goals/direction';
import { plansHikes } from '../../engine/forge/muscles/mountainMuscles';
import { closingEndDay } from '../../engine/planning/programLayout';
import { migrateGoalWithoutDate } from '../core/migrations';

const TODAY = '2026-12-14';
const goal = (over: Record<string, unknown> = {}): TrainingGoal =>
  ({ id: 'g', name: 'Doel', status: 'active', requirements: [], createdAt: '', updatedAt: '', ...over }) as unknown as TrainingGoal;
const wish = (over: Record<string, unknown> = {}) => goal({ id: 'w', name: 'Huttentocht', status: 'paused', kind: 'trek_hut', targetDate: undefined, ...over });
const race = (over: Record<string, unknown> = {}) => goal({ id: 'r', name: 'Tien kilometer', kind: 'run_race', targetDate: '2027-03-13', ...over });
const STEER = { goalWithoutDate: 'steer' as const };

describe('plansHikes', () => {
  it('a wish beside a running goal no longer puts Sunday on a mountain trek', () => {
    expect(plansHikes([wish(), race()], new Set())).toBe(false);
    expect(plansHikes([wish(), race()], new Set(), STEER)).toBe(true);
  });
  it('a wish with a date does count (then it is a planned goal)', () => {
    expect(plansHikes([wish({ targetDate: '2027-07-01' }), race()], new Set())).toBe(true);
  });
  it('a list with only a wish is without a goal: the plan stays as without a goal, until Akkoord', () => {
    expect(plansHikes([wish()], new Set())).toBe(plansHikes([], new Set()));
  });
});

describe('activeDirection', () => {
  it('only a wish: the direction applies, no goal', () => {
    expect(activeDirection({}, [wish()], new Set()).kind).toBe('direction');
    expect(activeDirection({}, [wish()], new Set(['w'])).kind).toBe('direction');
    expect(activeDirection(STEER, [wish()], new Set()).kind).toBe('goal');
  });
  it('a wish beside a goal with a date changes nothing', () => {
    expect(activeDirection({}, [wish(), race()], new Set())).toEqual({ kind: 'goal' });
  });
  it('a wish with a date is a goal', () => {
    expect(activeDirection({}, [wish({ targetDate: '2027-07-01' })], new Set()).kind).toBe('goal');
  });
  it('Fit blijven without a date stays the direction, also beside a wish', () => {
    const fit = goal({ id: 'f', status: 'paused', kind: 'fit', targetDate: undefined });
    expect(activeDirection({}, [fit, wish()], new Set())).toEqual({ kind: 'direction', id: 'maintain', chosen: true });
  });
});

describe('planDirection', () => {
  it('only a wish: the plan may go freely in waves (without goal), with Akkoord via wavesHeld', () => {
    expect(planDirection({}, [wish()], new Set(), TODAY, undefined)).toEqual({ free: true });
    const inOldBlocks = { phases: [{ id: 'base' }] } as never;
    expect(planDirection({}, [wish()], new Set(), TODAY, undefined, inOldBlocks)).toEqual({ free: false, held: true });
    expect(planDirection({ noGoalWaves: 'agreed' }, [wish()], new Set(), TODAY, undefined, inOldBlocks).free).toBe(true);
  });
  it('Stuurt je plan al is the old behaviour', () => {
    expect(planDirection(STEER, [wish()], new Set(), TODAY, undefined)).toEqual({ free: false });
  });
  it('setting a wish with a date gives the plan a goal again', () => {
    expect(planDirection({}, [wish({ status: 'active', targetDate: '2027-07-01' })], new Set(), TODAY, undefined)).toEqual({ free: false });
  });
});

describe('closingEndDay', () => {
  const closed = goal({ id: 'c', status: 'completed', kind: 'trek_hut', targetDate: '2026-11-20', closing: { outcome: 'done', next: 'stop', closedAt: '2026-11-30T08:00:00.000Z' } });
  it('a wish no longer keeps the plan open after a closing', () => {
    expect(closingEndDay([closed, wish()])).toBe(closingEndDay([closed]));
    expect(closingEndDay([closed, wish()])).toBeDefined();
    expect(closingEndDay([closed, wish()], STEER)).toBeUndefined();
  });
});

describe('mountainClosedLine', () => {
  const closed = goal({ id: 'c', status: 'completed', kind: 'trek_hut', targetDate: '2026-11-20', closing: { outcome: 'done', next: 'stop', closedAt: '2026-12-01T08:00:00.000Z' } });
  it('a wish does not stop the rule', () => {
    expect(mountainClosedLine({ aim: 'lopen_bergen', goals: [closed, wish()], today: TODAY })).toBe(MOUNTAIN_CLOSED_LINE);
    expect(mountainClosedLine({ aim: 'lopen_bergen', goals: [closed, wish()], today: TODAY, goalWithoutDate: 'steer' })).toBeUndefined();
  });
});

describe('migrateGoalWithoutDate', () => {
  it('only a known value stays; an old file without field imports as it was', () => {
    expect(migrateGoalWithoutDate(undefined)).toEqual({ skipped: 0 });
    expect(migrateGoalWithoutDate('wait')).toEqual({ value: 'wait', skipped: 0 });
    expect(migrateGoalWithoutDate('steer')).toEqual({ value: 'steer', skipped: 0 });
    expect(migrateGoalWithoutDate('onzin')).toEqual({ skipped: 1 });
  });
});
