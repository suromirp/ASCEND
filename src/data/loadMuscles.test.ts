import { describe, expect, it } from 'vitest';
import { EXERCISES, exerciseById } from './exercises';
import { loadMusclesOf } from './loadMuscles';
import { muscleShare } from '../engine/forge/session/muscleShare';
import { newWarmState, noteWorked, warmthOf } from '../engine/forge/session/warmup';

// The muscle weights for growth may change without touching fatigue and warming up.
describe('the frozen division for fatigue and warm-up', () => {
  it('knows every exercise from the list itself, without falling back on the growth weights', () => {
    for (const e of EXERCISES) {
      expect(loadMusclesOf({ ...e, primary: [], secondary: [] }), e.id).toEqual(loadMusclesOf(e));
    }
  });

  it('falls back on its own lists without id or for an unknown exercise', () => {
    expect(loadMusclesOf({ primary: ['triceps'] })).toEqual({ primary: ['triceps'], secondary: [] });
    expect(loadMusclesOf({ id: 'bestaat-niet', primary: ['biceps'], secondary: ['forearms'] })).toEqual({ primary: ['biceps'], secondary: ['forearms'] });
  });

  it('the seated calf raise still shares the calf as main muscle for fatigue', () => {
    const standing = exerciseById('standing-calf-raise')!;
    const seated = exerciseById('seated-calf-raise')!;
    // For growth a seated calf raise counts half for the calves; for fatigue it still counts whole.
    expect(seated.primary).not.toContain('calves');
    expect(muscleShare(standing, seated)).toBe(1);
    expect(muscleShare(seated, standing)).toBe(1);
  });

  it('dips warm the triceps for warm-up as much as for step 1', () => {
    const dip = exerciseById('dip')!;
    expect(dip.primary).toContain('triceps');
    expect(loadMusclesOf(dip).primary).not.toContain('triceps');
    const s = newWarmState();
    noteWorked(s, dip);
    expect(warmthOf({ primary: ['triceps'] }, s)).toBe(0.5);
  });
});
