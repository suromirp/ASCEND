import { describe, expect, it } from 'vitest';
import { dutchExerciseAlias, noticeExerciseName } from './exerciseNames';
import { EXERCISES, exerciseById } from '../../../data/exercises';

describe('the Dutch name in a notice', () => {
  it('standing on one leg, from the alias in the data', () => {
    expect(dutchExerciseAlias('single-leg-stance')).toBe('Op één been staan');
    expect(noticeExerciseName('single-leg-stance', 'Single Leg Stance')).toBe('Op één been staan');
  });

  it('the muscles for the mountain: calves, shin muscle and glutes with their alias', () => {
    expect(noticeExerciseName('standing-calf-raise', '')).toBe('Kuitheffen gestrekt');
    expect(noticeExerciseName('glute-bridge', '')).toBe('Bilbrug');
  });

  it('without a Dutch alias the own name stays, and an unknown id keeps what you pass', () => {
    expect(noticeExerciseName('lat-pulldown', 'x')).toBe(exerciseById('lat-pulldown')!.name);
    expect(noticeExerciseName('tibialis-raise', 'x')).toBe('Tenen optrekken tegen de muur');
    expect(noticeExerciseName('bestaat-niet', 'Eigen oefening')).toBe('Eigen oefening');
  });

  it('the name in the data itself does not change (Forge, logs and MacroFactor)', () => {
    expect(exerciseById('single-leg-stance')!.name).toBe('Single Leg Stance');
  });

  it('never picks an English alias as Dutch', () => {
    for (const e of EXERCISES) {
      const nl = dutchExerciseAlias(e.id);
      if (nl) expect(nl).not.toMatch(/\b(with|on|the|and)\b/i);
    }
  });
});
