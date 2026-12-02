import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { planWorkout, type PlanContext, type WorkoutExercise } from '../../engine/forgeWorkout';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import { extraSlotId, planExtra, planWithExtras, questionAfterSave } from '../../engine/sessionExtras';
import { AddExtraButton } from './ExtraSheets';
import { draftExtraField, draftFromStore, DRAFT_VERSION, sessionExtrasOf } from './forgeDraft';

vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));

// I-237: een oefening erbij, alleen in deze sessie. Het concept draagt de lijst, zodat hij herladen overleeft.
// Nagemaakte training, geen echte data.
const ctx: PlanContext = { logs: [], templates: [], bodyKg: 80, settings: resolveStrengthSettings(undefined), date: '2026-12-01', modelOn: true };
const slots = [{ id: 'back-squat', exerciseName: 'Barbell Back Squat', sets: 3, reps: '5', priority: 'core' as const }];
const tickWork = (ex: WorkoutExercise): WorkoutExercise => ({ ...ex, rows: ex.rows.map((r) => (r.kind === 'warmup' ? r : { ...r, done: true })) });

// Zo schrijft useForgeDraft het concept en zo leest Forge het terug: door JSON, zoals localStorage.
function reload(extra: string[], exercises: WorkoutExercise[]) {
  const stored = JSON.parse(JSON.stringify({ v: DRAFT_VERSION, savedAt: 1, startedAt: 1, exercises, ...draftExtraField(extra) }));
  return draftFromStore(stored);
}

describe('oefening erbij in Forge', () => {
  it('het concept: alleen bekende oefeningen, zonder veld geen', () => {
    expect(sessionExtrasOf(undefined)).toEqual([]);
    expect(sessionExtrasOf({})).toEqual([]);
    expect(sessionExtrasOf({ extra: ['plank', 'bestaat-niet', 'plank'] })).toEqual(['plank']);
    expect(draftExtraField([])).toEqual({});
  });

  it('herladen: het concept draagt de lijst en het openen plant de oefening weer achter de training', () => {
    const before = planWorkout(slots, ctx);
    const added = planExtra('goblet-squat', ctx, before)!;
    const restored = reload(['goblet-squat'], [...before, added]);
    const extras = sessionExtrasOf(restored);
    expect(extras).toEqual(['goblet-squat']);
    const reopened = planWithExtras(slots, extras, ctx);
    expect(reopened.map((e) => e.slot)).toEqual(['back-squat', extraSlotId('goblet-squat')]);
    expect(reopened.at(-1)).toEqual(added);
    // Zonder oefening erbij is het concept zoals voorheen: geen veld.
    expect(reload([], before)).not.toHaveProperty('extra');
  });

  it('de vraag komt alleen na een gelukt log, niet bij alleen kijken', () => {
    const workout = [...planWorkout(slots, ctx), tickWork(planExtra('face-pull', ctx, planWorkout(slots, ctx))!)];
    const args = [workout, undefined, 'leg', ['leg'], slots] as const;
    expect(questionAfterSave(false, false, ...args)).toBeUndefined();
    expect(questionAfterSave(true, true, ...args)).toBeUndefined();
    expect(questionAfterSave(true, false, ...args)?.fits.map((e) => e.id)).toEqual(['face-pull']);
  });

  it('de knop: volle rij met rand, tikdoel minstens 44 px, zonder hoofdletters', () => {
    const html = renderToStaticMarkup(createElement(AddExtraButton, { onClick: () => undefined }));
    expect(html).toContain('min-h-[48px]');
    expect(html).toContain('Oefening erbij');
    expect(html).not.toContain('uppercase');
    expect(html).toContain('w-full');
    expect(html).toContain('border');
  });
});
