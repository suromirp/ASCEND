// Stores the remembered weights of a machine during a training, all or nothing: the new settings are calculated
// completely and then written in one put. Reading happens right before writing, and two ticks shortly after each
// other wait for each other, so the second does not overwrite the first. A log is never touched here.

import type { Exercise } from '../../models/exercise';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { seedOnOpen, learnedAfterTick, learnedWeightsBefore, withMachineWeightForgotten, withLearnedWeightsCleared, withLearnedWeightsRestored, withLearnedWeightsSet, type LearnedWeightsBefore, type LearnSkip } from '../../engine/forge/exercises/learnedWeights';
import { withPlateLoading } from '../../engine/forge/exercises/gymDevice';
import { withGymWeightMoveUndone, withGymWeightsMoved, type GymWeightMove, type GymWeightMoveUndo } from '../../engine/forge/exercises/gymWeightMove';
import { SettingsRepo } from '../settings/databaseSettings';

export interface LearnedWeightsIo {
  read: () => Promise<StrengthSettings | undefined>;
  /** `base` is what `read` gave and `next` was built from. */
  write: (next: StrengthSettings, base: StrengthSettings | undefined) => Promise<unknown>;
}

const repoIo: LearnedWeightsIo = {
  read: async () => (await SettingsRepo.get()).strengthModel,
  write: (next, base) => SettingsRepo.set({ strengthModel: next }, { strengthBase: base }),
};

/** What is stored right now, read just before a write. */
export const readLearnedWeightSettings = repoIo.read;

// A button that waits needs a limit; after this the outcome is "failed".
const LEARN_WRITE_TIMEOUT_MS = 4000;

export type LearnedWeightWrite =
  | { kind: 'learned'; kg: number }
  | { kind: 'seeded' }
  | { kind: 'forgotten'; kg: number }
  | { kind: 'none'; reason: LearnSkip | 'off' | 'gone' }
  | { kind: 'failed' };

let queue: Promise<unknown> = Promise.resolve();

// Reading and writing together take at most this long, so a hanging one never blocks the queue for good.
const LEARN_JOB_TIMEOUT_MS = 2 * LEARN_WRITE_TIMEOUT_MS + 1000;

// One write at a time, in order.
function serial<T>(job: () => Promise<T>): Promise<T> {
  const bounded = () => withTimeout(job(), LEARN_JOB_TIMEOUT_MS);
  const run = queue.then(bounded, bounded);
  queue = run.catch(() => undefined);
  return run;
}

const readWithin = (io: LearnedWeightsIo): Promise<StrengthSettings | undefined> => withTimeout(Promise.resolve(io.read()), LEARN_WRITE_TIMEOUT_MS);

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => { clearTimeout(timer); resolve(v); }, (e: unknown) => { clearTimeout(timer); reject(e instanceof Error ? e : new Error(String(e))); });
  });
}

async function apply(next: StrengthSettings, base: StrengthSettings | undefined, io: LearnedWeightsIo): Promise<boolean> {
  try {
    await withTimeout(Promise.resolve(io.write(next, base)), LEARN_WRITE_TIMEOUT_MS);
    return true;
  } catch {
    return false;
  }
}

/**
 * After ticking a set: takes over the known weights when the machine has none yet, and remembers a new weight.
 * `usedKg` holds the weights from your trainings in this gym.
 */
export function rememberMachineWeight(input: { exercise: Exercise | undefined; weightKg: number | undefined; remember: boolean; usedKg?: number[] }, io: LearnedWeightsIo = repoIo): Promise<LearnedWeightWrite> {
  return serial(async () => {
    let raw: StrengthSettings | undefined;
    try { raw = await readWithin(io); } catch { return { kind: 'failed' }; }
    const out = learnedAfterTick(raw, input.exercise, input.weightKg, { remember: input.remember, usedKg: input.usedKg });
    if (out.kind === 'none') return out;
    if (!(await apply(out.settings, raw, io))) return { kind: 'failed' };
    return out.kind === 'learned' ? { kind: 'learned', kg: out.kg } : { kind: 'seeded' };
  });
}

/** On opening a machine in Forge or in its sheet: takes over the known weights once. */
export function seedLearnedWeightsNow(input: { exercise: Exercise | undefined; remember: boolean; usedKg?: number[] }, io: LearnedWeightsIo = repoIo): Promise<LearnedWeightWrite> {
  return serial(async () => {
    let raw: StrengthSettings | undefined;
    try { raw = await readWithin(io); } catch { return { kind: 'failed' }; }
    const next = seedOnOpen(raw, input.exercise, { remember: input.remember, usedKg: input.usedKg });
    if (!next) return { kind: 'none', reason: 'known' };
    return (await apply(next, raw, io)) ? { kind: 'seeded' } : { kind: 'failed' };
  });
}

/** Takes back one remembered weight. */
export function forgetMachineWeightNow(input: { exercise: Exercise | undefined; weightKg: number }, io: LearnedWeightsIo = repoIo): Promise<LearnedWeightWrite> {
  return serial(async () => {
    let raw: StrengthSettings | undefined;
    try { raw = await readWithin(io); } catch { return { kind: 'failed' }; }
    const next = withMachineWeightForgotten(raw, input.exercise, input.weightKg);
    if (!next) return { kind: 'none', reason: 'gone' };
    return (await apply(next, raw, io)) ? { kind: 'forgotten', kg: input.weightKg } : { kind: 'failed' };
  });
}


/** The outcome carries the new settings, so the screen can calculate with them at once. */
export type LearnedWeightsSave = { kind: 'saved'; settings: StrengthSettings } | { kind: 'failed' } | { kind: 'too_many' };

async function saveWith(make: (raw: StrengthSettings | undefined) => StrengthSettings | undefined, io: LearnedWeightsIo): Promise<LearnedWeightsSave> {
  let raw: StrengthSettings | undefined;
  try {
    raw = await readWithin(io);
  } catch {
    return { kind: 'failed' };
  }
  const next = make(raw);
  if (!next) return { kind: 'too_many' };
  return (await apply(next, raw, io)) ? { kind: 'saved', settings: next } : { kind: 'failed' };
}

export function saveLearnedWeightsNow(input: { exercise: Exercise | undefined; kg: number[]; only: boolean }, io: LearnedWeightsIo = repoIo): Promise<LearnedWeightsSave> {
  return serial(() => saveWith((raw) => withLearnedWeightsSet(raw, input.exercise, input.kg, input.only), io)).catch((): LearnedWeightsSave => ({ kind: 'failed' }));
}

/** The way of loading of a machine with plates, on what is stored at that moment, so two quick taps never cross. */
export function savePlateLoadingNow(input: { gymId: string; exerciseId: string; oneTotal: boolean; today: string }, io: LearnedWeightsIo = repoIo): Promise<LearnedWeightsSave> {
  return serial(() => saveWith((raw) => withPlateLoading(raw, input.gymId, input.exerciseId, input), io)).catch((): LearnedWeightsSave => ({ kind: 'failed' }));
}

/** `before` is read in the same turn as the write, so taking it back restores exactly what was there. */
export type LearnedWeightsClear = { kind: 'saved'; settings: StrengthSettings; before: LearnedWeightsBefore } | { kind: 'failed' } | { kind: 'too_many' };

export function clearLearnedWeightsNow(input: { exercise: Exercise | undefined }, io: LearnedWeightsIo = repoIo): Promise<LearnedWeightsClear> {
  return serial(async (): Promise<LearnedWeightsClear> => {
    let raw: StrengthSettings | undefined;
    try {
      raw = await readWithin(io);
    } catch {
      return { kind: 'failed' };
    }
    const before = learnedWeightsBefore(raw, input.exercise);
    const next = withLearnedWeightsCleared(raw, input.exercise);
    if (!next || !before) return { kind: 'too_many' };
    return (await apply(next, raw, io)) ? { kind: 'saved', settings: next, before } : { kind: 'failed' };
  }).catch((): LearnedWeightsClear => ({ kind: 'failed' }));
}

export function restoreLearnedWeightsNow(input: { before: LearnedWeightsBefore }, io: LearnedWeightsIo = repoIo): Promise<LearnedWeightsSave> {
  return serial(() => saveWith((raw) => withLearnedWeightsRestored(raw, input.before), io)).catch((): LearnedWeightsSave => ({ kind: 'failed' }));
}

/** `undo` also comes with a write that took too long, because it can still land. */
export type GymWeightsMoved = { kind: 'saved'; undo: GymWeightMoveUndo } | { kind: 'failed'; undo?: GymWeightMoveUndo };

/** Both gyms in one write, on what is stored at that moment, so there is never a half move. */
export function moveGymWeightsNow(move: GymWeightMove, io: LearnedWeightsIo = repoIo): Promise<GymWeightsMoved> {
  return serial(async (): Promise<GymWeightsMoved> => {
    const raw = await readWithin(io);
    const { settings, undo } = withGymWeightsMoved(raw, move);
    return (await apply(settings, raw, io)) ? { kind: 'saved', undo } : { kind: 'failed', undo };
  }).catch((): GymWeightsMoved => ({ kind: 'failed' }));
}

export function undoGymWeightMoveNow(undo: GymWeightMoveUndo, io: LearnedWeightsIo = repoIo): Promise<LearnedWeightsSave> {
  return serial(() => saveWith((raw) => withGymWeightMoveUndone(raw, undo), io)).catch((): LearnedWeightsSave => ({ kind: 'failed' }));
}
