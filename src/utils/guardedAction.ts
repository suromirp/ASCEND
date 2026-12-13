// ASCEND: een knop die wacht heeft een grens in tijd en een zichtbare uitkomst, ook bij een fout
// (docs/werkbriefjes/bediening-en-beweging.md). De aanroeper zet de knop terug in een finally en
// laat `text` zien als het niet lukte.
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
