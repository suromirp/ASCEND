// The lowering proposal per planned training, on this device. One meta key, not in export or backup: it holds
// for one training that is past within days, so no migration either. Reading and writing never throw;
// writes go one at a time (`chain`).

import { MetaRepo } from '../core/database';
import { cleanAsks, withAsk, type AscentAsk, type AscentAsks } from '../../engine/running/ascentAsk';
import { afterWipe } from '../core/databaseBackupWrites';
import { todayISO } from '../../utils/dates';

export const ASCENT_ASK_KEY = 'ascentAsks';

let cache: AscentAsks | undefined;
const listeners = new Set<() => void>();
let chain: Promise<unknown> = Promise.resolve();

function notify(): void {
  for (const l of listeners) l();
}

afterWipe(() => {
  cache = undefined;
  notify();
});

export async function readAscentAsks(): Promise<AscentAsks> {
  try {
    cache = cleanAsks(await MetaRepo.get<unknown>(ASCENT_ASK_KEY));
    return cache;
  } catch {
    return {};
  }
}

export function peekAscentAsks(): AscentAsks | undefined {
  return cache;
}

export function subscribeAscentAsks(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Sets, or with `undefined` clears, the choice of one planned training. Returns whether it worked. */
export function saveAscentAsk(sessionId: string, ask: AscentAsk | undefined, today: string = todayISO()): Promise<boolean> {
  const run = chain.then(async () => {
    try {
      const stored = cleanAsks(await MetaRepo.get<unknown>(ASCENT_ASK_KEY));
      if (!ask && !stored[sessionId]) {
        cache = stored;
        return true;
      }
      const next = withAsk(stored, sessionId, ask, today);
      await MetaRepo.set(ASCENT_ASK_KEY, next);
      cache = next;
      notify();
      return true;
    } catch {
      return false;
    }
  });
  chain = run;
  return run;
}

/** Setting off: all choices go, trainings ask what they asked. */
export function clearAscentAsks(): Promise<boolean> {
  const run = chain.then(async () => {
    try {
      await MetaRepo.set(ASCENT_ASK_KEY, {});
      cache = {};
      notify();
      return true;
    } catch {
      return false;
    }
  });
  chain = run;
  return run;
}

export function resetAscentAskCache(): void {
  cache = undefined;
}
