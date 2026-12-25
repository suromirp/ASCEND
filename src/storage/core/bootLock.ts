// The lock (Web Locks) keeps two windows from running the opening steps at the same time.

// Another window holds the lock for longer than BOOT_LOCK_WAIT_MS. Often that is a tab Android paused in the
// background, which never lets go by itself, so the screen offers "Toch openen": the next load then takes the lock
// over.
class BootLockBusy extends Error {
  constructor() {
    super('boot lock busy');
    this.name = 'BootLockBusy';
  }
}

// This window held the lock and another one took it over. It stops before its next step.
export class BootLockStolen extends Error {
  constructor() {
    super('boot lock stolen');
    this.name = 'BootLockStolen';
  }
}

export interface BootRunResult {
  skipped: string[];
  // Stopped between two steps because the page went out of view.
  paused?: boolean;
  // A repair that went over its time and still runs. Resolves when it is done, worked or not, and never rejects.
  pending?: Promise<void>;
  // Stopped because another window took the lock over.
  cancelled?: boolean;
}

export interface LockManagerLike {
  request(name: string, options: { signal?: AbortSignal; steal?: boolean }, fn: () => Promise<unknown>): Promise<unknown>;
}

const BOOT_LOCK_NAME = 'ascend-boot';
const BOOT_LOCK_WAIT_MS = 10_000;

/**
 * Three rules keep a window from holding the lock without working, and from letting go while something still writes:
 * - First in view, then the lock. A window that opens hidden would hold it while getDB waits for the page to be visible.
 * - Out of view during the steps: pause between two steps, let go, and ask again when back. What is done is in `meta`.
 * - A repair over its time lets the opening through (`ready`), but the lock stays until that step is done (`settled`).
 */
export function runBootUnderLock(deps: {
  locks?: LockManagerLike;
  // Both are asked between two steps: `shouldPause` when the page may be out of view, `isCancelled` when another
  // window may have the lock.
  run: (shouldPause: () => boolean, isCancelled: () => boolean) => Promise<BootRunResult>;
  // "Toch openen": take the lock over the first time instead of waiting for it.
  steal?: boolean;
  whenOpen: () => Promise<void>;
  isOpen: () => boolean;
  waitMs?: number;
}): { ready: Promise<string[]>; settled: Promise<void> } {
  let resolveReady!: (skipped: string[]) => void;
  let rejectReady!: (err: unknown) => void;
  const ready = new Promise<string[]>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  const shouldPause = () => !deps.isOpen();
  // Set when another window took the lock over, so that two windows never go on writing side by side.
  let cancelled = false;
  const isCancelled = () => cancelled;
  let steal = !!deps.steal;
  const withLock = <T>(fn: () => Promise<T>): Promise<T> => {
    if (!deps.locks) return fn();
    let started = false;
    // An error of `fn` itself passes as it is, because a transaction broken off at a freeze is an AbortError too.
    // Only the lock's own one counts.
    let fnError: unknown = undefined;
    const body = () => {
      started = true;
      return fn().catch((err: unknown) => {
        fnError = err;
        throw err;
      });
    };
    const lostLock = (err: unknown) => {
      // Web Locks: when another window steals the lock, the request of the holder ends with an AbortError while its
      // callback still runs.
      if (started && err !== fnError && err instanceof DOMException && err.name === 'AbortError') {
        cancelled = true;
        throw new BootLockStolen();
      }
      throw err;
    };
    if (steal) {
      // Only the first request steals; after a pause it waits its turn like any other.
      steal = false;
      return (deps.locks.request(BOOT_LOCK_NAME, { steal: true }, body) as Promise<T>).catch(lostLock);
    }
    const signal = typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(deps.waitMs ?? BOOT_LOCK_WAIT_MS) : undefined;
    return (deps.locks.request(BOOT_LOCK_NAME, signal ? { signal } : {}, body) as Promise<T>).catch((err: unknown) => {
      // Only the waiting for the lock itself counts as busy; an error from `fn` passes as it is.
      if (!started && signal?.aborted && err === signal.reason) throw new BootLockBusy();
      return lostLock(err);
    });
  };
  const settled = (async () => {
    for (;;) {
      await deps.whenOpen();
      const result = await withLock(async () => {
        // Between asking for the lock and getting it, the page can have gone out of view again.
        if (shouldPause()) return { skipped: [], paused: true } as BootRunResult;
        const r = await deps.run(shouldPause, isCancelled);
        if (r.cancelled) throw new BootLockStolen();
        if (r.paused) return r;
        resolveReady(r.skipped);
        // Whoever writes the plan after the steps waits for `settled`, so the hanging repair and the planning sync
        // never write plannedSessions together.
        if (r.pending) await r.pending;
        return r;
      });
      if (!result.paused) return;
    }
  })();
  // An error before the opening went through goes to `ready`; after that rejectReady does nothing any more.
  settled.catch(rejectReady);
  return { ready, settled: settled.catch(() => undefined) };
}
