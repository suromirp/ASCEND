// A button that waits has a time limit and a visible outcome. The caller puts the button back in a finally and shows
// `text` when it failed.
import { TimeoutError, withTimeout } from './withTimeout';

export type GuardedResult<T> = { ok: true; value: T } | { ok: false; timedOut: boolean; text: string };

export async function runGuarded<T>(
  work: () => Promise<T>,
  { ms, failText, slowText }: { ms: number; failText: string; slowText: string },
): Promise<GuardedResult<T>> {
  try {
    return { ok: true, value: await withTimeout(work(), ms) };
  } catch (err) {
    if (err instanceof TimeoutError) return { ok: false, timedOut: true, text: slowText };
    return { ok: false, timedOut: false, text: failText };
  }
}
