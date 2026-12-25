// A step that already ran is skipped without writing, a backup that was put back makes them run again, and a repair
// that hangs does not hold the opening. Made-up data only.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { missingBootSteps, runBootMigrations } from './bootMigrations';
import { MetaRepo, applyBackupWrites, seedIfEmpty, wipeAllData } from './database';
import { BOOT_MIGRATIONS, BOOT_MIGRATIONS_KEY, type BootMigrationRecord } from '../../engine/core/bootWatch';
import { BOOT_FAILURES_KEY, type BootFailureRecord } from '../../engine/core/bootFailures';
import { probeStorage } from './storageProbe';
import { setPageLife, storageOpenFor, whenStorageOpen } from './lifecycle';

// The repairs before the one under test, made instant: with a limit of a few milliseconds a real repair on a busy
// machine could go over it.
const quickRepairs = { syncGr5MilestoneDefinitions: async () => undefined, migrateStrengthProgramDefault: async () => undefined };

async function countWrites<T>(fn: () => Promise<T>): Promise<string[]> {
  const writes: string[] = [];
  const spies = (['put', 'add', 'delete', 'clear'] as const).map((method) => {
    const original = IDBObjectStore.prototype[method] as (...args: unknown[]) => unknown;
    return vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (this: IDBObjectStore, ...args: unknown[]) {
      writes.push(`${method} ${this.name}`);
      return original.apply(this, args);
    } as never);
  });
  try {
    await fn();
    return writes;
  } finally {
    spies.forEach((s) => s.mockRestore());
  }
}

describe('opstartstappen', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await wipeAllData();
  });

  it('every step in the queue has a function', () => {
    expect(missingBootSteps()).toEqual([]);
  });

  it('reports every step that runs, and remembers what was done', async () => {
    const seen: string[] = [];
    await runBootMigrations({ build: 'v1', onStep: (id) => seen.push(id) });
    expect(seen).toEqual([BOOT_MIGRATIONS_KEY, ...BOOT_MIGRATIONS.map((m) => m.id)]);
    const record = await MetaRepo.get<BootMigrationRecord>(BOOT_MIGRATIONS_KEY);
    expect(record?.build).toBe('v1');
    expect(record?.done).toHaveLength(BOOT_MIGRATIONS.length);
  });

  it('the second time in the same version: read once, write nothing, no step', async () => {
    await runBootMigrations({ build: 'v1' });
    const seen: string[] = [];
    const writes = await countWrites(() => runBootMigrations({ build: 'v1', onStep: (id) => seen.push(id) }));
    expect(writes).toEqual([]);
    expect(seen).toEqual([BOOT_MIGRATIONS_KEY]);
  });

  it('a new version runs everything once more', async () => {
    await runBootMigrations({ build: 'v1' });
    const seen: string[] = [];
    await runBootMigrations({ build: 'v2', onStep: (id) => seen.push(id) });
    expect(seen).toHaveLength(BOOT_MIGRATIONS.length + 1);
  });

  it('a restored back-up makes the steps run again', async () => {
    await runBootMigrations({ build: 'v1' });
    await applyBackupWrites({ meta: { adviceResponses: {} } });
    expect(await MetaRepo.get(BOOT_MIGRATIONS_KEY)).toBeUndefined();
    const seen: string[] = [];
    await runBootMigrations({ build: 'v1', onStep: (id) => seen.push(id) });
    expect(seen).toHaveLength(BOOT_MIGRATIONS.length + 1);
  });

  it('a repair step that hangs does not stop opening, and runs again next time', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const hangs = () => new Promise<never>(() => undefined);
    const { skipped } = await runBootMigrations({ build: 'v1', stepLimitMs: 50, overrides: { ...quickRepairs, restorePatternSessionsRemovedByPrescription: async () => undefined, normalizePlannedSessionWeeks: async () => undefined, mergeDuplicateWeeklyPrescriptionLines: hangs } });
    warn.mockRestore();
    expect(skipped).toEqual(['mergeDuplicateWeeklyPrescriptionLines', 'releaseSystemMoves', 'migrateGoalKinds', 'tidyOldProposals', 'tidyDoubleMornings', 'restoreKrachtblokGymNames']);
    const record = await MetaRepo.get<BootMigrationRecord>(BOOT_MIGRATIONS_KEY);
    expect(record?.done.some((k) => k.startsWith('mergeDuplicateWeeklyPrescriptionLines@'))).toBe(false);
    const seen: string[] = [];
    await runBootMigrations({ build: 'v1', onStep: (id) => seen.push(id) });
    expect(seen).toEqual([BOOT_MIGRATIONS_KEY, 'mergeDuplicateWeeklyPrescriptionLines', 'releaseSystemMoves', 'migrateGoalKinds', 'tidyOldProposals', 'tidyDoubleMornings', 'restoreKrachtblokGymNames']);
  });
});

// An error is not a hang.
describe('a repair step that throws an error', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await wipeAllData();
  });

  const fails = () => Promise.reject(new Error('nagemaakte fout'));

  it('only that step drops: the repair steps after it run and count as run, except a clean-up that builds on it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const seen: string[] = [];
    const result = await runBootMigrations({ build: 'v1', onStep: (id) => seen.push(id), overrides: { ...quickRepairs, mergeDuplicateWeeklyPrescriptionLines: fails } });
    expect(error).toHaveBeenCalledTimes(1);
    // Tidying sums old lines up, so after a failed merge it waits a start.
    expect(result.skipped).toEqual(['mergeDuplicateWeeklyPrescriptionLines', 'tidyOldProposals']);
    // Nothing runs any more, so the caller has nothing to wait for.
    expect(result.pending).toBeUndefined();
    expect(seen).toEqual([BOOT_MIGRATIONS_KEY, ...BOOT_MIGRATIONS.map((m) => m.id).filter((id) => id !== 'tidyOldProposals')]);
    const record = await MetaRepo.get<BootMigrationRecord>(BOOT_MIGRATIONS_KEY);
    expect(record?.done.some((k) => k.startsWith('mergeDuplicateWeeklyPrescriptionLines@'))).toBe(false);
    expect(record?.done).toHaveLength(BOOT_MIGRATIONS.length - 2);
    for (const id of ['releaseSystemMoves', 'migrateGoalKinds']) {
      expect(record?.done.some((k) => k.startsWith(`${id}@`))).toBe(true);
    }
    expect(record?.done.some((k) => k.startsWith('tidyOldProposals@'))).toBe(false);
  });

  it('the next start retries only the failed step, and remembers it when it succeeds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await runBootMigrations({ build: 'v1', overrides: { ...quickRepairs, mergeDuplicateWeeklyPrescriptionLines: fails } });
    const again: string[] = [];
    const second = await runBootMigrations({ build: 'v1', onStep: (id) => again.push(id), overrides: { mergeDuplicateWeeklyPrescriptionLines: fails } });
    expect(again).toEqual([BOOT_MIGRATIONS_KEY, 'mergeDuplicateWeeklyPrescriptionLines']);
    expect(second.skipped).toEqual(['mergeDuplicateWeeklyPrescriptionLines', 'tidyOldProposals']);
    const third: string[] = [];
    const ok = await runBootMigrations({ build: 'v1', onStep: (id) => third.push(id) });
    expect(third).toEqual([BOOT_MIGRATIONS_KEY, 'mergeDuplicateWeeklyPrescriptionLines', 'tidyOldProposals']);
    expect(ok.skipped).toEqual([]);
    const record = await MetaRepo.get<BootMigrationRecord>(BOOT_MIGRATIONS_KEY);
    expect(record?.done).toHaveLength(BOOT_MIGRATIONS.length);
  });

  // The count in `meta` makes a step that fails at every start visible in the diagnosis.
  it('a step that fails every start counts on in meta, and disappears from the counter once it succeeds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await runBootMigrations({ build: 'v1', overrides: { ...quickRepairs, mergeDuplicateWeeklyPrescriptionLines: fails } });
    expect((await MetaRepo.get<BootFailureRecord>(BOOT_FAILURES_KEY))?.mergeDuplicateWeeklyPrescriptionLines.count).toBe(1);
    await runBootMigrations({ build: 'v1', overrides: { mergeDuplicateWeeklyPrescriptionLines: fails } });
    const two = await MetaRepo.get<BootFailureRecord>(BOOT_FAILURES_KEY);
    expect(Object.keys(two ?? {})).toEqual(['mergeDuplicateWeeklyPrescriptionLines']);
    expect(two?.mergeDuplicateWeeklyPrescriptionLines.count).toBe(2);
    await runBootMigrations({ build: 'v1' });
    expect(await MetaRepo.get(BOOT_FAILURES_KEY)).toBeUndefined();
  });

  it('a step that throws at once, without a promise, counts as the same error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const throwsAtOnce = (() => {
      throw new Error('nagemaakte fout');
    }) as () => Promise<unknown>;
    const { skipped } = await runBootMigrations({ build: 'v1', overrides: { ...quickRepairs, releaseSystemMoves: throwsAtOnce } });
    expect(skipped).toEqual(['releaseSystemMoves']);
  });

  it('an error and then a step that hangs: only the hanging stops the rest', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const hangs = () => new Promise<never>(() => undefined);
    const result = await runBootMigrations({ build: 'v1', stepLimitMs: 30, overrides: { ...quickRepairs, restorePatternSessionsRemovedByPrescription: async () => undefined, normalizePlannedSessionWeeks: async () => undefined, mergeDuplicateWeeklyPrescriptionLines: fails, releaseSystemMoves: hangs } });
    expect(result.skipped).toEqual(['mergeDuplicateWeeklyPrescriptionLines', 'releaseSystemMoves', 'migrateGoalKinds', 'tidyOldProposals', 'tidyDoubleMornings', 'restoreKrachtblokGymNames']);
    expect(result.pending).toBeDefined();
  });
});

describe('storage lets go when the app is put away', () => {
  it('a transaction may only start while in view', () => {
    expect(storageOpenFor('visible')).toBe(true);
    expect(storageOpenFor('hidden')).toBe(false);
    expect(storageOpenFor('frozen')).toBe(false);
  });

  it('whoever needs storage while the app is hidden waits until it is back', async () => {
    setPageLife('hidden');
    let through = false;
    const waiting = whenStorageOpen().then(() => (through = true));
    await new Promise((r) => setTimeout(r, 10));
    expect(through).toBe(false);
    setPageLife('frozen');
    await new Promise((r) => setTimeout(r, 10));
    expect(through).toBe(false);
    setPageLife('visible');
    await waiting;
    expect(through).toBe(true);
  });
});

describe('the probe: does storage answer?', () => {
  it('yes, with normal storage', async () => {
    expect(await probeStorage(1_000)).toBe('answers');
  });

  it('no, when the read does not come back within the limit', async () => {
    expect(await probeStorage(30, () => new Promise(() => undefined))).toBe('silent');
  });

  it('an error is also an answer', async () => {
    expect(await probeStorage(1_000, () => Promise.reject(new Error('nee')))).toBe('answers');
  });
});

describe('an essential step', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('has no limit: opening waits for it', async () => {
    let done = false;
    const slow = () => new Promise<void>((r) => setTimeout(() => ((done = true), r()), 80));
    await runBootMigrations({ build: 'v1', stepLimitMs: 20, overrides: { seedIfEmpty: slow } });
    expect(done).toBe(true);
  });

  it('after a hanging repair step the other repair steps only come next time', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const hangs = () => new Promise<never>(() => undefined);
    const { skipped } = await runBootMigrations({ build: 'v1', stepLimitMs: 20, overrides: { ...quickRepairs, restorePatternSessionsRemovedByPrescription: hangs } });
    warn.mockRestore();
    expect(skipped).toEqual(['restorePatternSessionsRemovedByPrescription', 'normalizePlannedSessionWeeks', 'mergeDuplicateWeeklyPrescriptionLines', 'releaseSystemMoves', 'migrateGoalKinds', 'tidyOldProposals', 'tidyDoubleMornings', 'restoreKrachtblokGymNames']);
  });
});

describe('a window whose lock has been taken over', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('twice at once, the first cancelled after step 1: it stops before the next step, the second runs everything', async () => {
    let cancelled = false;
    const seenA: string[] = [];
    const seenB: string[] = [];
    let second: Promise<unknown> | undefined;
    const first = runBootMigrations({
      build: 'v1',
      isCancelled: () => cancelled,
      onStep: (id) => seenA.push(id),
      overrides: {
        seedIfEmpty: async () => {
          await seedIfEmpty();
          // Here another window takes the lock over and starts by itself.
          cancelled = true;
          second = runBootMigrations({ build: 'v1', onStep: (id) => seenB.push(id) });
        },
      },
    });
    const resultA = await first;
    await second;
    expect(resultA.cancelled).toBe(true);
    expect(seenA).toEqual([BOOT_MIGRATIONS_KEY, 'seedIfEmpty']);
    expect(seenB).toContain('mergeDuplicateWeeklyPrescriptionLines');
    const record = await MetaRepo.get<BootMigrationRecord>(BOOT_MIGRATIONS_KEY);
    expect(record?.done).toHaveLength(BOOT_MIGRATIONS.length);
  });
});
