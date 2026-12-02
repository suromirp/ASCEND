import { describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { exerciseById } from '../data/exercises';
import { correctExercise } from '../engine/exerciseCorrection';
import type { ExerciseSetLog, SessionLog } from '../models/training';

// I-292: bij een log met één oefening opent "Dit was eigenlijk" niet meteen de kiezer als er een verouderde
// correctie is; dan staat Geldt niet meer / Terugzetten er. Zonder verouderde correctie opent de kiezer meteen.
vi.mock('./Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('./motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../state/AppDataContext', () => ({ useAppData: () => ({ refresh: () => undefined }) }));

const { ExerciseCorrectionSheet } = await import('./ExerciseCorrectionSheet');

const AT = '2026-11-30T19:00:00.000Z';
const entry = (exerciseId: string, exerciseName: string): ExerciseSetLog => ({ exerciseId, exerciseName, sets: [{ reps: 8, weightKg: 40, rir: 2 }] });
const log = (data: ExerciseSetLog[]): SessionLog => ({
  id: 'k1', templateId: 'tpl_strength_a', type: 'strength', completedDate: '2026-11-28', completedAt: '2026-11-28T18:00:00.000Z',
  variant: 'full', durationMinutes: 55, source: 'manual', strengthData: data,
});
const render = (l: SessionLog) => renderToStaticMarkup(createElement(ExerciseCorrectionSheet, { log: l, onClose: () => undefined }));

describe('Dit was eigenlijk bij één oefening', () => {
  const corrected = correctExercise(log([entry('machine-chest-press', 'Machine Chest Press'), entry('lat-pulldown', 'Lat Pulldown')]), 0, 'bench-press', AT)!;
  // Het log werd intussen vervangen door één andere oefening: de correctie geldt niet meer.
  const staleOne: SessionLog = { ...corrected, strengthData: [entry('dumbbell-row', 'Dumbbell Row')] };

  it('met een verouderde correctie staat Geldt niet meer en Terugzetten er direct', () => {
    const html = render(staleOne);
    expect(html).toContain('Aanpassingen die niet meer gelden');
    expect(html).toContain('Geldt niet meer');
    expect(html).toContain('Terugzetten');
    expect(html).toContain(exerciseById('machine-chest-press')!.name);
    expect(html).toContain('Welke oefening?');
    expect(html).not.toContain('Zoek een oefening');
  });

  it('twee oefeningen en een verouderde correctie: ook de lijst, zoals het overzicht', () => {
    const html = render({ ...staleOne, strengthData: [entry('dumbbell-row', 'Dumbbell Row'), entry('pull-up', 'Pull-Up')] });
    expect(html).toContain('Geldt niet meer');
    expect(html).not.toContain('Zoek een oefening');
  });

  it('zonder verouderde correctie opent de kiezer meteen bij één oefening', () => {
    const html = render(log([entry('dumbbell-row', 'Dumbbell Row')]));
    expect(html).toContain('Zoek een oefening');
    expect(html).not.toContain('Geldt niet meer');
  });
});
