// Loads the sources of a screen apart from each other, so a slow one never holds up the rest. A source that fails or
// takes too long gives `ok: false` and no made-up value. When a slow one still arrives, a second call follows with
// `ok: true`.

import { TimeoutError, withTimeout } from './withTimeout';

export interface Part<K extends string, T> {
  key: K;
  /** Time limit for this source. */
  ms: number;
  /** Throws on an error instead of returning a default. */
  load: () => Promise<Partial<T>>;
}

export async function loadParts<K extends string, T>(parts: readonly Part<K, T>[], onPart: (key: K, patch: Partial<T>, ok: boolean) => void): Promise<void> {
  await Promise.all(
    parts.map(async (p) => {
      const run = Promise.resolve().then(p.load);
      try {
        onPart(p.key, await withTimeout(run, p.ms), true);
      } catch (err) {
        onPart(p.key, {}, false);
        // Slow, not broken: a late answer is still passed on. The caller compares its own counter, so a newer round
        // wins.
        if (err instanceof TimeoutError) run.then((patch) => onPart(p.key, patch, true), () => undefined);
      }
    }),
  );
}
