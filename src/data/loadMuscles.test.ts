import { describe, expect, it } from 'vitest';
import { EXERCISES, exerciseById } from './exercises';
import { loadMusclesOf } from './loadMuscles';
import { muscleShare } from '../engine/forgeCrossFatigue';
import { newWarmState, noteWorked, warmthOf } from '../engine/warmup';

// AL-3 (docs/onderzoek/Forge spierkaart open keuzes 2026-12.md): stap 1 legt alleen het groeigewicht vast, de
// vermoeidheid en het opwarmen blijven zoals ze waren. Besluit: docs/beslissingen/2026-12-01-spiergewichten-gedrag-gelijk.md.
describe('de bevroren indeling voor vermoeidheid en opwarmen', () => {
  it('kent elke oefening uit de lijst zelf, zonder terug te vallen op de groeigewichten', () => {
    for (const e of EXERCISES) {
      expect(loadMusclesOf({ ...e, primary: [], secondary: [] }), e.id).toEqual(loadMusclesOf(e));
    }
  });

  it('valt zonder id of bij een onbekende oefening terug op de eigen lijsten', () => {
    expect(loadMusclesOf({ primary: ['triceps'] })).toEqual({ primary: ['triceps'], secondary: [] });
    expect(loadMusclesOf({ id: 'bestaat-niet', primary: ['biceps'], secondary: ['forearms'] })).toEqual({ primary: ['biceps'], secondary: ['forearms'] });
  });

  it('de zittende kuitheffing deelt voor de vermoeidheid nog steeds de kuit als hoofdspier', () => {
    const standing = exerciseById('standing-calf-raise')!;
    const seated = exerciseById('seated-calf-raise')!;
    // Groeigewicht: kuit 0,5 bij zittend (KU-1). Vermoeidheid: zoals voor stap 1.
    expect(seated.primary).not.toContain('calves');
    expect(muscleShare(standing, seated)).toBe(1);
    expect(muscleShare(seated, standing)).toBe(1);
  });

  it('dips maken de triceps voor het opwarmen even warm als voor stap 1', () => {
    const dip = exerciseById('dip')!;
    expect(dip.primary).toContain('triceps');
    expect(loadMusclesOf(dip).primary).not.toContain('triceps');
    const s = newWarmState();
    noteWorked(s, dip);
    expect(warmthOf({ primary: ['triceps'] }, s)).toBe(0.5);
  });
});
