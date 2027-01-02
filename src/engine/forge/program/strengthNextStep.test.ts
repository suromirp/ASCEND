import { describe, expect, it } from 'vitest';
import type { SessionLog } from '../../../models/training';
import { addDays } from '../../../utils/dates';
import { resolveStrengthSettings } from './strengthSettings/strengthSettings';
import { strengthNeeded, strengthNow } from './strengthReadiness';
import { exercisesToChoose, kgBeside, nextSteps, ownStepTargets, stepAbove, stepFits, stepTaken, targetOfStep, toggleStep } from './strengthNextStep';

const TODAY = '2027-01-04';
const profile = resolveStrengthSettings(undefined).profile;
type Entry = [id: string, name: string, kg: number | undefined, reps: number, kind?: 'warmup', rir?: number];
const log = (daysAgo: number, entries: Entry[]): SessionLog => ({
  id: `log_${daysAgo}`, templateId: 'tpl_x', type: 'strength', completedDate: addDays(TODAY, -daysAgo), completedAt: `${addDays(TODAY, -daysAgo)}T18:00:00Z`, variant: 'full', durationMinutes: 60, source: 'manual',
  strengthData: entries.map(([exerciseId, exerciseName, weightKg, reps, kind, rir = 0]) => ({ exerciseId, exerciseName, sets: [{ reps, weightKg, rir, ...(kind ? { kind } : {}) }] })),
} as unknown as SessionLog);
const squat = (kg: number, reps = 5): Entry => ['back-squat', 'Barbell Back Squat', kg, reps];
const bench = (kg: number, reps = 8): Entry => ['bench-press', 'Barbell Bench Press', kg, reps];

describe('the next step per big exercise', () => {
  it('takes the heaviest work set of four weeks, the most reps at it, and one step of the gym above it', () => {
    const steps = nextSteps([log(24, [squat(75)]), log(10, [squat(80, 4)]), log(3, [squat(80, 5)]), log(2, [squat(77.5, 8)])], TODAY, profile);
    // Eight reps at 77,5 kg show more strength than five at 80, so one step up is reached already: the step is two up.
    const twoUp = stepAbove('Barbell Back Squat', stepAbove('Barbell Back Squat', 80, profile), profile);
    expect(steps).toEqual([{ exercise: 'Barbell Back Squat', nowKg: 80, reps: 5, points: [75, 80, 80], nextKg: twoUp }]);
    expect(nextSteps([log(3, [squat(80, 5)])], TODAY, profile)[0].nextKg).toBe(stepAbove('Barbell Back Squat', 80, profile));
    expect(kgBeside('Barbell Back Squat', stepAbove('Barbell Back Squat', 80, profile), profile, -1)).toBe(80);
    expect(steps[0].nextKg).toBeGreaterThan(80);
  });

  it('leaves out what is older than four weeks, warm-up sets, sets without a weight and names that are not in the list', () => {
    const logs = [log(29, [squat(100)]), log(3, [['back-squat', 'Barbell Back Squat', 90, 5, 'warmup'], squat(60), bench(undefined as unknown as number), ['bench', 'Bankdrukken', 60, 8]])];
    expect(nextSteps(logs, TODAY, profile).map((s) => [s.exercise, s.nowKg])).toEqual([['Barbell Back Squat', 60]]);
    expect(nextSteps([], TODAY, profile)).toEqual([]);
    // A log of tomorrow is no history yet.
    expect(nextSteps([log(-1, [squat(100)])], TODAY, profile)).toEqual([]);
  });

  it('gives at most three, the ones you trained most often first and one per movement before a second', () => {
    const logs = [
      log(20, [squat(80), bench(60), ['front-squat', 'Front Squat', 60, 5]]),
      log(13, [squat(80), bench(60), ['front-squat', 'Front Squat', 60, 5], ['romanian-deadlift', 'Barbell Romanian Deadlift', 70, 8]]),
      log(6, [squat(80), ['seated-cable-row', 'Seated Cable Row', 50, 10]]),
    ];
    const names = nextSteps(logs, TODAY, profile).map((s) => s.exercise);
    expect(names).toHaveLength(3);
    expect(names[0]).toBe('Barbell Back Squat');
    expect(names).toContain('Barbell Bench Press');
    // The front squat is the same movement as the squat, so another movement goes first.
    expect(names).not.toContain('Front Squat');
  });

  it('a tap takes a step or leaves it out, and a weight of your own makes room for the step', () => {
    const [step] = nextSteps([log(3, [squat(80)])], TODAY, profile);
    const taken = toggleStep([], step);
    expect(taken).toEqual([targetOfStep(step)]);
    expect(stepTaken(taken, step)).toBe(true);
    expect(toggleStep(taken, step)).toEqual([]);
    const own = [{ exercise: 'Barbell Back Squat', kg: 100, reps: 3 }, { exercise: 'Barbell Bench Press', kg: 70, reps: 5 }];
    expect(stepTaken(own, step)).toBe(false);
    expect(ownStepTargets(own, [step])).toEqual(own);
    expect(toggleStep(own, step)).toEqual([own[1], targetOfStep(step)]);
    expect(ownStepTargets(toggleStep(own, step), [step])).toEqual([own[1]]);
  });

  it('offers the steps first and then the other exercises with a weight of twelve weeks, by name', () => {
    const logs = [log(60, [['seated-cable-row', 'Seated Cable Row', 50, 10], bench(55)]), log(3, [squat(80)])];
    const steps = nextSteps(logs, TODAY, profile);
    expect(exercisesToChoose(steps, logs, TODAY)).toEqual([
      { exercise: 'Barbell Back Squat', kg: steps[0].nextKg, reps: 5 },
      { exercise: 'Barbell Bench Press', kg: 55, reps: 8 },
      { exercise: 'Seated Cable Row', kg: 50, reps: 10 },
    ]);
    expect(exercisesToChoose([], [log(90, [squat(80)])], TODAY)).toEqual([]);
  });

  it('a step is never one the meter already counts as reached', () => {
    // Eight reps with two left in the tank: the meter reads more strength than the weight on the bar.
    const logs = [log(3, [['back-squat', 'Barbell Back Squat', 130, 8, undefined, 2]])];
    const [step] = nextSteps(logs, TODAY, profile);
    const now = strengthNow('Barbell Back Squat', logs, TODAY)!.best;
    expect(strengthNeeded({ kg: stepAbove('Barbell Back Squat', 130, profile), reps: 8 })).toBeLessThanOrEqual(now);
    expect(step.nextKg).toBeGreaterThan(stepAbove('Barbell Back Squat', 130, profile));
    expect(strengthNeeded(targetOfStep(step))).toBeGreaterThan(now);
    // And it is the first such weight: one stand lower would be reached.
    expect(strengthNeeded({ kg: kgBeside('Barbell Back Squat', step.nextKg, profile, -1), reps: 8 })).toBeLessThanOrEqual(now);
  });

  it('goes from stand to stand on a machine whose stands the gym knows', () => {
    const stands = { ...profile, exerciseStandsKg: { 'seated-cable-row': { kg: [14, 23, 32, 41], stored: true } } } as typeof profile;
    expect(stepAbove('Seated Cable Row', 32, stands)).toBe(41);
    expect(kgBeside('Seated Cable Row', 32, stands, -1)).toBe(23);
  });

  it('never holds more than a goal can store: eight targets, and no set of more than thirty reps', () => {
    const [step] = nextSteps([log(3, [squat(80)])], TODAY, profile);
    const eight = Array.from({ length: 8 }, (_, i) => ({ exercise: `Oefening ${i}`, kg: 50, reps: 5 }));
    expect(stepFits(eight, step)).toBe(false);
    expect(toggleStep(eight, step)).toEqual(eight);
    // Its own exercise among the eight makes room.
    const withSquat = [...eight.slice(1), { exercise: 'Barbell Back Squat', kg: 100, reps: 3 }];
    expect(toggleStep(withSquat, step)).toHaveLength(8);
    expect(nextSteps([log(3, [squat(40, 40)])], TODAY, profile)).toEqual([]);
  });
});
