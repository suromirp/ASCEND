import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { exerciseById } from '../../../data/exercises';
import { correctExercise } from '../../../engine/forge/exercises/exerciseCorrection';
import type { SessionLog } from '../../../models/training';
import type { ExerciseSetLog } from '../../../models/sessionMeasures';

vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ refresh: () => undefined }) }));

const { ExerciseCorrectionSheet } = await import('./ExerciseCorrectionSheet');

const AT = '2026-11-30T19:00:00.000Z';
const entry = (exerciseId: string, exerciseName: string): ExerciseSetLog => ({ exerciseId, exerciseName, sets: [{ reps: 8, weightKg: 40, rir: 2 }] });
const log = (data: ExerciseSetLog[]): SessionLog => ({
  id: 'k1', templateId: 'tpl_strength_a', type: 'strength', completedDate: '2026-11-28', completedAt: '2026-11-28T18:00:00.000Z',
  variant: 'full', durationMinutes: 55, source: 'manual', strengthData: data,
});
const render = (l: SessionLog) => renderToStaticMarkup(createElement(ExerciseCorrectionSheet, { log: l, onClose: () => undefined }));

describe('Dit was eigenlijk for one exercise', () => {
  const corrected = correctExercise(log([entry('machine-chest-press', 'Machine Chest Press'), entry('lat-pulldown', 'Lat Pulldown')]), 0, 'bench-press', AT)!;
  // Another exercise has replaced the log since, so the correction no longer holds.
  const staleOne: SessionLog = { ...corrected, strengthData: [entry('dumbbell-row', 'Dumbbell Row')] };

  it('with an outdated correction Geldt niet meer and Terugzetten are there right away', () => {
    const html = render(staleOne);
    expect(html).toContain('Aanpassingen die niet meer gelden');
    expect(html).toContain('Geldt niet meer');
    expect(html).toContain('Terugzetten');
    expect(html).toContain(exerciseById('machine-chest-press')!.name);
    expect(html).toContain('Welke oefening?');
    expect(html).not.toContain('Zoek een oefening');
  });

  it('two exercises and an outdated correction: the list too, like the overview', () => {
    const html = render({ ...staleOne, strengthData: [entry('dumbbell-row', 'Dumbbell Row'), entry('pull-up', 'Pull-Up')] });
    expect(html).toContain('Geldt niet meer');
    expect(html).not.toContain('Zoek een oefening');
  });

  it('without an outdated correction the picker opens right away for one exercise', () => {
    const html = render(log([entry('dumbbell-row', 'Dumbbell Row')]));
    expect(html).toContain('Zoek een oefening');
    expect(html).not.toContain('Geldt niet meer');
  });
});
