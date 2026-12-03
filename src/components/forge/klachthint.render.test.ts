import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './ExerciseBlock';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import type { WorkoutExercise } from '../../engine/forgeWorkout';
import type { BlockActions } from './forgeWorkoutHelpers';

vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// I-258: de hint bij een klacht staat open in beeld, met Ruilen ernaast; zonder hint niets.
const profile = resolveStrengthSettings(undefined).profile;
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;
const bench: WorkoutExercise = {
  slot: 'bp', exerciseId: 'bench-press', name: 'Barbell Bench Press', known: true, restSec: 180, timed: false,
  rows: [{ id: 'r0', kind: 'work', target: { weightKg: 60, repsLow: 5, repsHigh: 5, rir: 2 }, weightKg: 60, reps: 5, done: false }],
};
const html = (extra: Record<string, unknown>) => renderToStaticMarkup(createElement(ExerciseBlock, { ex: bench, first: true, readOnly: false, field: null, selected: false, folded: false, profile, showPlates: false, rirAsValue: false, swipeOn: false, act, ...extra }));

describe('hint bij een klacht in Forge', () => {
  it('toont de tekst en Ruilen, niet achter een tik', () => {
    const out = html({ painHint: { text: 'Pijn aan je schouder rechts. Ga lichter, stop bij pijn, of ruil.', serious: false } });
    expect(out).toContain('forge-klachthint');
    expect(out).toContain('Pijn aan je schouder rechts');
    expect(out).toContain('>Ruilen<');
  });
  it('laat Ernstig er duidelijker uitzien dan Matig (I-275)', () => {
    const matig = html({ painHint: { text: 'Pijn aan je schouder rechts. Ga lichter, stop bij pijn, of ruil.', serious: false } });
    const ernstig = html({ painHint: { text: 'Pijn aan je schouder rechts, meer dan 5. Sla dit liever over of ruil.', serious: true } });
    expect(matig).not.toContain('data-ernstig');
    expect(ernstig).toContain('data-ernstig="ja"');
    expect(ernstig).toContain('font-semibold');
    expect(ernstig).toContain('border-l-4');
  });
  it('zonder klacht geen hint', () => {
    expect(html({})).not.toContain('forge-klachthint');
  });
});
