// Jobs one after the other, so two planning syncs never run at once and never add the same weeks twice. After the
// limit only the caller is let go; the job goes on in the queue. A job that truly hangs holds back later jobs until a
// reload, but never the screen.

import { withTimeout } from './withTimeout';

export interface SerialQueue {
  /** Undefined when the job failed or took longer than the limit. */
  run<T>(job: () => Promise<T>): Promise<T | undefined>;
  /**
   * Says which of the three it was. 'late' means the caller was let go while the job goes on; `onLate` gets the
   * result when it finishes, so the screen can say "nog bezig" first and show the outcome later.
   */
  runOrLate<T>(job: () => Promise<T>, onLate: (value: T) => void, onLateError?: (err: unknown) => void): Promise<QueueOutcome<T>>;
}

type QueueOutcome<T> = { status: 'done'; value: T } | { status: 'failed' } | { status: 'late' };

export function createSerialQueue(options: { timeoutMs: number; name: string; onProblem?: (err: unknown) => void }): SerialQueue {
  let tail: Promise<unknown> = Promise.resolve();
  const report = options.onProblem ?? ((err: unknown) => console.error(`${options.name}:`, err));
  function run<T>(job: () => Promise<T>): Promise<T | undefined> {
    const started = tail.then(() => job());
    tail = started.catch(() => undefined);
    return withTimeout(started, options.timeoutMs, `${options.name} duurde langer dan ${Math.round(options.timeoutMs / 1000)} s`).catch((err) => {
      report(err);
      return undefined;
    });
  }
  function runOrLate<T>(job: () => Promise<T>, onLate: (value: T) => void, onLateError?: (err: unknown) => void): Promise<QueueOutcome<T>> {
    let state: 'running' | 'done' | 'threw' = 'running';
    let late = false;
    let value: T;
    // Checked and set in the same synchronous step on both sides, so a result goes to the caller or to onLate, never
    // to both or to neither.
    return run(async () => {
      try {
        value = await job();
      } catch (err) {
        state = 'threw';
        // The caller already heard "still busy" and still needs an outcome.
        if (late) onLateError?.(err);
        throw err;
      }
      if (late) onLate(value);
      else state = 'done';
      return value;
    }).then((): QueueOutcome<T> => {
      if (state === 'done') return { status: 'done', value };
      if (state === 'threw') return { status: 'failed' };
      late = true;
      return { status: 'late' };
    });
  }
  return { run, runOrLate };
}
