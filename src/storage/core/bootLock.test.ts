// The lock is never held without working and never let go while something still writes. Made-up data only.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BootLockStolen, runBootUnderLock, type LockManagerLike } from './bootLock';
import { runBootMigrations } from './bootMigrations';
import { BOOT_MIGRATIONS_KEY } from '../../engine/core/bootWatch';
import { seedIfEmpty, wipeAllData } from './database';

// A simple lock like `navigator.locks`: one holder at a time, the rest in line.
function fakeLocks() {
  let held = false;
  const queue: (() => void)[] = [];
  const log: string[] = [];
  const locks: LockManagerLike = {
    async request(_name, _options, fn) {
      log.push('gevraagd');
      if (held) await new Promise<void>((r) => queue.push(r));
      held = true;
      log.push('gekregen');
      try {
        return await fn();
      } finally {
        held = false;
        log.push('los');
        queue.shift()?.();
      }
    },
  };
  return { locks, log, isHeld: () => held };
}

function page(open: boolean) {
  let isOpen = open;
  let waiters: (() => void)[] = [];
  return {
    isOpen: () => isOpen,
    whenOpen: () => (isOpen ? Promise.resolve() : new Promise<void>((r) => waiters.push(r))),
    set(next: boolean) {
      isOpen = next;
      if (next) {
        const w = waiters;
        waiters = [];
        w.forEach((fn) => fn());
      }
    },
  };
}

const tick = (ms = 10) => new Promise((r) => setTimeout(r, ms));

describe('the start-up lock', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await wipeAllData();
  });

  it('a hidden starting page only asks for the lock when it is in view', async () => {
    const { locks, log } = fakeLocks();
    const p = page(false);
    const run = vi.fn(async () => ({ skipped: [] }));
    const { ready, settled } = runBootUnderLock({ locks, run, whenOpen: p.whenOpen, isOpen: p.isOpen });
    await tick();
    expect(log).toEqual([]);
    expect(run).not.toHaveBeenCalled();
    p.set(true);
    await ready;
    await settled;
    expect(log).toEqual(['gevraagd', 'gekregen', 'los']);
  });

  it('if the page goes out of view during the steps, the lock is released until it is back', async () => {
    const { locks, log, isHeld } = fakeLocks();
    const p = page(true);
    const seen: string[] = [];
    let readyDone = false;
    const { ready, settled } = runBootUnderLock({
      locks,
      whenOpen: p.whenOpen,
      isOpen: p.isOpen,
      run: (shouldPause) =>
        runBootMigrations({
          build: 'v1',
          shouldPause,
          onStep: (id) => {
            seen.push(id);
            // Halfway through the steps the app goes to the background.
            if (id === 'migrateGoalRouteProfiles') p.set(false);
          },
        }),
    });
    void ready.then(() => (readyDone = true));
    await tick(200);
    expect(isHeld()).toBe(false);
    expect(readyDone).toBe(false);
    expect(log).toEqual(['gevraagd', 'gekregen', 'los']);
    p.set(true);
    await ready;
    await settled;
    expect(log).toEqual(['gevraagd', 'gekregen', 'los', 'gevraagd', 'gekregen', 'los']);
    // Every step ran exactly once.
    expect(seen.filter((id) => id === 'seedIfEmpty')).toHaveLength(1);
    expect(seen.filter((id) => id === 'mergeDuplicateWeeklyPrescriptionLines')).toHaveLength(1);
  });

  it('a repair step over its time: opening goes on, the lock stays held until the step is done', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { locks, isHeld } = fakeLocks();
    const p = page(true);
    let finish!: () => void;
    let stepDone = false;
    const slow = () =>
      new Promise<void>((r) => {
        finish = () => {
          stepDone = true;
          r();
        };
      });
    let settledDone = false;
    const { ready, settled } = runBootUnderLock({
      locks,
      whenOpen: p.whenOpen,
      isOpen: p.isOpen,
      run: (shouldPause) => runBootMigrations({ build: 'v1', stepLimitMs: 20, shouldPause, overrides: { syncGr5MilestoneDefinitions: async () => undefined, migrateStrengthProgramDefault: async () => undefined, restorePatternSessionsRemovedByPrescription: slow } }),
    });
    void settled.then(() => (settledDone = true));
    const skipped = await ready;
    expect(skipped).toContain('restorePatternSessionsRemovedByPrescription');
    // The opening went through, but the step still runs: the lock stays, and whoever writes the plan after the steps
    // still waits.
    await tick(50);
    expect(isHeld()).toBe(true);
    expect(settledDone).toBe(false);
    finish();
    await settled;
    expect(stepDone).toBe(true);
    expect(isHeld()).toBe(false);
    warn.mockRestore();
  });

  it('an error in an essential step arrives at opening', async () => {
    const { locks } = fakeLocks();
    const p = page(true);
    const { ready } = runBootUnderLock({ locks, whenOpen: p.whenOpen, isOpen: p.isOpen, run: async () => Promise.reject(new Error('stuk')) });
    await expect(ready).rejects.toThrow('stuk');
  });
});

describe('Toch openen: taking over the lock', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('the window whose lock is taken over stops before the next step and reports BootLockStolen', async () => {
    // As in Web Locks: whoever steals gets the lock at once, and the old holder gets an AbortError.
    let holderReject: ((err: unknown) => void) | null = null;
    const log: string[] = [];
    const locks: LockManagerLike = {
      request(_name, options, fn) {
        return new Promise((resolve, reject) => {
          if (options.steal) {
            holderReject?.(new DOMException('stolen', 'AbortError'));
            log.push('gestolen');
          } else {
            holderReject = reject;
          }
          fn().then(resolve, reject);
        });
      },
    };
    const p = page(true);
    const seenA: string[] = [];
    let stealer: { ready: Promise<string[]>; settled: Promise<void> } | undefined;
    const a = runBootUnderLock({
      locks, whenOpen: p.whenOpen, isOpen: p.isOpen,
      run: (shouldPause, isCancelled) =>
        runBootMigrations({
          build: 'v1', shouldPause, isCancelled,
          onStep: (id) => seenA.push(id),
          overrides: {
            seedIfEmpty: async () => {
              await seedIfEmpty();
              stealer = runBootUnderLock({ locks, steal: true, whenOpen: p.whenOpen, isOpen: p.isOpen, run: (sp, ic) => runBootMigrations({ build: 'v1', shouldPause: sp, isCancelled: ic }) });
            },
          },
        }),
    });
    await expect(a.ready).rejects.toBeInstanceOf(BootLockStolen);
    await stealer!.ready;
    await a.settled;
    await tick(50);
    expect(log).toEqual(['gestolen']);
    expect(seenA).toEqual([BOOT_MIGRATIONS_KEY, 'seedIfEmpty']);
  });
});

describe('an aborted transaction in a step', () => {
  it('stays an AbortError of the step itself, not a taken-over lock', async () => {
    const { locks } = fakeLocks();
    const p = page(true);
    const aborted = new DOMException('The transaction was aborted', 'AbortError');
    const { ready } = runBootUnderLock({ locks, whenOpen: p.whenOpen, isOpen: p.isOpen, run: async () => Promise.reject(aborted) });
    await expect(ready).rejects.toBe(aborted);
  });
});
