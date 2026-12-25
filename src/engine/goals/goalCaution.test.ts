import { describe, expect, it } from 'vitest';
import { GOAL_KIND_LIST } from '../../data/goalKinds';
import { nl } from '../../text/goals/nl';
import type { TrainingGoal } from '../../models/goals';
import { goalCautionFor, goalPageCautionKind } from './goalCaution';

describe('goalCautionFor', () => {
  it('gives the caution of the kind with its tone', () => {
    for (const def of GOAL_KIND_LIST) {
      const text = nl.caution[def.id];
      expect(goalCautionFor(def.id)).toEqual(text ? { text, safety: def.cautionSafety === true } : undefined);
    }
  });

  it('gives nothing without a kind', () => {
    expect(goalCautionFor(undefined)).toBeUndefined();
  });

  it('keeps the safety facts', () => {
    for (const word of ['satellietcommunicator', 'zweetverlies']) expect(nl.caution.trek_tent).toContain(word);
    for (const word of ['hoogte', 'gletsjer', 'cursus', 'berggids', 'arts', 'Hoogteadvies']) expect(nl.caution.mountaineering).toContain(word);
  });
});

describe('goalPageCautionKind', () => {
  const goal = (patch: Partial<TrainingGoal>) => ({ id: 'g', name: 'Test', status: 'active', requirements: [], ...patch }) as TrainingGoal;
  const ahead = { state: 'ahead', weeksLeft: 4 } as const;

  it('gives the kind while the goal is ahead, underway or without a date', () => {
    for (const timing of [ahead, { state: 'underway', day: 1, days: 3 }, { state: 'undated' }] as const) {
      expect(goalPageCautionKind(goal({ kind: 'bike' }), false, timing)).toBe('bike');
    }
  });

  it('gives nothing once the goal is over', () => {
    expect(goalPageCautionKind(goal({ kind: 'bike' }), false, { state: 'past' })).toBeUndefined();
    for (const status of ['completed', 'archived'] as const) expect(goalPageCautionKind(goal({ kind: 'bike', status } as Partial<TrainingGoal>), false, ahead)).toBeUndefined();
  });

  it('follows where you sleep on a trek, also without a kind', () => {
    expect(goalPageCautionKind(goal({ details: { shelter: 'tent' } }), true, ahead)).toBe('trek_tent');
    expect(goalPageCautionKind(goal({ kind: 'trek_tent', details: { shelter: 'hut' } }), false, ahead)).toBe('trek_hut');
    expect(goalPageCautionKind(goal({}), false, ahead)).toBeUndefined();
  });
});
