import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS } from '../models/exercise';
import { slimTargets } from './aimBudget';
import { FOCUS_GROUPS } from './focusAdvice';
import { TARGET_MUSCLES } from './muscleBudget';
import { muscleWeekTargets } from './muscleWeekTargets';
import type { StrengthAim } from './strengthSettings';

// I-393: het weekdoel per spier op één plek. Zonder `fits` is het hetzelfde getal als slimTargets met focus, de weg
// die aimTargets voorheen nam; zo verandert Forge en Week per spier niets.
const AIMS: StrengthAim[] = ['hypertrofie', 'kracht', 'fitheid', 'lopen_bergen'];
const FOCUSES = [[], ...Object.values(FOCUS_GROUPS).map((g) => [...g]), [...TARGET_MUSCLES, 'tibialis' as const], [...MUSCLE_GROUPS]];

describe('muscleWeekTargets', () => {
  it('zonder fits gelijk aan slimTargets met focus, voor elk doel, elke focus en 0 tot 4 beenzware dagen', () => {
    for (const aim of AIMS) for (const focus of FOCUSES) for (let r = 0; r <= 4; r++) {
      expect(muscleWeekTargets({ aim, legHeavyDays: r, focus }).targets).toEqual(slimTargets(aim, { legHeavyDays: r, focus }));
    }
  });

  it('zonder focus het richtdoel met K1', () => {
    expect(muscleWeekTargets({ aim: 'kracht', legHeavyDays: 3 }).targets).toEqual(slimTargets('kracht', { legHeavyDays: 3 }));
  });

  it('een fits die nooit past verlaagt eerst de spieren ver van de focus, nooit de focus zelf', () => {
    const free = muscleWeekTargets({ aim: 'hypertrofie', legHeavyDays: 0, focus: ['chest'] }).targets;
    const tight = muscleWeekTargets({ aim: 'hypertrofie', legHeavyDays: 0, focus: ['chest'], fits: () => false }).targets;
    expect(tight.chest).toBe(free.chest);
    expect(tight.quadriceps).toBeLessThan(free.quadriceps);
  });
});
