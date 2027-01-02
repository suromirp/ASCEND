import { describe, it, expect } from 'vitest';
import { addStrengthTarget, removeStrengthTarget, strengthTargetChoices, strengthTargetProblem } from './strengthTargetsDraft';
import { readGoalDetails } from '../../../storage/core/migrations';

describe('strength goals per exercise in the form', () => {
  it('offers the exercises from the list, by name, without bodyweight', () => {
    const names = strengthTargetChoices();
    expect(names).toContain('Barbell Back Squat');
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(new Set(names).size).toBe(names.length);
  });

  it('adds a goal with the name from the list, even if you typed capitals differently', () => {
    const list = addStrengthTarget([], { exercise: 'barbell back squat', kg: 100, reps: 5 });
    expect(list).toEqual([{ exercise: 'Barbell Back Squat', kg: 100, reps: 5 }]);
  });

  it('a second goal for the same exercise replaces the first', () => {
    const one = addStrengthTarget([], { exercise: 'Barbell Back Squat', kg: 100, reps: 5 });
    const two = addStrengthTarget(one, { exercise: 'Barbell Back Squat', kg: 110, reps: 3 });
    expect(two).toEqual([{ exercise: 'Barbell Back Squat', kg: 110, reps: 3 }]);
  });

  it('removes a goal, and leaves the rest', () => {
    const list = addStrengthTarget(addStrengthTarget([], { exercise: 'Barbell Back Squat', kg: 100, reps: 5 }), { exercise: 'Front Squat', kg: 80, reps: 5 });
    expect(removeStrengthTarget(list, 'Barbell Back Squat')).toEqual([{ exercise: 'Front Squat', kg: 80, reps: 5 }]);
    expect(removeStrengthTarget(removeStrengthTarget(list, 'Barbell Back Squat'), 'Front Squat')).toEqual([]);
  });

  it('says in plain words what is still missing', () => {
    expect(strengthTargetProblem({ exercise: '', kg: 100, reps: 5 })).toBe('Kies een oefening.');
    expect(strengthTargetProblem({ exercise: 'Onbekende oefening', kg: 100, reps: 5 })).toBe('Kies een oefening uit de lijst.');
    expect(strengthTargetProblem({ exercise: 'Front Squat', kg: undefined, reps: 5 })).toBe('Vul het gewicht in.');
    expect(strengthTargetProblem({ exercise: 'Front Squat', kg: 80, reps: undefined })).toBe('Vul het aantal herhalingen in.');
    expect(strengthTargetProblem({ exercise: 'Front Squat', kg: 80, reps: 40 })).toBe('Kies 1 tot 30 herhalingen.');
    expect(strengthTargetProblem({ exercise: 'Front Squat', kg: 80, reps: 5 })).toBeUndefined();
    expect(addStrengthTarget([], { exercise: 'Front Squat', kg: 0, reps: 5 })).toEqual([]);
  });

  it('storage reads back what the form keeps without loss, and junk is dropped', () => {
    const list = addStrengthTarget([], { exercise: 'Front Squat', kg: 82.5, reps: 5 });
    expect(readGoalDetails({ strengthTargets: list })?.strengthTargets).toEqual(list);
    expect(readGoalDetails({ strengthTargets: [{ exercise: '  ', kg: 80, reps: 5 }, { exercise: 'x'.repeat(200), kg: 80, reps: 5 }, { exercise: 'Front Squat', kg: 80, reps: 5.5 }] })?.strengthTargets).toBeUndefined();
    const many = Array.from({ length: 20 }, (_, i) => ({ exercise: `Oefening ${i}`, kg: 50, reps: 5 }));
    expect(readGoalDetails({ strengthTargets: many })?.strengthTargets).toHaveLength(8);
  });
});
