import { describe, expect, it } from 'vitest';
import type { SessionTemplate } from '../../../models/training';
import { sessionExerciseSwaps, type WorkoutDraft } from '../../../components/forge/session/forgeDraft';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { acceptStrengthBlock } from '../../../storage/forge/strengthBlockAccept';
import type { StrengthSettings } from '../program/strengthSettings/strengthSettingsShape';
import { strengthModelUndone } from '../program/strengthBlockUndo';
import { mergeStrengthChange } from '../program/strengthSettings/strengthSettingsMerge';
import { normalizeStrengthSettings } from '../program/strengthSettings/strengthSettings';
import { normalizeExerciseSwaps, swappedForName, undoSwaps, withoutSwap, withSwapsSet, type ExerciseSwaps } from './exerciseSwaps';
import { forgeSlotsFor } from './forgeSlots';

const UPPER = { id: 'upper_b', name: 'Upper B', type: 'strength', durationVariants: { full: 60, short: 30 }, exercises: [
  { id: 's1', exerciseName: 'Lat Pulldown', sets: 3, reps: '8-12', priority: 'accessory', notes: 'Smalle greep.', setTargets: [{ reps: 10 }] },
  { id: 's2', exerciseName: 'Push-Up', sets: 3, reps: '8-12', priority: 'accessory' },
  { id: 'face-pull', exerciseName: 'Face Pull', sets: 2, reps: '12-15', priority: 'accessory' },
] } as unknown as SessionTemplate;
const SWAPS: ExerciseSwaps = { upper_b: { s1: [{ from: 'lat-pulldown', to: 'assisted-pull-up', since: '2026-12-07' }] } };
const names = (model: Parameters<typeof forgeSlotsFor>[1], date: string) => forgeSlotsFor(UPPER, model, date).map((s) => s.exerciseName);

describe('another exercise for this block', () => {
  it('stands there from its first day, with the same sets, reps and targets and without the old note', () => {
    expect(names({ exerciseSwaps: SWAPS }, '2026-12-06')[0]).toBe('Lat Pulldown');
    const slot = forgeSlotsFor(UPPER, { exerciseSwaps: SWAPS }, '2026-12-07')[0];
    expect(slot).toEqual({ id: 's1', exerciseName: 'Neutral Grip Machine-Assisted Pull-Up', sets: 3, reps: '8-12', priority: 'accessory', setTargets: [{ reps: 10 }] });
  });

  it('falls away when the place holds something else, or is known by its own exercise id', () => {
    const wrong: ExerciseSwaps = { upper_b: { s1: [{ from: 'pull-up', to: 'assisted-pull-up', since: '2026-12-07' }], 'face-pull': [{ from: 'face-pull', to: 'rear-delt-fly', since: '2026-12-07' }] } };
    expect(names({ exerciseSwaps: wrong }, '2026-12-10')).toEqual(['Lat Pulldown', 'Push-Up', 'Face Pull']);
  });

  it('a ladder step wins', () => {
    const model = { stepSwaps: { upper_b: { s2: { from: 'push-up', to: 'decline-push-up' } } }, exerciseSwaps: { upper_b: { s2: [{ from: 'push-up', to: 'bench-press', since: '2026-12-07' }] } } };
    expect(names(model, '2026-12-10')[1]).toBe('Decline Push-Up');
  });

  it('names the exercise it stands in for, only for the exercise of the swap', () => {
    expect(swappedForName({ exerciseSwaps: SWAPS }, 'upper_b', 's1', 'assisted-pull-up', '2026-12-07')).toBe('Underhand Grip Cable Lat Pulldown');
    expect(swappedForName({ exerciseSwaps: SWAPS }, 'upper_b', 's1', 'pull-up', '2026-12-07')).toBeUndefined();
    expect(swappedForName({ exerciseSwaps: SWAPS }, 'upper_b', 's1', 'assisted-pull-up', '2026-12-06')).toBeUndefined();
  });

  it('a started training keeps the exercises it opened with', () => {
    const opened = { exerciseSwaps: null } as Pick<WorkoutDraft, 'exerciseSwaps'>;
    expect(sessionExerciseSwaps(opened, SWAPS)).toBeUndefined();
    expect(sessionExerciseSwaps({ exerciseSwaps: SWAPS }, undefined)).toEqual(SWAPS);
    expect(sessionExerciseSwaps(undefined, SWAPS)).toEqual(SWAPS);
  });
});

describe('storing it', () => {
  it('reads only what makes sense', () => {
    const swap = { from: 'lat-pulldown', to: 'assisted-pull-up', since: '2026-12-07' };
    expect(normalizeExerciseSwaps({ a: { ok: [swap, null, { ...swap, to: 'nope' }], unknown: [{ ...swap, to: 'nope' }], day: [{ ...swap, since: '2026-02-31' }], loose: swap, none: null }, b: [], c: 'x' })).toEqual({ a: { ok: [swap] } });
    expect(normalizeExerciseSwaps(undefined)).toBeUndefined();
    const many = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`t${i}`, Object.fromEntries(Array.from({ length: 15 }, (_, j) => [`s${j}`, [swap]]))]));
    const kept = normalizeExerciseSwaps(many)!;
    expect(Object.keys(kept)).toHaveLength(20);
    expect(Object.keys(kept.t0)).toHaveLength(12);
  });

  it('a backup from before this field stays exactly as it was', () => {
    const old = { enabled: true, restartDays: 14 };
    expect(normalizeStrengthSettings(old)).toEqual(old);
  });

  it('a later swap, or the way back, leaves the days before it as they were', () => {
    const row = { templateId: 'upper_b', slot: 's1', from: 'lat-pulldown', since: '2027-02-01' };
    const second = withSwapsSet({ exerciseSwaps: SWAPS }, [{ ...row, to: 'pull-up' }]);
    const back = withoutSwap(second, 'upper_b', 's1', '2027-03-01');
    const on = (date: string) => names(back, date)[0];
    expect([on('2026-12-06'), on('2026-12-07'), on('2027-01-31'), on('2027-02-01'), on('2027-03-01')]).toEqual(['Lat Pulldown', 'Neutral Grip Machine-Assisted Pull-Up', 'Neutral Grip Machine-Assisted Pull-Up', 'Pull-Up', 'Lat Pulldown']);
    // Twice from the same day: the last choice holds.
    expect(withSwapsSet(second, [{ ...row, to: 'assisted-pull-up' }]).exerciseSwaps?.upper_b.s1).toHaveLength(2);
    // Nothing to go back to: nothing changes.
    expect(withoutSwap({ exerciseSwaps: SWAPS }, 'upper_b', 's2', '2027-03-01')).toEqual({ exerciseSwaps: SWAPS });
  });

  it('with too many trainings the oldest falls off, never the new one', () => {
    const full = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`t${i}`, { s1: [{ ...SWAPS.upper_b.s1[0], since: `2026-11-${i === 7 ? '01' : '02'}` }] }]));
    const next = withSwapsSet({ exerciseSwaps: full }, [{ templateId: 'new', slot: 's1', ...SWAPS.upper_b.s1[0] }]).exerciseSwaps!;
    expect(Object.keys(next)).toHaveLength(20);
    expect(next).toHaveProperty('new');
    expect(next).not.toHaveProperty('t7');
  });

  it('Ongedaan maken of the block puts the exercises back', () => {
    const before = { restartDays: 14 };
    const after = { ...before, exerciseSwaps: SWAPS };
    expect(strengthModelUndone(after, { modelBefore: before, modelAfter: after }, ['new'])).toEqual(before);
  });

  it('a way back since then stays, and the other places go back with the block', () => {
    const swap = (from: string, to: string, since: string) => [{ from, to, since }];
    const first = { exerciseSwaps: { upper_b: { s1: swap('lat-pulldown', 'pull-up', '2026-10-05') } } };
    const after = withSwapsSet(first, [{ templateId: 'upper_b', slot: 's1', ...SWAPS.upper_b.s1[0] }, { templateId: 'upper_b', slot: 's2', from: 'push-up', to: 'bench-press', since: '2026-12-07' }]);
    const undo = { modelBefore: first, modelAfter: after };
    expect(strengthModelUndone(after, undo, ['new'])).toEqual(first);
    const now = withoutSwap(after, 'upper_b', 's1', '2026-12-10');
    const undone = strengthModelUndone(now, undo, ['new']);
    expect(undone?.exerciseSwaps).toEqual({ upper_b: { s1: [...first.exerciseSwaps.upper_b.s1, { from: 'lat-pulldown', to: 'lat-pulldown', since: '2026-12-10' }] } });
  });

  it.each([false, true])('a refused block takes its swaps back, also when another training had one or another tab stored one meanwhile (%s)', async (otherTab) => {
    const other = [{ from: 'rear-delt-fly', to: 'face-pull', since: '2026-12-07' }];
    let stored: StrengthSettings | undefined = { exerciseSwaps: { a: SWAPS.upper_b } };
    const before = { exerciseSwaps: { a: SWAPS.upper_b } };
    const result = await acceptStrengthBlock({
      templates: [], strategy: { id: 'new', sessionTemplateIds: [], sessionsPerWeek: 2 } as unknown as StrengthProgramStrategy,
      change: (m) => withSwapsSet(m ?? {}, [{ templateId: 'B', slot: 's1', ...SWAPS.upper_b.s1[0] }, { templateId: 'a', slot: 's0', from: 'push-up', to: 'bench-press', since: '2026-12-07' }]),
    }, {
      putTemplate: async () => undefined, deleteTemplate: async () => undefined, readStrengthModel: async () => stored,
      writeStrengthModel: async (next, base) => { stored = mergeStrengthChange(base, next, stored); }, activate: async () => {
        if (otherTab) stored = { exerciseSwaps: { ...stored?.exerciseSwaps, c: { s3: other } } };
        return false;
      },
    });
    expect(result).toMatchObject({ saved: false, undone: true });
    expect(stored).toEqual(otherTab ? { exerciseSwaps: { ...before.exerciseSwaps, c: { s3: other } } } : before);
  });

  it.each<ExerciseSwaps>([{ a: SWAPS.upper_b }, { a: SWAPS.upper_b, b: {} }])('a block whose settings could not be stored has nothing to take back', async (exerciseSwaps) => {
    let writes = 0;
    const result = await acceptStrengthBlock({
      templates: [], strategy: { id: 'new', sessionTemplateIds: [], sessionsPerWeek: 2 } as unknown as StrengthProgramStrategy,
      change: (m) => withSwapsSet(m ?? {}, [{ templateId: 'B', slot: 's1', ...SWAPS.upper_b.s1[0] }]),
    }, {
      putTemplate: async () => undefined, deleteTemplate: async () => undefined, readStrengthModel: async () => ({ exerciseSwaps }),
      writeStrengthModel: async () => { writes += 1; throw new Error('full'); }, activate: async () => true,
    });
    expect(result).toMatchObject({ saved: false, undone: true });
    expect(writes).toBe(1);
  });

  it('undo leaves a place you chose for again, also when that is the same choice as before', () => {
    const [first] = SWAPS.upper_b.s1;
    const back = { ...first, to: first.from, since: '2026-12-24' };
    const next = { ...first, to: 'pull-up', since: '2027-01-04' };
    const today = { ...next, since: '2026-12-23' };
    const on = (...s1: typeof SWAPS.upper_b.s1) => ({ upper_b: { s1 } });
    expect(undoSwaps(on(first, today, back), on(first, today), on(first, back, next))).toEqual(on(first, back));
    expect(undoSwaps(on(first, today), on(first, today), on(first, back, next))).toEqual(on(first, back, next));
  });

  it('two tabs, one place: a way back from the tab that is behind keeps the later swap of the other', () => {
    const later = { from: 'lat-pulldown', to: 'pull-up', since: '2026-12-20' };
    const stored = { exerciseSwaps: { upper_b: { s1: [...SWAPS.upper_b.s1, later] } } };
    const merged = mergeStrengthChange({ exerciseSwaps: SWAPS }, withoutSwap({ exerciseSwaps: SWAPS }, 'upper_b', 's1', '2026-12-24'), stored);
    expect(merged?.exerciseSwaps?.upper_b.s1.map((s) => s.since)).toEqual(['2026-12-07', '2026-12-20', '2026-12-24']);
  });

  it('a change in another tab keeps both', () => {
    const other = [{ from: 'push-up', to: 'bench-press', since: '2026-12-07' }];
    const merged = mergeStrengthChange({ exerciseSwaps: SWAPS }, { exerciseSwaps: { upper_b: { ...SWAPS.upper_b, s2: other } } }, { exerciseSwaps: { ...SWAPS, lower: SWAPS.upper_b } });
    expect(merged?.exerciseSwaps).toEqual({ upper_b: { ...SWAPS.upper_b, s2: other }, lower: SWAPS.upper_b });
  });
});
