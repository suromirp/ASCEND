import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './exerciseBlock/ExerciseBlock';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import type { BlockActions } from './forgeWorkoutHelpers';

vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../exercises/ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// The hint at a complaint is in view with the button to swap beside it; without a hint there is nothing.
const profile = resolveStrengthSettings(undefined).profile;
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;
const bench: WorkoutExercise = {
  slot: 'bp', exerciseId: 'bench-press', name: 'Barbell Bench Press', known: true, restSec: 180, timed: false,
  rows: [{ id: 'r0', kind: 'work', target: { weightKg: 60, repsLow: 5, repsHigh: 5, rir: 2 }, weightKg: 60, reps: 5, done: false }],
};
const html = (extra: Record<string, unknown>) => renderToStaticMarkup(createElement(ExerciseBlock, { ex: bench, first: true, readOnly: false, field: null, selected: false, folded: false, profile, showPlates: false, rirAsValue: false, swipeOn: false, act, ...extra }));

describe('hint for a complaint in Forge', () => {
  it('shows the text and Ruilen, not behind a tap', () => {
    const out = html({ painHint: { text: 'Pijn aan je schouder rechts. Ga lichter, stop bij pijn, of ruil.', serious: false } });
    expect(out).toContain('forge-klachthint');
    expect(out).toContain('Pijn aan je schouder rechts');
    expect(out).toContain('>Ruilen<');
  });
  it('makes Ernstig look clearer than Matig', () => {
    const moderate = html({ painHint: { text: 'Pijn aan je schouder rechts. Ga lichter, stop bij pijn, of ruil.', serious: false } });
    const serious = html({ painHint: { text: 'Pijn aan je schouder rechts, meer dan 5. Sla dit liever over of ruil.', serious: true } });
    expect(moderate).not.toContain('data-serious');
    expect(serious).toContain('data-serious="ja"');
    expect(serious).toContain('font-semibold');
    expect(serious).toContain('border-l-4');
  });
  it('without a complaint no hint', () => {
    expect(html({})).not.toContain('forge-klachthint');
  });
});
