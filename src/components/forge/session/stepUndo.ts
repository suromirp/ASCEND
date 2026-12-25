// Whether the row to undo a step belongs in the sheet, and one save with a time limit. The sheet fixes `stepUndoFrom`
// when it opens: after saving the step is gone, and the row would disappear with its own outcome.

import { exerciseById } from '../../../data/exercises';
import { stepSwapAt, type StepSwaps } from '../../../engine/goals/stepSwaps';

/**
 * The name of the exercise of the template, only when this exercise is the step that is in your plan now. A swap in
 * this training does not count.
 */
export function stepUndoFrom(model: { stepSwaps?: StepSwaps } | undefined, templateId: string, ex: { slot: string; exerciseId: string; swappedFrom?: string }): string | undefined {
  const step = stepSwapAt(model, templateId, ex.slot);
  return step && step.to === ex.exerciseId && !ex.swappedFrom ? exerciseById(step.from)?.name : undefined;
}

const SAVE_LIMIT_MS = 8000;

/** `late` hears of a save that worked after the limit. */
export async function saveWithLimit(write: () => Promise<unknown>, limitMs = SAVE_LIMIT_MS, late?: () => void): Promise<'done' | 'failed'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let over = false;
  const run = write();
  run.then(() => {
    if (over) late?.();
  }, () => undefined);
  const limit = new Promise<'failed'>((resolve) => {
    timer = setTimeout(() => {
      over = true;
      resolve('failed');
    }, limitMs);
  });
  try {
    return await Promise.race([run.then(() => 'done' as const, () => 'failed' as const), limit]);
  } finally {
    clearTimeout(timer);
  }
}
