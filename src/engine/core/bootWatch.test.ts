import { describe, expect, it } from 'vitest';
import { BOOT_STEAL_FLAG, bootLockChoice, BOOT_MIGRATIONS, BOOT_MIGRATIONS_KEY, backupFailedLines, bootStepLine, bootStepName, bootStuckLines, bootWatchStage, migrationsToRun, recordAfter, runBoot, storageSilentAdvice, type BootStep } from './bootWatch';

describe('the watchdog at opening', () => {
  it('first quiet, after 6 s what is happening, after 20 s a way out', () => {
    expect(bootWatchStage(0)).toBe('quiet');
    expect(bootWatchStage(5_999)).toBe('quiet');
    expect(bootWatchStage(6_000)).toBe('slow');
    expect(bootWatchStage(19_999)).toBe('slow');
    expect(bootWatchStage(20_000)).toBe('stuck');
  });

  it('names the step in ordinary words, without dashes', () => {
    const steps: BootStep[] = ['migraties', 'gegevens', 'planning'];
    expect(steps.map((s) => bootStepName(s))).toEqual(['migraties', 'gegevens lezen', 'planning']);
    expect(bootStepLine('planning')).toBe('Je planning wordt bijgewerkt…');
    expect(steps.map(bootStepLine).join(' ')).not.toMatch(new RegExp('[\\u2013\\u2014]'));
  });
});

describe('the order of opening', () => {
  it('shows the app even when the planning never finishes', async () => {
    const seen: string[] = [];
    await runBoot({
      migrate: async () => void seen.push('migrate'),
      load: async () => void seen.push('load'),
      onStep: (s) => seen.push(`stap ${s}`),
      onReady: () => seen.push('klaar'),
      background: () => new Promise<void>(() => undefined),
    });
    expect(seen).toEqual(['stap migraties', 'migrate', 'stap gegevens', 'load', 'stap planning', 'klaar']);
  });

  it('an error in the planning in the background does not hold up opening', async () => {
    let ready = false;
    const original = console.error;
    console.error = () => undefined;
    try {
      await runBoot({ migrate: async () => undefined, load: async () => undefined, onStep: () => undefined, onReady: () => (ready = true), background: () => Promise.reject(new Error('kapot')) });
      await new Promise((r) => setTimeout(r, 0));
    } finally {
      console.error = original;
    }
    expect(ready).toBe(true);
  });

  it('an error while reading reaches the caller, so that the screen can give a notice', async () => {
    await expect(runBoot({ migrate: async () => undefined, load: () => Promise.reject(new Error('opslag')), onStep: () => undefined, onReady: () => undefined, background: async () => undefined })).rejects.toThrow('opslag');
  });
});

describe('the exact migration step', () => {
  it('names the part and where it is in the line', () => {
    expect(bootStepName('migraties', 'normalizePlannedSessionWeeks')).toBe(`migraties, onderdeel normalizePlannedSessionWeeks (9 van ${BOOT_MIGRATIONS.length})`);
    expect(bootStepName('migraties', null)).toBe('migraties');
    expect(bootStepName('migraties', BOOT_MIGRATIONS_KEY)).toBe('migraties, de eerste leesactie (welke onderdelen al klaar zijn)');
    expect(bootStepName('migraties', 'bestaat niet')).toBe('migraties');
  });

  it('a step that already ran for this version does not run again', () => {
    const build = 'abc123';
    expect(migrationsToRun(undefined, build)).toHaveLength(BOOT_MIGRATIONS.length);
    let record = recordAfter(undefined, build, BOOT_MIGRATIONS[0]);
    record = recordAfter(record, build, BOOT_MIGRATIONS[1]);
    expect(migrationsToRun(record, build).map((m) => m.id)).toEqual(BOOT_MIGRATIONS.slice(2).map((m) => m.id));
    // The same step twice counts once.
    expect(recordAfter(record, build, BOOT_MIGRATIONS[1]).done).toHaveLength(2);
  });

  it('a new version of the app, or of the step, lets it run again', () => {
    const all = BOOT_MIGRATIONS.reduce((r, m) => recordAfter(r, 'v1', m), undefined as ReturnType<typeof recordAfter> | undefined);
    expect(migrationsToRun(all, 'v1')).toEqual([]);
    expect(migrationsToRun(all, 'v2')).toHaveLength(BOOT_MIGRATIONS.length);
    const bumped = BOOT_MIGRATIONS.map((m, i) => (i === 3 ? { ...m, version: m.version + 1 } : m));
    expect(migrationsToRun(all, 'v1', bumped).map((m) => m.id)).toEqual([BOOT_MIGRATIONS[3].id]);
  });

  it('a broken memory counts as nothing done', () => {
    expect(migrationsToRun({ build: 'v1', done: 'x' as unknown as string[] }, 'v1')).toHaveLength(BOOT_MIGRATIONS.length);
  });

  it('the first steps are indispensable, the repair steps are not', () => {
    const essential = (id: string) => BOOT_MIGRATIONS.find((m) => m.id === id)?.essential;
    expect(essential('seedIfEmpty')).toBe(true);
    expect(essential('migrateToGoalEngine')).toBe(true);
    expect(essential('mergeDuplicateWeeklyPrescriptionLines')).toBe(false);
    expect(essential('normalizePlannedSessionWeeks')).toBe(false);
  });
});

describe('when opening hangs', () => {
  it('if storage does not answer, the screen says what you do and that your data stays', () => {
    const lines = bootStuckLines('migraties', 'seedIfEmpty', 'silent').join(' ');
    expect(lines).toContain('migraties, onderdeel seedIfEmpty (1 van');
    expect(lines).toContain('ander venster open, of is iets vastgelopen');
    expect(lines).toContain('Apps, Chrome, Geforceerd stoppen');
    expect(lines).toContain('Je gegevens blijven staan');
  });

  it('if storage does answer, no guessing about Chrome', () => {
    const lines = bootStuckLines('gegevens', null, 'answers').join(' ');
    expect(lines).toContain('gegevens lezen');
    expect(lines).toContain('De opslag antwoordt wel');
    expect(lines).not.toContain('Geforceerd');
  });

  it('no result of the probe yet: that is stated too', () => {
    expect(bootStuckLines('migraties', null, null).join(' ')).toContain('Even kijken of de opslag nog antwoordt');
  });

  it('the back-up says honestly that it fails, with the same help', () => {
    expect(backupFailedLines('silent')).toEqual(['De back-up lukt nu niet.', ...storageSilentAdvice()]);
    expect(backupFailedLines('silent', true)).toEqual(['De back-up lukt nu niet, om dezelfde reden: de opslag antwoordt niet.']);
    expect(backupFailedLines('answers').join(' ')).not.toContain('Geforceerd');
  });

  it('no dashes in the texts', () => {
    const all = [...bootStuckLines('migraties', 'seedIfEmpty', 'silent'), ...bootStuckLines('planning', null, 'answers'), ...backupFailedLines('silent'), ...backupFailedLines(null)].join(' ');
    expect(all).not.toMatch(new RegExp('[\\u2013\\u2014]'));
  });
});

describe('waiting for the lock or taking over (Toch openen)', () => {
  const store = (initial: Record<string, string> = {}) => {
    const data = { ...initial };
    return { data, getItem: (k: string) => data[k] ?? null, removeItem: (k: string) => void delete data[k] };
  };

  it('without a flag: wait', () => {
    expect(bootLockChoice(store())).toBe('wait');
  });

  it('with the flag: take over, and the flag is gone afterwards (but once)', () => {
    const s = store({ [BOOT_STEAL_FLAG]: '1' });
    expect(bootLockChoice(s)).toBe('steal');
    expect(s.data[BOOT_STEAL_FLAG]).toBeUndefined();
    expect(bootLockChoice(s)).toBe('wait');
  });

  it('without sessionStorage, or when it throws an error: wait', () => {
    expect(bootLockChoice(null)).toBe('wait');
    const broken = { getItem: () => { throw new Error('geblokkeerd'); }, removeItem: () => undefined };
    expect(bootLockChoice(broken)).toBe('wait');
  });

  it('a flag that cannot be cleared is not used: otherwise every reload steals again', () => {
    const sticky = { getItem: () => '1', removeItem: () => { throw new Error('nee'); } };
    expect(bootLockChoice(sticky)).toBe('wait');
  });
});
