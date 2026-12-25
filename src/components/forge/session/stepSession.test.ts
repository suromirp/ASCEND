import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import type { StepSwaps } from '../../../engine/goals/stepSwaps';
import type { SessionTemplate } from '../../../models/training';
import { sessionStepSwaps, type WorkoutDraft } from './forgeDraft';
import { saveWithLimit, stepUndoFrom } from './stepUndo';

// A made-up training: a push-up in slot p1, a bench press in p2.
const PUSH = { id: 'tpl_push', name: 'Duwen', type: 'strength', durationVariants: { full: 40, short: 25 }, exercises: [
  { id: 'p1', exerciseName: 'Push-Up', sets: 3, reps: '8-12', priority: 'core' },
  { id: 'p2', exerciseName: 'Bench Press', sets: 3, reps: '6-8', priority: 'core' },
] } as SessionTemplate;
const ACCEPTED: { stepSwaps: StepSwaps } = { stepSwaps: { tpl_push: { p1: { from: 'push-up', to: 'decline-push-up' } } } };

describe('a started session keeps its ladder steps, also after reload', () => {
  it('Akkoord, then tick off another exercise, then reopen: the place stays the old exercise', () => {
    // Opened without steps; the draft stores that as null, as `useForgeDraft` writes it.
    const opened = sessionStepSwaps(undefined, undefined);
    const draft = JSON.parse(JSON.stringify({ v: 1, savedAt: 1, startedAt: 1, column: 'target', stepSwaps: opened ?? null, exercises: [{ slot: 'p2', rows: [{ done: true }] }] })) as WorkoutDraft;
    // An "Akkoord" during the session puts the step into the strength model; then a reload.
    const reopened = sessionStepSwaps(draft, ACCEPTED.stepSwaps);
    expect(reopened).toBeUndefined();
    expect(forgeSlotsFor(PUSH, { ...ACCEPTED, stepSwaps: reopened }, '2026-11-20')[0].exerciseName).toBe('Push-Up');
    // A new session does see the step.
    expect(forgeSlotsFor(PUSH, { ...ACCEPTED, stepSwaps: sessionStepSwaps(undefined, ACCEPTED.stepSwaps) }, '2026-11-20')[0].exerciseName).toBe('Decline Push-Up');
  });

  it('a draft with a step keeps that step, even if you put it back in the meantime', () => {
    const draft = { stepSwaps: ACCEPTED.stepSwaps } as Pick<WorkoutDraft, 'stepSwaps'>;
    expect(forgeSlotsFor(PUSH, { stepSwaps: sessionStepSwaps(draft, undefined) }, '2026-11-20')[0].exerciseName).toBe('Decline Push-Up');
  });

  it('a draft from before this field takes the steps of now', () => {
    expect(sessionStepSwaps({} as Pick<WorkoutDraft, 'stepSwaps'>, ACCEPTED.stepSwaps)).toEqual(ACCEPTED.stepSwaps);
  });
});

describe('Terug naar ... in je plan', () => {
  afterEach(() => vi.useRealTimers());

  it('the row stays with its outcome, even if the storage removes the step right away', async () => {
    let model: { stepSwaps?: StepSwaps } = ACCEPTED;
    const ex = { slot: 'p1', exerciseId: 'decline-push-up' };
    // Fixed when the sheet opens.
    const captured = stepUndoFrom(model, 'tpl_push', ex);
    expect(captured).toBe('Push-Up');
    // Sets the state before the promise resolves, like the real one.
    const updateSettings = (next: { stepSwaps?: StepSwaps }) => {
      model = next;
      return Promise.resolve();
    };
    const result = await saveWithLimit(() => updateSettings({ stepSwaps: undefined }));
    expect(result).toBe('done');
    // Working it out again would take the row away; the fixed name stays.
    expect(stepUndoFrom(model, 'tpl_push', ex)).toBeUndefined();
    expect(captured).toBe('Push-Up');
  });

  it('not for an exercise that you swapped in this training, or another exercise in that place', () => {
    expect(stepUndoFrom(ACCEPTED, 'tpl_push', { slot: 'p1', exerciseId: 'decline-push-up', swappedFrom: 'Push-Up' })).toBeUndefined();
    expect(stepUndoFrom(ACCEPTED, 'tpl_push', { slot: 'p1', exerciseId: 'push-up' })).toBeUndefined();
  });

  it('a save that does not return in time has not succeeded; if it comes later, the row still hears it', async () => {
    vi.useFakeTimers();
    let finish: () => void = () => undefined;
    const late = vi.fn();
    const pending = saveWithLimit(() => new Promise<void>((r) => { finish = r; }), 8000, late);
    await vi.advanceTimersByTimeAsync(8000);
    expect(await pending).toBe('failed');
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(late).toHaveBeenCalledTimes(1);
    expect(await saveWithLimit(() => Promise.reject(new Error('kapot')))).toBe('failed');
  });
});
