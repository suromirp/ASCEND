import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './ExerciseBlock';
import type { BlockActions } from './forgeWorkoutHelpers';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import { addedSlotsFor } from '../../engine/addedExercises';
import { planExercise, planState, type PlanContext } from '../../engine/forgeWorkout';

vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// Een evenwichtsoefening die Spieren voor de berg toevoegde staat in het sjabloon als 3 keer "4-6"
// (engine/addedExercises.ts). Forge toont haar als houding in seconden, nooit als 4 tot 6 herhalingen. Nagemaakt.
const settings = resolveStrengthSettings(undefined);
const ctx: PlanContext = { logs: [], templates: [], program: null, bodyKg: 75, settings, date: '2026-11-20', modelOn: true };
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;

describe('een houding met reps 4-6 in Forge', () => {
  for (const id of ['single-leg-stance', 'single-leg-stance-eyes-closed', 'single-leg-stance-cushion']) {
    it(`${id}: seconden in de rij, geen herhalingen en geen gewicht`, () => {
      const slot = addedSlotsFor({ addedExercises: { tpl_lower_a: [id] } }, 'tpl_lower_a')[0];
      expect(slot.reps).toBe('4-6');
      const ex = planExercise(slot, ctx, planState(ctx));
      const html = renderToStaticMarkup(createElement(ExerciseBlock, { ex, first: true, readOnly: false, field: null, selected: false, folded: false, profile: settings.profile, showPlates: false, rirAsValue: false, swipeOn: false, act }));
      const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      // Drie sets van 10 seconden, de kolom in seconden.
      expect(text.match(/\b10 sec\b/g)).toHaveLength(3);
      expect(text).toContain(' sec ');
      expect(text).not.toContain('4-6');
      expect(html).not.toContain('aria-label="Herhalingen');
      expect(text).not.toMatch(/\bkg\b/);
    });
  }
});
