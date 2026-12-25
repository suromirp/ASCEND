// The first block of somebody who starts with strength: every goal, number of days and time.
import { describe, expect, it } from 'vitest';
import { draftPreview, draftTemplates, type StrengthBlockDraft } from './strengthBlockDraft';
import { matchExercise } from '../exercises/exerciseMatch';
import { EXERCISES } from '../../../data/exercises';

const STRENGTH_AIMS = ['hypertrofie', 'kracht', 'lopen_bergen', 'fitheid'] as const;
const BEGINNER = { boven: 'beginner', benen: 'beginner' } as const;
const drafts = STRENGTH_AIMS.flatMap((aim) => [2, 3, 4, 5].flatMap((days) => [30, 60, 90].flatMap((minutes) => [{}, { borst: 'meer' as const }].map((levels): StrengthBlockDraft => ({ aim, days, minutes, layout: 'auto', weeks: 8, levels })))));
const slotsOf = (draft: StrengthBlockDraft, starter: boolean) => {
  const { week } = draftPreview(draft, { blockLevel: BEGINNER, ...(starter ? { starter } : {}) });
  return draftTemplates({ draft, week, blockId: 'b', existingIds: [] }).map((t) => t.exercises ?? []);
};
const exerciseOf = (name: string) => EXERCISES.find((e) => e.id === matchExercise(name))!;

describe('the first block of somebody who starts with strength', () => {
  it('has no barbell, at most three sets of an exercise, no reps below 8 and three in reserve', () => {
    for (const draft of drafts) {
      const what = JSON.stringify(draft);
      const days = slotsOf(draft, true);
      expect(days.length, what).toBe(draft.days);
      for (const day of days) {
        expect(day.length, what).toBeGreaterThan(0);
        for (const s of day) {
          expect(exerciseOf(s.exerciseName).resistance, `${what} ${s.exerciseName}`).not.toBe('barbell');
          expect(s.sets, what).toBeLessThanOrEqual(3);
          expect(s.rpe, what).toBe(7);
          expect(parseInt(s.reps, 10), `${what} ${s.exerciseName} ${s.reps}`).toBeGreaterThanOrEqual(8);
        }
      }
    }
  });

  it('changes nothing for anybody else', () => {
    const day = slotsOf({ aim: 'kracht', days: 2, minutes: 60, layout: 'auto', weeks: 8, levels: {} }, false).flat();
    expect(day.some((s) => exerciseOf(s.exerciseName).resistance === 'barbell')).toBe(true);
    expect(day.every((s) => s.rpe === undefined)).toBe(true);
  });
});
