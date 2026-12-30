import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { LeavePeriod } from '../../../models/leave';
import type { SessionLog } from '../../../models/training';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';

// Swapping must pass the leave of the user, or the reason says "vier weken" while only three counted. Made-up data.
const data: { leavePeriods: LeavePeriod[] } = { leavePeriods: [] };
const squat = { exerciseId: 'back-squat', exerciseName: 'Barbell Back Squat', sets: Array.from({ length: 4 }, () => ({ reps: 8, weightKg: 60, rir: 2 })) };
const logs: SessionLog[] = ['2026-10-07', '2026-10-14', '2026-10-21'].map((d, i) => ({ id: `l${i}`, templateId: 't', type: 'strength', completedDate: d, completedAt: `${d}T18:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', strengthData: [squat] }) as SessionLog);

vi.mock('../../../state/AppDataContext', () => ({
  useAppData: () => ({
    trainingGoals: [{ id: 'g', name: 'Tocht', status: 'active', kind: 'trek_hut', requirements: [], createdAt: '', updatedAt: '' }],
    goalMilestones: new Set(['g']),
    sessionLogs: logs,
    leavePeriods: data.leavePeriods,
  }),
}));
vi.mock('./parts', async (orig) => ({ ...(await orig<typeof import('./parts')>()), ForgeSheet: ({ children }: { children: (close: () => void) => ReactNode }) => children(() => undefined) }));
vi.mock('../exercises/ExerciseArtButton', () => ({ ExerciseArtButton: () => null }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));

const { ExerciseMenuSheet, SwapSheet } = await import('./ForgeMenus');
const strength = { ...resolveStrengthSettings(undefined), mountainMuscles: true };
const ex = { slot: 's', exerciseId: 'standing-calf-raise', name: 'Standing Calf Raise', known: true, rows: [], restSec: 120, timed: false } as unknown as WorkoutExercise;
const sheet = () => renderToStaticMarkup(createElement(SwapSheet, { ex, workout: [ex], strength, onPick: () => undefined, onClose: () => undefined }));

describe('Ruilen gets the leave along', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-02T10:00:00')); });
  afterEach(() => { vi.useRealTimers(); data.leavePeriods.length = 0; });

  it('without leave four weeks, with a week of vacation without strength work three', () => {
    expect(sheet()).toContain('de laatste vier weken');
    data.leavePeriods.push({ id: 'v', kind: 'no_training', startDate: '2026-10-26', endDate: '2026-11-01' });
    const html = sheet();
    expect(html).toContain('de laatste drie weken');
    expect(html).not.toContain('de laatste vier weken');
  });
});

describe('Ruilen with a ticked set', () => {
  const ticked = { ...ex, rows: [{ id: 'a', kind: 'work', done: true, target: {} }] } as unknown as WorkoutExercise;
  const nothing = () => undefined;
  const menu = (onAddInstead?: () => void) => renderToStaticMarkup(createElement(ExerciseMenuSheet, {
    ex: ticked, workout: [ticked], effSlots: [], readOnly: false, preview: false, templateId: 't', settings: {} as never, strength,
    onSwapBack: nothing, onPickSwap: nothing, onAddInstead, onSuperset: nothing, onStopSuperset: nothing, onNote: nothing, onArt: nothing, onFill: nothing,
    onAddOn: nothing, onGear: nothing, onRemoveAdded: nothing, onRemoveLeftOut: nothing, onUndoStep: async () => undefined, onUndoBlockSwap: async () => undefined,
    onAddSet: nothing, onTickAll: nothing, onRemoveLast: nothing, onRestSeconds: nothing, onStartRest: nothing, onClose: nothing,
  }));

  it('stays in the menu and says why', () => {
    expect(menu(nothing)).toContain('Ruilen kan niet meer na een vinkje.');
    expect(menu()).toContain('dus ruilen kan niet meer');
  });
});
