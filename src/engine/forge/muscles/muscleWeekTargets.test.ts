import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS } from '../../../models/exercise';
import { slimTargets } from '../program/aimBudget';
import { FOCUS_GROUPS } from '../program/focusAdvice';
import { TARGET_MUSCLES } from './muscleBudget';
import { muscleWeekTargets } from './muscleWeekTargets';
import type { StrengthAim } from '../program/strengthSettings/strengthChoices';

// Without `fits` it is the same number as slimTargets with focus.
const AIMS: StrengthAim[] = ['hypertrofie', 'kracht', 'fitheid', 'lopen_bergen'];
const FOCUSES = [[], ...Object.values(FOCUS_GROUPS).map((g) => [...g]), [...TARGET_MUSCLES, 'tibialis' as const], [...MUSCLE_GROUPS]];

describe('muscleWeekTargets', () => {
  it('without fits equal to slimTargets with focus, for every goal, every focus and 0 to 4 leg-heavy days', () => {
    for (const aim of AIMS) for (const focus of FOCUSES) for (let r = 0; r <= 4; r++) {
      expect(muscleWeekTargets({ aim, legHeavyDays: r, focus }).targets).toEqual(slimTargets(aim, { legHeavyDays: r, focus }));
    }
  });

  it('without a focus the aim with K1', () => {
    expect(muscleWeekTargets({ aim: 'kracht', legHeavyDays: 3 }).targets).toEqual(slimTargets('kracht', { legHeavyDays: 3 }));
  });

  it('a fits that never fits first lowers the muscles far from the focus, never the focus itself', () => {
    const free = muscleWeekTargets({ aim: 'hypertrofie', legHeavyDays: 0, focus: ['chest'] }).targets;
    const tight = muscleWeekTargets({ aim: 'hypertrofie', legHeavyDays: 0, focus: ['chest'], fits: () => false }).targets;
    expect(tight.chest).toBe(free.chest);
    expect(tight.quadriceps).toBeLessThan(free.quadriceps);
  });
});
