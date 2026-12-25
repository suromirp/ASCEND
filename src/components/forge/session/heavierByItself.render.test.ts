import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './exerciseBlock/ExerciseBlock';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import type { BlockActions } from './forgeWorkoutHelpers';
import workoutSource from './forgeWorkout/tickActions.ts?raw';

vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../exercises/ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// Forge makes sets heavier itself: the new weight with an arrow and the old one struck through, and the reason only
// after a tap. Made-up numbers.
const profile = resolveStrengthSettings(undefined).profile;
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;
const target = { weightKg: 45, repsLow: 6, repsHigh: 10, rir: 2 };
const press: WorkoutExercise = {
  slot: 'cp', exerciseId: 'machine-chest-press', name: 'Borstpers', known: true, restSec: 120, timed: false,
  rows: [
    { id: 'r0', kind: 'work', target, weightKg: 45, reps: 18, rir: 3, done: true },
    { id: 'r1', kind: 'work', target, weightKg: 55, forgeKg: 55, reps: 9, forgeReps: 9, done: false },
    { id: 'r2', kind: 'work', target, weightKg: 52.5, forgeKg: 52.5, reps: 9, forgeReps: 9, done: false },
  ],
};
const html = (extra: Record<string, unknown>) => renderToStaticMarkup(createElement(ExerciseBlock, { ex: press, first: true, readOnly: false, field: null, selected: false, folded: false, profile, showPlates: false, rirAsValue: false, swipeOn: false, act, ...extra }));
const view = { from: { r1: 45, r2: 45 }, undo: true };

describe('Zelf zetten in the set rows', () => {
  it('shows per placed set the old weight struck through with an arrow, and Ongedaan maken', () => {
    const out = html({ raisedView: view });
    expect(out.match(/data-testid="forge-zwaarder-gezet"/g)).toHaveLength(2);
    expect(out).toContain('line-through');
    expect(out).toContain('door Forge zwaarder gezet, was 45');
    expect(out).toContain('forge-zwaarder-markering');
    // The button itself is at least 44 by 44; the pill inside it stays small.
    const button = /<button[^>]*data-testid="forge-zwaarder-markering"[^>]*>/.exec(out)?.[0];
    expect(button).toContain('h-11 min-w-11');
    expect(out).toContain('Ongedaan maken');
  });
  it('the reason is only there after a tap on the marking', () => {
    expect(html({ raisedView: view })).not.toContain('Set 1: 18 met 3 over');
    expect(html({ raisedView: { ...view, reason: 'Set 1: 18 met 3 over, gevraagd 6 tot 10.' } })).toContain('Set 1: 18 met 3 over, gevraagd 6 tot 10.');
  });
  it('without self-placing nothing, and read only nothing either', () => {
    expect(html({})).not.toContain('forge-zwaarder');
    expect(html({ raisedView: view, readOnly: true })).not.toContain('forge-zwaarder-markering');
  });
  it('the notice after a failed heavier set', () => {
    expect(html({ fellBackText: 'Te zwaar. De rest weer op 45 kg.' })).toContain('Te zwaar. De rest weer op 45 kg.');
  });
  it('no sentence in the training itself: only the marking, no proposal line', () => {
    const out = html({ raisedView: view });
    expect(out).not.toContain('Volgende sets');
    expect(out).not.toContain('>Zwaarder<');
  });
  it('Zelf zetten goes through the mode Zelf zetten, the question only with Eerst vragen', () => {
    expect(workoutSource).toContain("strength.heavierMode === 'zelf'");
    expect(workoutSource).toContain("strength.heavierMode === 'vragen'");
  });
});
