import { describe, expect, it } from 'vitest';
import { exerciseById } from '../../../data/exercises';
import { FAMILY } from '../../../data/exerciseFamilies';
import { forgeSlotsFor } from './forgeSlots';
import { planWorkout } from './forgeWorkout/planExercise';
import type { PlanContext } from './forgeWorkout/planState';
import type { WorkoutExercise } from './forgeWorkout/workoutRow';
import { topMuscles } from '../muscles/muscleVolume';
import { resolveStrengthSettings } from '../program/strengthSettings/strengthSettings';
import {
  canAddExtra,
  canRemoveExtra,
  extraChoices,
  extraSlotId,
  extraSlotsFor,
  isExtraSlot,
  canPickExtra,
  MAX_SESSION_EXTRAS,
  moreQuestion,
  moreQuestionText,
  normalizeSessionExtras,
  planExtra,
  sessionSlotsWith,
  stepTarget,
  takenIds,
  withMoreAccepted,
} from './sessionExtras';
import { MAX_ADDED_TEMPLATES } from './addedExercises';

// A made-up training.
const ctx: PlanContext = { logs: [], templates: [], bodyKg: 80, settings: resolveStrengthSettings(undefined), date: '2026-12-01', modelOn: true };
const row = (kind: 'work' | 'warmup', done: boolean) => ({ id: `${kind}${done}`, kind, done });
const ex = (slot: string, exerciseId: string, rows: { kind: string; done: boolean }[]) => ({ slot, exerciseId, rows });

describe('exercise added: the list in the draft', () => {
  it('only known exercises, no duplicates, at most the maximum', () => {
    expect(normalizeSessionExtras(['face-pull', 'face-pull', 'bestaat-niet', 3])).toEqual(['face-pull']);
    expect(normalizeSessionExtras('face-pull')).toEqual([]);
    expect(normalizeSessionExtras(undefined)).toEqual([]);
    const many = ['face-pull', 'dumbbell-curl', 'plank', 'dead-bug', 'side-plank', 'pallof-press'];
    expect(normalizeSessionExtras(many)).toHaveLength(MAX_SESSION_EXTRAS);
    expect(canAddExtra(many.slice(0, MAX_SESSION_EXTRAS))).toBe(false);
    expect(canAddExtra(['face-pull'])).toBe(true);
  });

  it('an own place with role Extra and the prescription of an addition', () => {
    const [slot] = extraSlotsFor(['dumbbell-curl']);
    expect(slot).toMatchObject({ id: 'erbij:dumbbell-curl', priority: 'optional', sets: 3, reps: '10-12' });
    expect(isExtraSlot(slot.id)).toBe(true);
    expect(isExtraSlot('plus:dumbbell-curl')).toBe(false);
    expect(extraSlotsFor(['tibialis-raise'])[0].reps).toBe('15-20');
  });
});

describe('exercise added: planning', () => {
  it('as last exercise, with the fatigue and the warm-up of what comes before', () => {
    const template = { id: 'leg', exercises: [{ id: 'back-squat', exerciseName: 'Barbell Back Squat', sets: 3, reps: '5', priority: 'core' as const }] };
    const workout = planWorkout(template.exercises, ctx);
    const added = planExtra('goblet-squat', ctx, workout)!;
    expect(added.slot).toBe(extraSlotId('goblet-squat'));
    expect(added.exerciseId).toBe('goblet-squat');
    // The same as when Forge plans the whole training with the exercise behind it, which is how a draft reopens.
    const whole = planWorkout([...template.exercises, ...extraSlotsFor(['goblet-squat'])], ctx);
    expect(added).toEqual(whole.at(-1));
  });

  it('removing only while nothing is ticked, and only an added exercise', () => {
    expect(canRemoveExtra({ slot: 'erbij:plank', rows: [] })).toBe(true);
    expect(canRemoveExtra({ slot: 'erbij:plank', rows: [{ done: true } as WorkoutExercise['rows'][number]] })).toBe(false);
    expect(canRemoveExtra({ slot: 'plus:plank', rows: [] })).toBe(false);
  });

  it('the plan does not change: the training itself does not have the exercise', () => {
    const template = { id: 'leg', exercises: [{ id: 'back-squat', exerciseName: 'Barbell Back Squat', sets: 3, reps: '5', priority: 'core' as const }] };
    const before = forgeSlotsFor(template as never, undefined, '2026-12-01');
    extraSlotsFor(['goblet-squat']);
    expect(forgeSlotsFor(template as never, undefined, '2026-12-01')).toEqual(before);
  });
});

describe('exercise added: searching', () => {
  it('first the family, then the same main muscle, never what is already there', () => {
    const { near, rest } = extraChoices(['back-squat']);
    const ids = near.map((e) => e.id);
    expect(ids).not.toContain('back-squat');
    expect(rest.map((e) => e.id)).not.toContain('back-squat');
    const firstOther = ids.findIndex((id) => FAMILY.get(id) !== 'squat');
    expect(ids.slice(0, firstOther).every((id) => FAMILY.get(id) === 'squat')).toBe(true);
    expect(ids).toContain('front-squat');
    const squatMuscles = topMuscles(exerciseById('back-squat')!);
    for (const e of near.slice(firstOther)) expect(topMuscles(e).some((m) => squatMuscles.includes(m))).toBe(true);
    for (const e of rest) expect(topMuscles(e).some((m) => squatMuscles.includes(m))).toBe(false);
  });

  it('a search word searches on name and other name, ignoring capitals', () => {
    const { near, rest } = extraChoices(['back-squat'], 'CURL');
    const all = [...near, ...rest];
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((e) => [e.name, ...e.aliases].some((n) => n.toLowerCase().includes('curl')))).toBe(true);
    expect(extraChoices([], 'qqqzzz')).toEqual({ near: [], rest: [] });
  });
});

describe('after Afronden: Vaker in deze training?', () => {
  const ids = ['upper', 'lower'];
  it('only an added exercise with a ticked working set', () => {
    expect(moreQuestion([ex('erbij:face-pull', 'face-pull', [row('warmup', true), row('work', false)])], undefined, 'upper', ids)).toBeUndefined();
    expect(moreQuestion([ex('bench', 'bench-press', [row('work', true)])], undefined, 'upper', ids)).toBeUndefined();
    const q = moreQuestion([ex('erbij:face-pull', 'face-pull', [row('work', true)])], undefined, 'upper', ids)!;
    expect(q.fits.map((e) => e.id)).toEqual(['face-pull']);
    expect(q.full).toEqual([]);
    expect(moreQuestionText(q).sub).toBe(`Ja zet ${exerciseById('face-pull')!.name} voortaan achter deze training. Nee laat je plan zoals het is.`);
  });

  it('Ja is the existing addition; Nee changes nothing', () => {
    const workout = [ex('erbij:face-pull', 'face-pull', [row('work', true)])];
    const q = moreQuestion(workout, undefined, 'upper', ids)!;
    expect(withMoreAccepted(undefined, 'upper', ids, q).addedExercises).toEqual({ upper: ['face-pull'] });
    // Already there as an addition: nothing to ask.
    expect(moreQuestion(workout, { addedExercises: { upper: ['face-pull'] } }, 'upper', ids)).toBeUndefined();
    // A training that no longer exists: no question.
    expect(moreQuestion(workout, undefined, 'weg', ids)).toBeUndefined();
  });

  it('full (three additions): saying honestly that it does not fit, without Ja', () => {
    const model = { addedExercises: { upper: ['plank', 'dead-bug', 'side-plank'] } };
    const q = moreQuestion([ex('erbij:face-pull', 'face-pull', [row('work', true)])], model, 'upper', ids)!;
    expect(q.fits).toEqual([]);
    expect(q.full.map((e) => e.id)).toEqual(['face-pull']);
    expect(moreQuestionText(q).fullLine).toBe(`Deze training heeft al 3 toevoegingen. ${exerciseById('face-pull')!.name} past er niet meer bij.`);
    expect(withMoreAccepted(model, 'upper', ids, q)).toEqual(model);
  });

  it('with room for one of two: the first fits, the second does not', () => {
    const model = { addedExercises: { upper: ['plank', 'dead-bug'] } };
    const q = moreQuestion([ex('erbij:face-pull', 'face-pull', [row('work', true)]), ex('erbij:dumbbell-curl', 'dumbbell-curl', [row('work', true)])], model, 'upper', ids)!;
    expect(q.fits.map((e) => e.id)).toEqual(['face-pull']);
    expect(q.full.map((e) => e.id)).toEqual(['dumbbell-curl']);
    expect(withMoreAccepted(model, 'upper', ids, q).addedExercises).toEqual({ upper: ['plank', 'dead-bug', 'face-pull'] });
  });
});

describe('swapping an added exercise', () => {
  const swapped = [ex('erbij:face-pull', 'dumbbell-curl', [row('work', true)])];
  it('the question names what you really did, and Ja puts that one in', () => {
    const q = moreQuestion(swapped, undefined, 'upper', ['upper'])!;
    expect(q.fits.map((e) => e.id)).toEqual(['dumbbell-curl']);
    expect(withMoreAccepted(undefined, 'upper', ['upper'], q).addedExercises).toEqual({ upper: ['dumbbell-curl'] });
  });
  it('the exercise of the place stays taken: no second place erbij:X', () => {
    expect(takenIds(swapped, ['face-pull'])).toEqual(['dumbbell-curl', 'face-pull']);
    expect(canPickExtra('face-pull', swapped, ['face-pull'])).toBe(false);
    expect(canPickExtra('plank', swapped, ['face-pull'])).toBe(true);
    const { near, rest } = extraChoices(takenIds(swapped, ['face-pull']));
    expect([...near, ...rest].map((e) => e.id)).not.toContain('face-pull');
  });
  it('two places with the same exercise: once in the question', () => {
    const q = moreQuestion([...swapped, ex('erbij:dumbbell-curl', 'dumbbell-curl', [row('work', true)])], undefined, 'upper', ['upper'])!;
    expect(q.fits.map((e) => e.id)).toEqual(['dumbbell-curl']);
  });
});

describe('Stap lichter and zwaarder on an added exercise', () => {
  const workout = [...planWorkout([], ctx), planExtra('goblet-squat', ctx, [])!];
  it('with the added exercises the step finds the prescription; without not (the bug)', () => {
    expect(stepTarget([], workout, 'erbij:goblet-squat', 'front-squat')).toBeUndefined();
    const step = stepTarget(sessionSlotsWith([], ['goblet-squat']), workout, 'erbij:goblet-squat', 'front-squat')!;
    expect(step.prescription.id).toBe('erbij:goblet-squat');
    expect(step.to).toBe('front-squat');
    // Back to the own exercise of the slot.
    expect(stepTarget(sessionSlotsWith([], ['goblet-squat']), workout, 'erbij:goblet-squat', 'goblet-squat')!.to).toBeNull();
  });
  it('with Lichter the added exercises are lighter too', () => {
    const plain = sessionSlotsWith([], ['goblet-squat']);
    expect(sessionSlotsWith([], ['goblet-squat'], 'standaard')).not.toEqual(plain);
  });
});

describe('after Afronden: honest text when it does not fit', () => {
  it('twenty other trainings with additions: says that, not "al 3 toevoegingen"', () => {
    const ids = Array.from({ length: MAX_ADDED_TEMPLATES }, (_, i) => `t${i}`);
    const model = { addedExercises: Object.fromEntries(ids.map((id) => [id, ['plank']])) };
    const q = moreQuestion([ex('erbij:face-pull', 'face-pull', [row('work', true)])], model, 'upper', [...ids, 'upper'])!;
    expect(q.fits).toEqual([]);
    expect(q.fullBecause).toBe('trainingen');
    const text = moreQuestionText(q);
    expect(text.fullLine).toBe(`Je hebt al bij ${MAX_ADDED_TEMPLATES} trainingen oefeningen toegevoegd. ${exerciseById('face-pull')!.name} past er niet meer bij.`);
    expect(text.title).toBe('Er past niets meer bij');
  });
  it('full in this training: the title says full', () => {
    const q = moreQuestion([ex('erbij:face-pull', 'face-pull', [row('work', true)])], { addedExercises: { upper: ['plank', 'dead-bug', 'side-plank'] } }, 'upper', ['upper'])!;
    expect(q.fullBecause).toBe('training');
    expect(moreQuestionText(q).title).toBe('Deze training is vol');
  });
  it('already in the plan of the training (dropped today): no addition, but it is said', () => {
    const planSlots = [{ id: 'back-squat', exerciseName: 'Barbell Back Squat' }, { id: 'face-pull', exerciseName: 'Face Pull' }];
    const q = moreQuestion([ex('erbij:face-pull', 'face-pull', [row('work', true)])], undefined, 'upper', ['upper'], planSlots)!;
    expect(q.fits).toEqual([]);
    expect(q.inPlan.map((e) => e.id)).toEqual(['face-pull']);
    expect(withMoreAccepted(undefined, 'upper', ['upper'], q)).toEqual({});
    const text = moreQuestionText(q);
    expect(text.title).toBe('Hoort er al bij');
    expect(text.planLine).toBe(`${exerciseById('face-pull')!.name} hoort al bij deze training.`);
  });
});
