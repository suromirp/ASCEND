import { describe, expect, it } from 'vitest';
import { withoutAddedSlot, type AddedExercises } from '../../../engine/forge/session/addedExercises';
import { mergeDraft } from '../../../engine/forge/session/forgeInput';
import { forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import type { SessionTemplate } from '../../../models/training';
import { sessionAddedExercises, type WorkoutDraft } from './forgeDraft';

// A made-up leg training: squat in slot l1. The mountain proposal can put a calf exercise behind it.
const LEGS = { id: 'tpl_legs', name: 'Benen', type: 'strength', durationVariants: { full: 40, short: 25 }, exercises: [
  { id: 'l1', exerciseName: 'Back Squat', sets: 3, reps: '6-8', priority: 'core' },
] } as SessionTemplate;
const DATE = '2026-11-20';
const CALF: AddedExercises = { tpl_legs: ['single-leg-calf-raise'] };
const slotIds = (added: AddedExercises | undefined) => forgeSlotsFor(LEGS, { addedExercises: added }, DATE).map((s) => s.id);
const ex = (slot: string, done = false) => ({ slot, rows: [{ id: `${slot}:s1`, kind: 'work', done }] }) as unknown as WorkoutExercise;

describe('a started session keeps its additions from Spieren voor de berg, also after reload', () => {
  it('Akkoord during the session, then reload: no new exercise in the middle of the session', () => {
    // Opened without an addition; the draft stores that as null, as `useForgeDraft` writes it.
    const opened = sessionAddedExercises(undefined, undefined);
    const draft = JSON.parse(JSON.stringify({ v: 1, savedAt: 1, startedAt: 1, added: opened ?? null, exercises: [ex('l1', true)] })) as WorkoutDraft;
    const reopened = sessionAddedExercises(draft, CALF);
    expect(reopened).toBeUndefined();
    expect(slotIds(reopened)).toEqual(['l1']);
    // `mergeDraft` would otherwise add a slot of the plan of now.
    const fresh = slotIds(reopened).map((s) => ex(s));
    expect(mergeDraft(draft.exercises, fresh).map((e) => e.slot)).toEqual(['l1']);
    // A new session does see the addition.
    expect(slotIds(sessionAddedExercises(undefined, CALF))).toEqual(['l1', 'plus:single-leg-calf-raise']);
  });

  it('a draft with an addition keeps it, even if you removed it elsewhere in the meantime', () => {
    expect(slotIds(sessionAddedExercises({ added: CALF }, undefined))).toEqual(['l1', 'plus:single-leg-calf-raise']);
  });

  it('Uit deze training halen removes it from the session too, so that it does not return after reload', () => {
    const session = withoutAddedSlot({ addedExercises: sessionAddedExercises(undefined, CALF) }, 'tpl_legs', 'plus:single-leg-calf-raise').addedExercises;
    expect(session).toBeUndefined();
    expect(slotIds(sessionAddedExercises({ added: session ?? null }, CALF))).toEqual(['l1']);
  });

  it('a draft from before this field takes the additions of now, and junk is left out', () => {
    expect(sessionAddedExercises({} as Pick<WorkoutDraft, 'added'>, CALF)).toEqual(CALF);
    expect(sessionAddedExercises({ added: { tpl_legs: ['bestaat-niet'] } }, CALF)).toBeUndefined();
  });
});

// The screen reads the additions of the session, not those of now, and writes them into the draft.
const SOURCES = import.meta.glob<string>('../{session,program,muscles,exercises}/**/*.ts*', { query: '?raw', import: 'default', eager: true });
const read = (name: string): string => Object.entries(SOURCES).find(([p]) => p.endsWith(`/${name}`))?.[1] ?? '';

describe('Forge uses the additions of the session', () => {
  it('allSlots with sessionAdded, the draft with added, Uit deze training halen in the session too', () => {
    const forge = ['ForgeWorkout.tsx', 'useSessionContent.ts', 'exerciseActions.ts'].map(read).join('\n');
    expect(forge).toContain('added: sessionAdded }');
    expect(forge).toContain('added: sessionAdded, calAccepted');
    expect(forge).toMatch(/setSessionAdded\(\(a\) => withoutAddedSlot\(/);
    expect(read('useForgeDraft.ts')).toContain('added: added ?? null');
  });
});
