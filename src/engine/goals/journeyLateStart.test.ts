// The Reisplanner with a late start, tasks that build on each other, and the tasks for huts, a tent or both.
import { describe, it, expect } from 'vitest';
import { JOURNEY_TASKS, type JourneyTask } from '../../data/journeyTasks';
import { journeyTimeline, markDone, pickJourneyTask, tasksForShelter } from './journey';

const t = (id: string, window: [number, number], extra: Partial<JourneyTask> = {}): JourneyTask => ({ id, title: id, why: '', window, ...extra });

describe('a late start: tasks whose time has passed', () => {
  // 17 weeks apart, both on a Monday.
  const GOAL = '2027-03-15';
  const TODAY = '2026-11-16';

  it('stand together at the top under Nu regelen, not under months that are already past', () => {
    const groups = journeyTimeline(tasksForShelter(JOURNEY_TASKS, 'tent'), undefined, TODAY, GOAL);
    expect(groups[0].catchUp).toBe(true);
    // No month before this one, apart from the group Nu regelen.
    for (const g of groups.slice(1)) expect(g.month >= '2026-11-01').toBe(true);
    // Everything in Nu regelen is open and over, and no task that is over stands under a month.
    for (const row of groups[0].tasks) expect(row.status).toBe('lapsed');
    for (const g of groups.slice(1)) for (const row of g.tasks) expect(row.status).not.toBe('lapsed');
    // In the order in which they build on each other: choosing before buying.
    const ids = groups[0].tasks.map((r) => r.task.id);
    expect(ids.indexOf('grote-drie-kiezen')).toBeLessThan(ids.indexOf('grote-drie-kopen'));
  });

  it('a start in March does not begin with tasks of July last year', () => {
    const groups = journeyTimeline(tasksForShelter(JOURNEY_TASKS, 'tent'), undefined, '2027-03-01', '2027-08-01');
    const firstMonth = groups.find((g) => !g.catchUp)!.month;
    expect(firstMonth >= '2027-03-01').toBe(true);
    expect(groups.some((g) => g.month.startsWith('2026-07'))).toBe(false);
  });

  it('a done task from a past month stays under its month, not at Nu regelen', () => {
    const state = markDone(undefined, 'verzekering', '2026-11-16');
    const groups = journeyTimeline(tasksForShelter(JOURNEY_TASKS, 'tent'), state, TODAY, GOAL);
    expect(groups[0].tasks.some((r) => r.task.id === 'verzekering')).toBe(false);
  });

  it('without past tasks there is no group Nu regelen', () => {
    const groups = journeyTimeline([t('a', [10, 5])], undefined, TODAY, GOAL);
    expect(groups.some((g) => g.catchUp)).toBe(false);
  });
});

describe('a task that builds on another', () => {
  const tasks = [t('kies', [28, 22]), t('test', [24, 17], { after: 'kies' })];

  it('only becomes task of the week when the task below it is done', () => {
    // 20 weeks before the goal: "kies" is over and "test" fits. Still "kies" goes first.
    const pick = pickJourneyTask(tasks, undefined, '2027-03-15', '2027-08-02');
    expect(pick?.task.id).toBe('kies');
    const done = markDone(undefined, 'kies', '2027-03-15');
    expect(pickJourneyTask(tasks, done, '2027-03-15', '2027-08-02')?.task.id).toBe('test');
  });

  it('in the real list: testing the stove waits for choosing', () => {
    const list = tasksForShelter(JOURNEY_TASKS, 'tent');
    // 17 weeks before the goal: kookset-testen still fits, kookset is over.
    const pick = pickJourneyTask(list, markDone(undefined, 'grote-drie-kiezen', '2026-11-16'), '2026-11-16', '2027-03-15');
    expect(pick?.task.id).not.toBe('kookset-testen');
  });

  it('a cycle in the list does not loop forever', () => {
    const loop = [t('x', [10, 5], { after: 'y' }), t('y', [12, 6], { after: 'x' })];
    expect(pickJourneyTask(loop, undefined, '2027-01-04', '2027-03-15')?.task.id).toBeDefined();
  });
});

describe('huts, tent or both', () => {
  const ids = (s: 'hut' | 'tent' | 'both') => tasksForShelter(JOURNEY_TASKS, s).map((x) => x.id);

  it('with tent: tent, stove and bivouac, no booking huts', () => {
    expect(ids('tent')).toContain('grote-drie-kopen');
    expect(ids('tent')).toContain('bivak-reserveren');
    expect(ids('tent')).not.toContain('hutten-reserveren');
  });

  it('in huts: no tent, stove or bivouac, but booking huts', () => {
    for (const id of ['grote-drie-kiezen', 'grote-drie-kopen', 'kookset', 'kookset-testen', 'eerste-nacht', 'bivakweekend', 'bivak-reserveren', 'reservering-data', 'regels-controle']) {
      expect(ids('hut')).not.toContain(id);
    }
    expect(ids('hut')).toContain('hutten-reserveren');
    // The tasks for everyone stay.
    expect(ids('hut')).toContain('verzekering');
  });

  it('both: the tasks of both', () => {
    expect(ids('both')).toContain('bivak-reserveren');
    expect(ids('both')).toContain('hutten-reserveren');
  });

  it('every task with after refers to a task in the same list', () => {
    for (const s of ['hut', 'tent', 'both'] as const) {
      const list = tasksForShelter(JOURNEY_TASKS, s);
      for (const task of list) if (task.after) expect(list.some((x) => x.id === task.after), `${s}: ${task.id}`).toBe(true);
    }
  });
});

describe('a goal date that is past', () => {
  it('no task of the week, and everything left open is at Nu regelen without crashing', () => {
    const list = tasksForShelter(JOURNEY_TASKS, 'tent');
    expect(pickJourneyTask(list, undefined, '2027-03-06', '2027-03-01')).toBeUndefined();
    const groups = journeyTimeline(list, undefined, '2027-03-06', '2027-03-01');
    expect(groups[0].catchUp).toBe(true);
    expect(groups.flatMap((g) => g.tasks)).toHaveLength(list.length);
  });
});
