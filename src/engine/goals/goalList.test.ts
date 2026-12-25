import { describe, it, expect } from 'vitest';
import { conflictGoalsFrom } from './goalConflicts';
import type { TrainingGoal } from '../../models/goals';
import { labelEffectLines, labelLine, listedGoals, marathonSettingsFor, landingIndex, moveGoal, moveOutcome, orderForRestored, orderPatch, stepAvailability, seasonStrip, weeksWord, PRIORITY_RULE } from './goalList';

const TODAY = '2026-10-26';
const mk = (id: string, date: string | undefined, over: Partial<TrainingGoal> = {}): TrainingGoal => ({
  id, name: `Doel ${id}`, requirements: [], createdAt: '', updatedAt: '',
  ...(date ? { status: 'active', targetDate: date } : { status: 'paused' }),
  ...over,
}) as TrainingGoal;
const run10 = (id: string, date: string, over: Partial<TrainingGoal> = {}) =>
  mk(id, date, { kind: 'run_race', details: { distanceKm: 10 }, requirements: [{ id: 'r', kind: 'distance', scope: 'SINGLE_EVENT', target: { amount: 10, unit: 'km' }, discipline: 'running' }], ...over });

describe('the list of goals', () => {
  it('groups by label and keeps the chosen order within a label', () => {
    const goals = [run10('a', '2027-03-14', { priority: 'voortop', order: 1 }), mk('b', '2027-07-10', { kind: 'trek_tent', priority: 'top', order: 0 }), run10('c', '2027-09-18', { priority: 'verkenning', order: 2 }), run10('d', '2027-04-01', { priority: 'voortop', order: 0 })];
    expect(listedGoals(goals, new Set(), TODAY).map((g) => g.goal.id)).toEqual(['b', 'd', 'a', 'c']);
  });

  it('without order the place of storage applies, and the main goal with milestones is always on top as Top', () => {
    const goals = [run10('a', '2027-03-14', { priority: 'voortop' }), mk('gr5', '2027-07-01', { kind: 'trek_hut' })];
    const listed = listedGoals(goals, new Set(['gr5']), TODAY);
    expect(listed.map((g) => g.goal.id)).toEqual(['gr5', 'a']);
    expect(listed[0]).toMatchObject({ priority: 'top', isMain: true });
  });

  it('leaves out archived, completed and past goals; those are under Eerder', () => {
    const goals = [mk('a', '2027-03-14'), mk('b', undefined, { status: 'archived' }), mk('c', '2026-09-01', { status: 'active' }), mk('d', '2027-01-01', { status: 'completed' })];
    const listed = listedGoals(goals, new Set(), TODAY);
    expect(listed.map((g) => g.goal.id)).toEqual(['a']);
    expect(listedGoals(goals, new Set(), TODAY, { earlier: true }).map((g) => g.goal.id).sort()).toEqual(['b', 'c', 'd']);
  });

  it('with withOpenClosing a past goal waiting for closing stays in the list; without it the old division stays', () => {
    const goals = [run10('open', '2026-10-18'), run10('closed', '2026-10-11', { closing: { outcome: 'done', next: 'stop', closedAt: '2026-10-12' } }), mk('fit', '2026-10-01', { kind: 'fit' })];
    expect(listedGoals(goals, new Set(), TODAY, { withOpenClosing: true }).map((g) => g.goal.id)).toEqual(['open']);
    expect(listedGoals(goals, new Set(), TODAY, { earlier: true, withOpenClosing: true }).map((g) => g.goal.id).sort()).toEqual(['closed', 'fit']);
    expect(listedGoals(goals, new Set(), TODAY)).toEqual([]);
    expect(listedGoals(goals, new Set(), TODAY, { earlier: true })).toHaveLength(3);
  });

  it('a goal without date (fit blijven) stays in the list', () => {
    expect(listedGoals([mk('f', undefined, { kind: 'fit', priority: 'verkenning' })], new Set(), TODAY)).toHaveLength(1);
  });
});

describe('the sentence below the title', () => {

  it('weeks in words', () => {
    expect(weeksWord(1)).toBe('1 week');
    expect(weeksWord(37)).toBe('37 weken');
  });
});

describe('the season strip', () => {
  const goals = [run10('a', '2027-03-14', { priority: 'voortop' }), mk('b', '2027-07-10', { kind: 'trek_tent', priority: 'top' }), run10('c', '2027-09-18', { priority: 'verkenning' })];
  const strip = seasonStrip(listedGoals(goals, new Set(), TODAY), TODAY)!;

  it('runs from now until after the last goal, with a flag per goal in date order', () => {
    expect(strip.start).toBe(TODAY);
    expect(strip.flags.map((f) => f.id)).toEqual(['a', 'b', 'c']);
    expect(strip.flags.every((f, i, all) => f.fraction > 0 && f.fraction < 1 && (i === 0 || f.fraction > all[i - 1].fraction))).toBe(true);
    expect(strip.end >= '2027-09-18').toBe(true);
  });

  it('puts the weeks between two flags', () => {
    expect(strip.gaps.map((g) => g.weeks)).toEqual([17, 10]);
    expect(strip.gaps[0].from).toBeCloseTo(strip.flags[0].fraction, 5);
    expect(strip.gaps[0].to).toBeCloseTo(strip.flags[1].fraction, 5);
  });

  it('rounds the distance between two goals, not up (24 days is 3 weeks)', () => {
    const two = seasonStrip(listedGoals([run10('a', '2026-12-20'), run10('b', '2027-01-13')], new Set(), TODAY), TODAY)!;
    expect(two.gaps.map((g) => g.weeks)).toEqual([3]);
  });

  it('gives months as a letter in their place', () => {
    expect(strip.months.length).toBeGreaterThan(8);
    expect(strip.months[0].fraction).toBeGreaterThanOrEqual(0);
    expect(strip.months.every((m) => m.letter.length === 1)).toBe(true);
  });

  it('there is no strip without a goal with date, and a single goal still gets a strip', () => {
    expect(seasonStrip(listedGoals([mk('f', undefined)], new Set(), TODAY), TODAY)).toBeUndefined();
    const one = seasonStrip(listedGoals([run10('a', '2026-12-05')], new Set(), TODAY), TODAY)!;
    expect(one.flags).toHaveLength(1);
    expect(one.gaps).toEqual([]);
    expect(one.flags[0].fraction).toBeLessThan(1);
  });
});

describe('the label in plain words', () => {
  it('Top, Voortop and Verkenning, with the taper of the kind', () => {
    const g = run10('a', '2027-03-14');
    expect(labelLine(g, 'top')).toMatch(/^Hier doe je het voor\./);
    expect(labelLine(g, 'voortop')).toBe('Een goede dag, geen alles of niets. Vier dagen rustiger ervoor.');
    expect(labelLine(g, 'verkenning')).toBe('Gewoon meedoen als training. Geen rust ervoor.');
  });

  it('a long taper in weeks', () => {
    const trek = mk('t', '2027-07-10', { kind: 'trek_tent', details: { days: 9 } });
    expect(labelLine(trek, 'top')).toMatch(/weken rustiger ervoor/);
    // Nothing gets calmer before a goal without a build-up.
    expect(labelLine({ ...trek, kind: 'trail' }, 'top')).not.toContain('ervoor');
  });

  it('every line of the label is there', () => {
    expect(Object.keys(PRIORITY_RULE)).toEqual(['top', 'voortop', 'verkenning']);
  });

  it('what the label does for this goal: taper, recovery and own block', () => {
    const g = run10('a', '2027-03-14', { priority: 'voortop' });
    const top = labelEffectLines(g, 'top', 'voortop');
    expect(top[0]).toBe('8 dagen rustiger, in plaats van 4');
    expect(top.some((l) => /opbouw/.test(l))).toBe(true);
    const far = labelEffectLines(g, 'verkenning', 'voortop');
    expect(far.some((l) => /geen eigen blok/i.test(l))).toBe(true);
    expect(far.some((l) => /Geen afbouw/.test(l))).toBe(true);
    expect(labelEffectLines(g, 'voortop', 'voortop')[0]).toBe('4 dagen rustiger ervoor');
  });
});

describe('dragging, higher and lower', () => {
  const listed = () => listedGoals([
    mk('t', '2027-07-10', { priority: 'top', order: 0 }), run10('v1', '2027-03-14', { priority: 'voortop', order: 1 }), run10('v2', '2027-04-14', { priority: 'voortop', order: 2 }), run10('e', '2027-09-18', { priority: 'verkenning', order: 3 }),
  ], new Set(), TODAY);

  it('upward takes the label of the one now below, downward that of the one above', () => {
    expect(moveGoal(listed(), 'v1', 0)).toMatchObject({ ids: ['v1', 't', 'v2', 'e'], priority: 'top', changesLabel: true });
    expect(moveGoal(listed(), 'v2', 3)).toMatchObject({ ids: ['t', 'v1', 'e', 'v2'], priority: 'verkenning', changesLabel: true });
    expect(moveGoal(listed(), 'v2', 1)).toMatchObject({ ids: ['t', 'v2', 'v1', 'e'], priority: 'voortop', changesLabel: false });
  });

  it('a goal in the same place changes nothing', () => {
    expect(moveGoal(listed(), 'v1', 1)).toMatchObject({ ids: ['t', 'v1', 'v2', 'e'], priority: 'voortop', changed: false });
  });

  it('Hoger and Lager are one step', () => {
    const r = moveGoal(listed(), 'v2', 'up');
    expect(r.ids).toEqual(['t', 'v2', 'v1', 'e']);
    expect(r.priority).toBe('voortop');
    expect(moveGoal(listed(), 'e', 'down').changed).toBe(false);
    expect(moveGoal(listed(), 'e', 'up').priority).toBe('voortop');
  });

  it('the main goal with milestones stays Top and stays in the group of Tops', () => {
    const l = listedGoals([mk('gr5', '2027-07-01', { kind: 'trek_hut', order: 0 }), run10('v', '2027-03-14', { priority: 'voortop', order: 1 })], new Set(['gr5']), TODAY);
    const r = moveGoal(l, 'gr5', 1);
    expect(r.priority).toBe('top');
    expect(r.ids).toEqual(['gr5', 'v']);
    expect(r.changed).toBe(false);
  });

  it('the order is saved as numbers, only where they differ', () => {
    expect(orderPatch(listed(), ['t', 'v2', 'v1', 'e'])).toEqual([{ id: 'v2', order: 1 }, { id: 'v1', order: 2 }]);
  });
});

describe('Hoger and Lager that can do nothing', () => {
  const l = listedGoals([
    mk('gr5', '2027-07-01', { kind: 'trek_hut', order: 0 }), run10('v', '2027-03-14', { priority: 'voortop', order: 1 }), run10('e', '2027-09-18', { priority: 'verkenning', order: 2 }),
  ], new Set(['gr5']), TODAY);

  it('the first goal cannot go higher and the last not lower, with a reason', () => {
    expect(stepAvailability(l, 'gr5', 'up')).toEqual({ can: false, reason: 'Dit doel staat al bovenaan.' });
    expect(stepAvailability(l, 'e', 'down')).toEqual({ can: false, reason: 'Dit doel staat al onderaan.' });
  });

  it('the main goal cannot go lower while there is no Top below it', () => {
    const r = stepAvailability(l, 'gr5', 'down');
    expect(r.can).toBe(false);
    expect(r).toMatchObject({ reason: expect.stringContaining('Top') });
  });

  it('a goal directly below the main goal can go higher, because it gets the label of the main goal', () => {
    expect(stepAvailability(l, 'v', 'up')).toEqual({ can: true });
    expect(moveGoal(l, 'v', 'up').priority).toBe('top');
  });

  it('what can be done really can: the button follows moveGoal', () => {
    for (const x of l) {
      for (const dir of ['up', 'down'] as const) {
        expect(stepAvailability(l, x.goal.id, dir).can).toBe(moveGoal(l, x.goal.id, dir).changed);
      }
    }
  });

  it('the main goal never ends up below a goal that is not a Top when dragging', () => {
    expect(landingIndex(l, 'gr5', 2)).toBe(0);
    expect(landingIndex(l, 'v', 0)).toBe(0);
    expect(landingIndex(l, 'v', 2)).toBe(2);
  });
});

describe('a restored goal', () => {
  it('comes at the end of the visible list', () => {
    const goals = [mk('a', '2027-03-14', { order: 0 }), mk('b', '2027-04-14', { order: 1 }), mk('x', undefined, { status: 'archived', order: 0 })];
    expect(orderForRestored(goals, new Set(), TODAY)).toBe(2);
    expect(orderForRestored([], new Set(), TODAY)).toBe(0);
  });

  it('without order the place of storage counts', () => {
    expect(orderForRestored([mk('a', '2027-03-14'), mk('b', '2027-04-14')], new Set(), TODAY)).toBe(2);
  });
});

describe('dragging with goals of another label in storage', () => {
  // Stored order: X and Y (Verkenning) in front, then A, B and C (Top) without an order.
  const goals = () => [
    run10('x', '2027-05-01', { priority: 'verkenning' }), run10('y', '2027-06-01', { priority: 'verkenning' }),
    run10('a', '2027-03-14', { priority: 'top' }), run10('b', '2027-07-10', { priority: 'top' }), run10('c', '2027-09-18', { priority: 'top' }),
  ];

  it('C between A and B gives A, C, B and writes every goal of the list', () => {
    const g = goals();
    const l = listedGoals(g, new Set(), TODAY);
    expect(l.map((x) => x.goal.id)).toEqual(['a', 'b', 'c', 'x', 'y']);
    const r = moveGoal(l, 'c', 1);
    expect(r.ids).toEqual(['a', 'c', 'b', 'x', 'y']);
    const patch = orderPatch(l, r.ids);
    expect(patch).toHaveLength(5);
    const after = g.map((x) => ({ ...x, order: patch.find((p) => p.id === x.id)?.order }));
    expect(listedGoals(after, new Set(), TODAY).map((x) => x.goal.id)).toEqual(['a', 'c', 'b', 'x', 'y']);
  });

  it('the conflicts read the same order as the list', () => {
    const g = goals().map((x, i) => ({ ...x, order: [4, 3, 2, 0, 1][i] }));
    const listedIds = listedGoals(g, new Set(), TODAY).map((x) => x.goal.id);
    const byOrder = conflictGoalsFrom(g, undefined).sort((p, q) => p.order - q.order).map((x) => x.id);
    expect(byOrder.filter((id) => ['a', 'b', 'c'].includes(id))).toEqual(listedIds.filter((id) => ['a', 'b', 'c'].includes(id)));
  });

  it('a move without effect on conflicts is only saved, another label is a proposal', () => {
    const l = listedGoals(goals(), new Set(), TODAY);
    expect(moveOutcome(goals(), l, moveGoal(l, 'c', 1), new Set(), TODAY)).toMatchObject({ kind: 'save' });
    const ordered = goals().map((x, i) => ({ ...x, order: [3, 4, 0, 1, 2][i] }));
    const lo = listedGoals(ordered, new Set(), TODAY);
    expect(moveOutcome(ordered, lo, moveGoal(lo, 'a', 0), new Set(), TODAY)).toEqual({ kind: 'nothing' });
    expect(moveOutcome(goals(), l, moveGoal(l, 'x', 0), new Set(), TODAY)).toEqual({ kind: 'label' });
  });
});

describe('the marathon goal and the settings', () => {
  it('gives nothing for a goal that is no marathon goal', () => {
    const g = run10('a', '2027-03-14');
    expect(marathonSettingsFor(g, g)).toBeUndefined();
  });
});
