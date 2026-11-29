import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { LeavePeriod } from '../../models/leave';
import type { SessionLog } from '../../models/training';
import type { WorkoutExercise } from '../../engine/forgeWorkout';
import { resolveStrengthSettings } from '../../engine/strengthSettings';

// Ruilen in Forge krijgt het verlof van de gebruiker mee (ForgeMenus.tsx#SwapSheet): zonder die doorgifte zegt de
// reden "vier weken" terwijl er drie meetelden. Nagemaakte gegevens.
const data: { leavePeriods: LeavePeriod[] } = { leavePeriods: [] };
const squat = { exerciseId: 'back-squat', exerciseName: 'Barbell Back Squat', sets: Array.from({ length: 4 }, () => ({ reps: 8, weightKg: 60, rir: 2 })) };
const logs: SessionLog[] = ['2026-10-07', '2026-10-14', '2026-10-21'].map((d, i) => ({ id: `l${i}`, templateId: 't', type: 'strength', completedDate: d, completedAt: `${d}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: [squat] }) as SessionLog);

vi.mock('../../state/AppDataContext', () => ({
  useAppData: () => ({
    trainingGoals: [{ id: 'g', name: 'Tocht', status: 'active', kind: 'trek_hut', requirements: [], createdAt: '', updatedAt: '' }],
    goalMilestones: new Set(['g']),
    sessionLogs: logs,
    leavePeriods: data.leavePeriods,
  }),
}));
vi.mock('./parts', async (orig) => ({ ...(await orig<typeof import('./parts')>()), ForgeSheet: ({ children }: { children: (close: () => void) => ReactNode }) => children(() => undefined) }));
vi.mock('../ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));
vi.mock('../motion', () => ({ useMotionMode: () => 'full' }));

const { SwapSheet } = await import('./ForgeMenus');
const strength = { ...resolveStrengthSettings(undefined), mountainMuscles: true };
const ex = { slot: 's', exerciseId: 'standing-calf-raise', name: 'Standing Calf Raise', known: true, rows: [], restSec: 120, timed: false } as unknown as WorkoutExercise;
const sheet = () => renderToStaticMarkup(createElement(SwapSheet, { ex, workout: [ex], strength, onPick: () => undefined, onClose: () => undefined }));

describe('Ruilen krijgt het verlof mee', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-02T10:00:00')); });
  afterEach(() => { vi.useRealTimers(); data.leavePeriods.length = 0; });

  it('zonder verlof vier weken, met een week vakantie zonder krachtwerk drie', () => {
    expect(sheet()).toContain('de laatste vier weken');
    data.leavePeriods.push({ id: 'v', kind: 'no_training', startDate: '2026-10-26', endDate: '2026-11-01' });
    const html = sheet();
    expect(html).toContain('de laatste drie weken');
    expect(html).not.toContain('de laatste vier weken');
  });
});
