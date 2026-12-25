import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExerciseBlock } from './exerciseBlock/ExerciseBlock';
import type { BlockActions } from './forgeWorkoutHelpers';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { addedSlotsFor } from '../../../engine/forge/session/addedExercises';
import { planExercise } from '../../../engine/forge/session/forgeWorkout/planExercise';
import { planState, type PlanContext } from '../../../engine/forge/session/forgeWorkout/planState';

vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../exercises/ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));

// A balance exercise from the mountain proposal is in the template as 3 times "4-6". Forge must show it as a hold in
// seconds, never as 4 to 6 reps. Made-up data.
const settings = resolveStrengthSettings(undefined);
const ctx: PlanContext = { logs: [], templates: [], program: null, bodyKg: 75, settings, date: '2026-11-20', modelOn: true };
const act = new Proxy({}, { get: () => () => undefined }) as BlockActions;

describe('a hold with reps 4-6 in Forge', () => {
  for (const id of ['single-leg-stance', 'single-leg-stance-eyes-closed', 'single-leg-stance-cushion']) {
    it(`${id}: seconds in the row, no reps and no weight`, () => {
      const slot = addedSlotsFor({ addedExercises: { tpl_lower_a: [id] } }, 'tpl_lower_a')[0];
      expect(slot.reps).toBe('4-6');
      const ex = planExercise(slot, ctx, planState(ctx));
      const html = renderToStaticMarkup(createElement(ExerciseBlock, { ex, first: true, readOnly: false, field: null, selected: false, folded: false, profile: settings.profile, showPlates: false, rirAsValue: false, swipeOn: false, act }));
      const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
      // Three sets of 10 seconds, with the column in seconds.
      expect(text.match(/\b10 sec\b/g)).toHaveLength(3);
      expect(text).toContain(' sec ');
      expect(text).not.toContain('4-6');
      expect(html).not.toContain('aria-label="Herhalingen');
      expect(text).not.toMatch(/\bkg\b/);
    });
  }
});
