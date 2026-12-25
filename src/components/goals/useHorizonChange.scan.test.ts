import { describe, expect, it } from 'vitest';
import src from './useHorizonChange.tsx?raw';
import sheet from './HorizonSheet.tsx?raw';
import outcome from './horizonOutcome.ts?raw';
import { NO_PLAN_CHANGE } from '../../engine/goals/horizonChange';
import { SHELTER_OPTIONS } from '../../data/shelterOptions';

// When the heading already says that nothing changes, no second sentence says it again.
describe('the proposal sheet of a planning round', () => {
  it('puts the sentence about no change only if the header does not say it yet', () => {
    expect(NO_PLAN_CHANGE).toBe('Je planning hoeft niet te veranderen.');
    expect(sheet).toMatch(/emptyText=\{plan\.proposal\.consequences === NO_PLAN_CHANGE \? undefined : /);
  });
});

// The input of a proposal can hold an older copy of the program, so a question never works it out again from `plan.input`.
describe('a proposal that is worked out once more', () => {
  it('leaves the program it added by itself out', () => {
    expect(outcome.match(/inputAgain\(plan\)/g)).toHaveLength(3);
    expect(src + outcome).not.toMatch(/\.\.\.plan\.input|Conflicts\(plan\.input/);
  });
});

// The advice is a badge next to the choice, so the text below does not repeat it.
describe('the choices for sleeping on the way', () => {
  it('no "Advies" in the text under a choice', () => {
    for (const o of SHELTER_OPTIONS) expect(o.note).not.toMatch(/advies/i);
  });
});
