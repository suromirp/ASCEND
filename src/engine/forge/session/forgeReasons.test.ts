import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { MUSCLE_GROUPS, type MuscleGroup } from '../../../models/exercise';
import type { ExercisePrescription } from '../../../models/training';
import { setsText } from './forgeReasons';
import { fillByBudget, referenceTargets, sessionValue, stepTargets, trimByBudget, weekValue, type Budget } from '../muscles/muscleBudget';

// Made-up data from the default program.

const { templates } = buildDefaultProgramData();
const slotsOf = (id: string): ExercisePrescription[] => templates.find((t) => t.id === id)!.exercises!;
const withoutOptional = (slots: readonly ExercisePrescription[]) => slots.filter((s) => s.priority !== 'optional');
const budget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const plus = (a: Budget, b: Budget) => budget((m) => a[m] + b[m]);

describe('sets in words', () => {

  it('numbers with a comma', () => {
    expect(setsText(2.5)).toBe('2,5');
    expect(setsText(7.25)).toBe('7,3');
    expect(setsText(4)).toBe('4');
  });

});

describe('from the calculation core', () => {
  const upperA = slotsOf('tpl_upper_a');
  const rest = weekValue([withoutOptional(slotsOf('tpl_upper_b')), withoutOptional(slotsOf('tpl_lower_a'))]);
  const targets = referenceTargets();

  it('shortening until it cannot leaves sets over', () => {
    const result = trimByBudget({ slots: upperA, maxSets: 4, targets, weekSoFar: budget(() => 0), whenStuck: 'tijd' });
    expect(result.over).toBeGreaterThan(0);
  });

  it('a swap names who pays', () => {
    const a = withoutOptional(upperA);
    const work = stepTargets(plus(rest, sessionValue(a)), targets);
    const swap = fillByBudget({ slots: a, maxSets: a.reduce((n, s) => n + s.sets, 0), targets: work, reference: targets, weekSoFar: rest });
    expect(swap.steps.every((s) => s.reason === 'ruil' && (s.paidBy?.length ?? 0) === s.sets)).toBe(true);
  });
});

