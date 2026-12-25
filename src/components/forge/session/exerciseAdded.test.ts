import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { planWorkout } from '../../../engine/forge/session/forgeWorkout/planExercise';
import type { PlanContext } from '../../../engine/forge/session/forgeWorkout/planState';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { extraSlotId, planExtra, planWithExtras, questionAfterSave } from '../../../engine/forge/session/sessionExtras';
import { AddExtraButton } from './ExtraSheets';
import { draftExtraField, draftFromStore, DRAFT_VERSION, sessionExtrasOf } from './forgeDraft';

vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));

// The draft carries the list, so that an added exercise survives a reload. A made-up training.
const ctx: PlanContext = { logs: [], templates: [], bodyKg: 80, settings: resolveStrengthSettings(undefined), date: '2026-12-01', modelOn: true };
const slots = [{ id: 'back-squat', exerciseName: 'Barbell Back Squat', sets: 3, reps: '5', priority: 'core' as const }];
const tickWork = (ex: WorkoutExercise): WorkoutExercise => ({ ...ex, rows: ex.rows.map((r) => (r.kind === 'warmup' ? r : { ...r, done: true })) });

// This is how `useForgeDraft` writes the draft and how Forge reads it back: through JSON, like localStorage.
function reload(extra: string[], exercises: WorkoutExercise[]) {
  const stored = JSON.parse(JSON.stringify({ v: DRAFT_VERSION, savedAt: 1, startedAt: 1, exercises, ...draftExtraField(extra) }));
  return draftFromStore(stored);
}

describe('exercise added in Forge', () => {
  it('the draft: only known exercises, without the field none', () => {
    expect(sessionExtrasOf(undefined)).toEqual([]);
    expect(sessionExtrasOf({})).toEqual([]);
    expect(sessionExtrasOf({ extra: ['plank', 'bestaat-niet', 'plank'] })).toEqual(['plank']);
    expect(draftExtraField([])).toEqual({});
  });

  it('reload: the draft carries the list and opening plans the exercise after the training again', () => {
    const before = planWorkout(slots, ctx);
    const added = planExtra('goblet-squat', ctx, before)!;
    const restored = reload(['goblet-squat'], [...before, added]);
    const extras = sessionExtrasOf(restored);
    expect(extras).toEqual(['goblet-squat']);
    const reopened = planWithExtras(slots, extras, ctx);
    expect(reopened.map((e) => e.slot)).toEqual(['back-squat', extraSlotId('goblet-squat')]);
    expect(reopened.at(-1)).toEqual(added);
    // Without an added exercise the draft has no such field.
    expect(reload([], before)).not.toHaveProperty('extra');
  });

  it('the question only comes after a successful log, not when only looking', () => {
    const workout = [...planWorkout(slots, ctx), tickWork(planExtra('face-pull', ctx, planWorkout(slots, ctx))!)];
    const args = [workout, undefined, 'leg', ['leg'], slots] as const;
    expect(questionAfterSave(false, false, ...args)).toBeUndefined();
    expect(questionAfterSave(true, true, ...args)).toBeUndefined();
    expect(questionAfterSave(true, false, ...args)?.fits.map((e) => e.id)).toEqual(['face-pull']);
  });

  it('the button: full row with a border, tap target at least 44 px, without capitals', () => {
    const html = renderToStaticMarkup(createElement(AddExtraButton, { onClick: () => undefined }));
    expect(html).toContain('min-h-[48px]');
    expect(html).toContain('Oefening erbij');
    expect(html).not.toContain('uppercase');
    expect(html).toContain('w-full');
    expect(html).toContain('border');
  });
});
