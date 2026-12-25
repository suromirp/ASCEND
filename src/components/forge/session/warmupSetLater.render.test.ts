import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './exerciseBlock/ExerciseBlock';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { WorkoutExercise, WorkoutRow } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import type { BlockActions } from './forgeWorkoutHelpers';

vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../exercises/ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// Rendered without a DOM, with a made-up training.
const profile = resolveStrengthSettings(undefined).profile;
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;
const warm = (over: Partial<WorkoutRow> = {}): WorkoutRow => ({ id: 'lp:w0', kind: 'warmup', target: { weightKg: 95, repsLow: 4, repsHigh: 4 }, weightKg: 95, reps: 4, done: false, ...over });
const work = (i: number): WorkoutRow => ({ id: `lp:s${i}`, kind: 'work', target: { weightKg: 140, repsLow: 6, repsHigh: 8, rir: 2 }, weightKg: 140, reps: 7, done: false });
const legPress = (rows: WorkoutRow[], warmFrom?: string): WorkoutExercise => ({ slot: 'lp', exerciseId: 'leg-press', name: 'Pin-Loaded Leg Press', known: true, rows, restSec: 150, timed: false, ...(warmFrom ? { warmFrom } : {}) });
const LINE = 'Je benen zijn warm van de Barbell Back Squat. Twijfel je over de stoel of het gewicht, doe hem dan.';

function block(ex: WorkoutExercise, readOnly = false, warmNow = true, name = ex.warmFrom): string {
  return renderToStaticMarkup(createElement(ExerciseBlock, { ex, warmName: warmNow ? name : undefined, first: false, readOnly, field: null, selected: false, folded: false, profile, showPlates: false, rirAsValue: false, swipeOn: false, act }));
}

describe('warm-up set later in the block', () => {
  it('muted, with one sentence under the set, and the check stays a tap target', () => {
    const html = block(legPress([warm({ warmAlready: true }), work(0), work(1)], 'Barbell Back Squat'));
    expect(html).toContain('opacity:0.55');
    expect(html.match(new RegExp(LINE, 'g'))).toHaveLength(1);
    expect(html).toContain('aria-label="Set W gedaan"');
  });
  it('ticked: simply done, without sentence', () => {
    const html = block(legPress([warm({ warmAlready: true, done: true }), work(0)], 'Barbell Back Squat'));
    expect(html).not.toContain('opacity:0.55');
    expect(html).not.toContain('Twijfel je over');
  });
  it('without warmFrom: the normal warm-up set, not muted and without sentence', () => {
    const html = block(legPress([warm(), work(0)]));
    expect(html).toContain('opacity:0.78');
    expect(html).not.toContain('opacity:0.55');
    expect(html).not.toContain('Twijfel je over');
  });
  it('source not yet done or swapped (warmNow off): normal warm-up set, without sentence', () => {
    const html = block(legPress([warm({ warmAlready: true }), work(0)], 'Barbell Back Squat'), false, false);
    expect(html).toContain('opacity:0.78');
    expect(html).not.toContain('opacity:0.55');
    expect(html).not.toContain('Twijfel je over');
  });
  it('ForgeWorkout passes on the source from the engine', () => {
    const src = import.meta.glob<string>(['./forgeWorkout/ForgeWorkout.tsx'], { query: '?raw', import: 'default', eager: true })['./forgeWorkout/ForgeWorkout.tsx'];
    expect(src).toContain('warmName={warmSourceNow(workout, ex)}');
  });
  it('after a swap on the same pattern the sentence names the new exercise', () => {
    const html = block(legPress([warm({ warmAlready: true }), work(0)], 'Barbell Back Squat'), false, true, 'Hack Squat');
    expect(html).toContain('opacity:0.55');
    expect(html).toContain('Je benen zijn warm van de Hack Squat.');
  });
  it('in the logbook (read only) no sentence', () => {
    expect(block(legPress([warm({ warmAlready: true }), work(0)], 'Barbell Back Squat'), true)).not.toContain('Twijfel je over');
  });
});
