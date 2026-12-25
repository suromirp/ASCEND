import { describe, expect, it } from 'vitest';
import type { ExercisePrescription } from '../../../models/training';
import { draftPreview, draftTemplates, type StrengthBlockDraft } from './strengthBlockDraft';
import { exercisesForVariant, SHORT_SETS_SHARE } from '../../planning/substitutions';
import { setsOf } from './prescribedSets';

const ex = (id: string, sets: number, priority: ExercisePrescription['priority']): ExercisePrescription => ({ id, exerciseName: id, sets, reps: '8-10', priority });
const tpl = (exercises: ExercisePrescription[]) => ({ id: 't', name: 't', type: 'strength' as const, focus: '', durationVariants: { full: 60, short: 45, minimum: 20 }, exercises, warmup: [], cooldown: [], baseStressProfile: {} }) as unknown as Parameters<typeof exercisesForVariant>[0];

describe('exercisesForVariant, short mode without extra exercises', () => {
  const list = [ex('a', 4, 'core'), ex('b', 3, 'accessory'), ex('c', 3, 'accessory'), ex('d', 2, 'accessory'), ex('e', 2, 'accessory')];

  it('drops the tail down to about 75 percent of the sets, the first stays', () => {
    const short = exercisesForVariant(tpl(list), 'short');
    expect(short.map((e) => e.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(setsOf(short)).toBeLessThan(setsOf(list));
    expect(setsOf(short)).toBeGreaterThanOrEqual(Math.round(setsOf(list) * SHORT_SETS_SHARE));
  });

  it('with extra exercises the short mode stays what it was', () => {
    const withExtra = [ex('a', 4, 'core'), ex('b', 3, 'accessory'), ex('c', 3, 'optional')];
    expect(exercisesForVariant(tpl(withExtra), 'short').map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('a training of two small exercises still gets shorter', () => {
    expect(exercisesForVariant(tpl([ex('a', 2, 'core'), ex('b', 2, 'accessory')]), 'short').map((e) => e.id)).toEqual(['a']);
  });

  it('a core exercise is never dropped and a single exercise stays as it is', () => {
    const twoCore = [ex('a', 3, 'core'), ex('b', 3, 'core'), ex('c', 3, 'accessory')];
    expect(exercisesForVariant(tpl(twoCore), 'short').map((e) => e.id)).toEqual(['a', 'b']);
    expect(exercisesForVariant(tpl([ex('a', 3, 'accessory')]), 'short')).toHaveLength(1);
  });
});

describe('exercisesForVariant, minimum mode', () => {
  it('keeps the core', () => {
    expect(exercisesForVariant(tpl([ex('a', 3, 'core'), ex('b', 3, 'accessory')]), 'minimum').map((e) => e.id)).toEqual(['a']);
  });
  it('without a core the first exercise, never empty', () => {
    const min = exercisesForVariant(tpl([ex('a', 3, 'accessory'), ex('b', 3, 'accessory')]), 'minimum');
    expect(min.map((e) => e.id)).toEqual(['a']);
    expect(setsOf(min)).toBeGreaterThanOrEqual(2);
  });
});

describe('generated trainings', () => {
  const drafts: StrengthBlockDraft[] = [
    { aim: 'hypertrofie', days: 3, layout: 'auto', minutes: 60, weeks: 8, levels: {} },
    { aim: 'hypertrofie', days: 3, layout: 'upper_lower', minutes: 60, weeks: 8, levels: {} },
    { aim: 'lopen_bergen', days: 3, layout: 'full_body', minutes: 60, weeks: 8, levels: {} },
    { aim: 'kracht', days: 4, layout: 'auto', minutes: 75, weeks: 6, levels: {} },
  ] as unknown as StrengthBlockDraft[];

  it('short is shorter than full and minimum has at least one exercise and two sets', () => {
    for (const draft of drafts) {
      const week = draftPreview(draft).week;
      for (const t of draftTemplates({ draft, week, blockId: 'b', existingIds: [] })) {
        const full = setsOf(t.exercises ?? []);
        if ((t.exercises ?? []).length < 2) continue;
        expect(setsOf(exercisesForVariant(t, 'short'))).toBeLessThan(full);
        const min = exercisesForVariant(t, 'minimum');
        expect(min.length).toBeGreaterThanOrEqual(1);
        expect(setsOf(min)).toBeGreaterThanOrEqual(2);
      }
    }
  });
});
