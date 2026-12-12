import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './ExerciseBlock';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import type { WorkoutExercise } from '../../engine/forgeWorkout';
import type { BlockActions } from './forgeWorkoutHelpers';
import workoutSource from './ForgeWorkout.tsx?raw';

vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// I-398: Forge zet zwaarder zelf. In de rij het nieuwe gewicht met een pijl en het oude doorgestreept, een kleine
// markering bij de oefening, Ongedaan maken met icoon, de reden alleen na een tik. Nagemaakte getallen.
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

describe('Zelf zetten in de setrijen (I-398)', () => {
  it('toont per gezette set het oude gewicht doorgestreept met een pijl, en Ongedaan maken', () => {
    const out = html({ raisedView: view });
    expect(out.match(/data-testid="forge-zwaarder-gezet"/g)).toHaveLength(2);
    expect(out).toContain('line-through');
    expect(out).toContain('door Forge zwaarder gezet, was 45');
    expect(out).toContain('forge-zwaarder-markering');
    // Tikvlak minstens 44 bij 44: het teken is 26 breed, 12 erbij aan elke kant (Lookout).
    expect(out).toContain('before:-inset-x-3');
    expect(out).toContain('Ongedaan maken');
  });
  it('de reden staat er alleen na een tik op de markering', () => {
    expect(html({ raisedView: view })).not.toContain('Set 1: 18 met 3 over');
    expect(html({ raisedView: { ...view, reason: 'Set 1: 18 met 3 over, gevraagd 6 tot 10.' } })).toContain('Set 1: 18 met 3 over, gevraagd 6 tot 10.');
  });
  it('zonder zelf zetten niets, en alleen lezen ook niets', () => {
    expect(html({})).not.toContain('forge-zwaarder');
    expect(html({ raisedView: view, readOnly: true })).not.toContain('forge-zwaarder-markering');
  });
  it('de melding na een mislukte zwaardere set', () => {
    expect(html({ fellBackText: 'Te zwaar. De rest weer op 45 kg.' })).toContain('Te zwaar. De rest weer op 45 kg.');
  });
  it('geen zin in de training zelf: alleen de markering, geen voorstelregel', () => {
    const out = html({ raisedView: view });
    expect(out).not.toContain('Volgende sets');
    expect(out).not.toContain('>Zwaarder<');
  });
  it('Zelf zetten gaat via de stand Zelf zetten, de vraag alleen bij Eerst vragen', () => {
    expect(workoutSource).toContain("strength.heavierMode === 'zelf'");
    expect(workoutSource).toContain("strength.heavierMode === 'vragen'");
  });
});
