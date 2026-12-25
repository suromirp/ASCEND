import { describe, expect, it, vi } from 'vitest';
import { isAttemptRest, newAttemptId, verifySettled, writeThroughTemp, type Held, type TempFs } from './backupFolder';
import { AutoBackupError, NameTakenError } from '../engine/integrations/autoBackup';

const NAME = 'ascend-2026-11-02.ascend-backup.json';

// A folder in memory that renames as the plugin really does (ionfilesystem `renameFile`): the target goes first. So an
// existing file does not protect itself; the layer has to. `hidden`: names that are taken but that the app cannot see
// (Android 11 and newer, a file of an earlier installation), so renaming to them fails, as it does for `failRenameTo`.
function memoryFs(start: Record<string, string> = {}, opts: { hidden?: string[]; failRenameTo?: string[] } = {}) {
  const files = new Map(Object.entries(start));
  const hidden = new Set(opts.hidden ?? []);
  const failTo = new Set(opts.failRenameTo ?? []);
  const fs: TempFs = {
    pauseMs: 0,
    exists: async (n) => files.has(n),
    writeFile: async (n, text) => {
      files.set(n, text);
    },
    rename: async (from, to) => {
      if (!files.has(from)) throw new Error('missing');
      files.delete(to);
      if (hidden.has(to) || failTo.has(to)) throw new Error('rename failed');
      files.set(to, files.get(from)!);
      files.delete(from);
    },
    remove: async (n) => {
      files.delete(n);
    },
    holds: async (n, text): Promise<Held> => (!files.has(n) ? 'absent' : files.get(n) === text ? 'same' : 'different'),
  };
  return { fs, files };
}

describe('writing via a temporary file', () => {
  it('a free name: temporary file with the id of the attempt, then renamed', async () => {
    const { fs, files } = memoryFs();
    await writeThroughTemp(fs, NAME, 'nieuw', 'p1');
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });

  it('an own file from today is first set aside and only removed after a successful rename and keep', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    const renames: string[] = [];
    const spy: TempFs = { ...fs, rename: async (from, to) => { renames.push(`${from} > ${to}`); await fs.rename(from, to); } };
    await (await writeThroughTemp(spy, NAME, 'nieuw', 'p1')).keep();
    expect(renames).toEqual([`${NAME} > ${NAME}.p1.old`, `${NAME}.p1.tmp > ${NAME}`]);
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });

  it('if the rename keeps failing, the own file comes back and the temporary one is gone', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    const broken: TempFs = {
      ...fs,
      pauseMs: 0,
      rename: async (from, to) => {
        if (from.endsWith('.tmp')) throw new Error('rename failed');
        await fs.rename(from, to);
      },
    };
    const err = await writeThroughTemp(broken, NAME, 'nieuw', 'p1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AutoBackupError);
    expect((err as AutoBackupError).step).toBe('rename');
    expect([...files]).toEqual([[NAME, 'oud']]);
  });

  it('first call after a cold start: the rename fails once and then succeeds, without a sequence number', async () => {
    const { fs, files } = memoryFs();
    let calls = 0;
    const cold: TempFs = {
      ...fs,
      pauseMs: 0,
      rename: async (from, to) => {
        if (++calls === 1) throw new Error('rename failed');
        await fs.rename(from, to);
      },
    };
    await writeThroughTemp(cold, NAME, 'nieuw', 'p1', { neverReplace: true });
    expect(calls).toBe(2);
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });

  it('the rename reports an error while the file is already there: succeeded, and the temporary file is gone', async () => {
    // The plugin's fallback: it copies to the real name and then reports an error, because the temporary file would not
    // go.
    const { fs, files } = memoryFs();
    let calls = 0;
    const copied: TempFs = {
      ...fs,
      pauseMs: 0,
      rename: async (from, to) => {
        calls++;
        files.set(to, files.get(from)!);
        throw new Error('Unknown error');
      },
    };
    await writeThroughTemp(copied, NAME, 'nieuw', 'p1', { neverReplace: true });
    expect(calls).toBe(1);
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });

  it('the plugin\'s copy broke off halfway: the half file is removed and there is no sequence number', async () => {
    const { fs, files } = memoryFs();
    const half: TempFs = {
      ...fs,
      pauseMs: 0,
      rename: async (from, to) => {
        files.set(to, files.get(from)!.slice(0, 2));
        throw new Error('Unknown error');
      },
    };
    const err = await writeThroughTemp(half, NAME, 'nieuw', 'p1', { neverReplace: true }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AutoBackupError);
    expect((err as AutoBackupError).step).toBe('rename');
    expect(files.size).toBe(0);
  });

  it('the rename reports an error and the name stays empty: taken by a file the app cannot see', async () => {
    const { fs, files } = memoryFs({}, { hidden: [NAME] });
    await expect(writeThroughTemp(fs, NAME, 'nieuw', 'p1')).rejects.toBeInstanceOf(NameTakenError);
    expect(files.size).toBe(0);
  });

  it('a name that seemed free but is taken: NameTakenError, and nothing is left behind', async () => {
    const { fs, files } = memoryFs({}, { hidden: [NAME] });
    await expect(writeThroughTemp(fs, NAME, 'nieuw', 'p1')).rejects.toBeInstanceOf(NameTakenError);
    expect(files.size).toBe(0);
  });

  it('a temporary file of an aborted old attempt stays untouched', async () => {
    const { fs, files } = memoryFs({ [`${NAME}.oud.tmp`]: 'half', [`${NAME}.oud.old`]: 'vorige' });
    await writeThroughTemp(fs, NAME, 'nieuw', 'p2');
    expect(files.get(`${NAME}.oud.tmp`)).toBe('half');
    expect(files.get(`${NAME}.oud.old`)).toBe('vorige');
    expect(files.get(NAME)).toBe('nieuw');
  });

  it('neverReplace: an existing name gives NameTakenError at once and nothing changes', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'vreemd' });
    await expect(writeThroughTemp(fs, NAME, 'nieuw', 'p1', { neverReplace: true })).rejects.toBeInstanceOf(NameTakenError);
    expect([...files]).toEqual([[NAME, 'vreemd']]);
  });

  it('neverReplace on a free name simply writes', async () => {
    const { fs, files } = memoryFs();
    await writeThroughTemp(fs, NAME, 'nieuw', 'p1', { neverReplace: true });
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });
  it('renaming succeeds, the bridge still reports an error and the first read back fails: the file stays and it succeeded', async () => {
    const { fs, files } = memoryFs();
    let reads = 0;
    const bridge: TempFs = {
      ...fs,
      rename: async (from, to) => {
        await fs.rename(from, to);
        throw new Error('bridge error');
      },
      holds: async (n, text) => {
        if (++reads === 2) throw new Error('read failed');
        return fs.holds!(n, text);
      },
    };
    await writeThroughTemp(bridge, NAME, 'nieuw', 'p1', { neverReplace: true });
    // Once before the rename, and twice after it because the first of those fails.
    expect(reads).toBe(3);
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });

  it('a read before the rename that never answers does not hold the backup, and proves nothing', async () => {
    vi.useFakeTimers();
    const { fs, files } = memoryFs();
    const made = writeThroughTemp({ ...fs, holds: () => new Promise(() => undefined) }, NAME, 'nieuw', 'p1', { neverReplace: true });
    await vi.advanceTimersByTimeAsync(6_000);
    expect((await made).proven).toBe(false);
    expect([...files]).toEqual([[NAME, 'nieuw']]);
    vi.useRealTimers();
  });

  it('reading back keeps failing: the file stays and the error is checking, no sequence number', async () => {
    const { fs, files } = memoryFs();
    const blind: TempFs = {
      ...fs,
      rename: async (from, to) => {
        await fs.rename(from, to);
        throw new Error('bridge error');
      },
      holds: async () => 'unknown',
    };
    const err = await writeThroughTemp(blind, NAME, 'nieuw', 'p1', { neverReplace: true }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AutoBackupError);
    expect((err as AutoBackupError).step).toBe('unread');
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });

  it('an own file was set aside and reading back fails: nothing is removed, not the old one either', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    const blind: TempFs = {
      ...fs,
      rename: async (from, to) => {
        await fs.rename(from, to);
        if (from.endsWith('.tmp')) throw new Error('bridge error');
      },
      holds: async () => 'unknown',
    };
    await expect(writeThroughTemp(blind, NAME, 'nieuw', 'p1')).rejects.toMatchObject({ step: 'unread' });
    expect(Object.fromEntries(files)).toEqual({ [NAME]: 'nieuw', [`${NAME}.p1.old`]: 'oud' });
  });

  it('the look whether the name is free falters: that counts as taken, and the file that is there stays whole', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'van jou' });
    const flaky: TempFs = {
      ...fs,
      exists: async (n) => {
        if (n === NAME) throw new Error('stat failed');
        return fs.exists(n);
      },
    };
    await expect(writeThroughTemp(flaky, NAME, 'nieuw', 'p1', { neverReplace: true })).rejects.toBeInstanceOf(NameTakenError);
    expect([...files]).toEqual([[NAME, 'van jou']]);
  });

  it('neverReplace: if something appears under the name during writing, it is not replaced', async () => {
    const { fs, files } = memoryFs();
    const racing: TempFs = {
      ...fs,
      writeFile: async (n, text) => {
        await fs.writeFile(n, text);
        files.set(NAME, 'van een ander');
      },
    };
    await expect(writeThroughTemp(racing, NAME, 'nieuw', 'p1', { neverReplace: true })).rejects.toBeInstanceOf(NameTakenError);
    expect([...files]).toEqual([[NAME, 'van een ander']]);
  });
  it('the old file is only removed after keep: until then it stays aside', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    const written = await writeThroughTemp(fs, NAME, 'nieuw', 'p1');
    expect(Object.fromEntries(files)).toEqual({ [NAME]: 'nieuw', [`${NAME}.p1.old`]: 'oud' });
    await written.keep();
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });

  it('undo: the new file is broken, so it is removed and the old one comes back', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    const written = await writeThroughTemp(fs, NAME, 'nieuw', 'p1');
    await written.undo();
    expect([...files]).toEqual([[NAME, 'oud']]);
  });

  it('undo: removing the broken file fails, and still the old one comes back under the name', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    const stuck: TempFs = {
      ...fs,
      remove: async (n) => {
        if (n === NAME) throw new Error('delete failed');
        await fs.remove(n);
      },
    };
    const written = await writeThroughTemp(stuck, NAME, 'nieuw', 'p1');
    await written.undo();
    expect([...files]).toEqual([[NAME, 'oud']]);
  });

  it('undo on a free name only removes the new file', async () => {
    const { fs, files } = memoryFs();
    const written = await writeThroughTemp(fs, NAME, 'nieuw', 'p1', { neverReplace: true });
    await written.undo();
    expect(files.size).toBe(0);
  });
});

describe('an attempt that no longer counts', () => {
  it('no longer wanted: the temporary file is removed and the newer back-up under the name stays untouched', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'nieuwer' });
    const err = await writeThroughTemp(fs, NAME, 'ouder', 'p1', { stillWanted: () => false }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AutoBackupError);
    expect([...files]).toEqual([[NAME, 'nieuwer']]);
  });

  it('no longer wanted on a free name: nothing is put under the name', async () => {
    const { fs, files } = memoryFs();
    await expect(writeThroughTemp(fs, NAME, 'ouder', 'p1', { stillWanted: () => false })).rejects.toBeInstanceOf(AutoBackupError);
    expect(files.size).toBe(0);
  });

  it('the question is only asked after the temporary file, just before the name', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'nieuwer' });
    let wanted = true;
    const slow: TempFs = { ...fs, writeFile: async (n, t) => { await fs.writeFile(n, t); wanted = false; } };
    await expect(writeThroughTemp(slow, NAME, 'ouder', 'p1', { stillWanted: () => wanted })).rejects.toBeInstanceOf(AutoBackupError);
    expect([...files]).toEqual([[NAME, 'nieuwer']]);
  });

  it('a rename that reports an error late while the attempt no longer counts: the newer back-up stays, .old is not put back', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    let wanted = true;
    // The rename lands but reports an error only after the time limit; meanwhile a newer attempt wrote the name.
    const late: TempFs = {
      ...fs,
      rename: async (from, to) => {
        if (!from.endsWith('.tmp')) return fs.rename(from, to);
        await fs.rename(from, to);
        wanted = false;
        files.set(NAME, 'nieuwer');
        throw new Error('rename failed');
      },
    };
    await expect(writeThroughTemp(late, NAME, 'ouder', 'p1', { stillWanted: () => wanted })).rejects.toBeInstanceOf(AutoBackupError);
    expect(files.get(NAME)).toBe('nieuwer');
    expect([...files.keys()].filter((n) => n.endsWith('.tmp'))).toEqual([]);
  });

  it('the same late error without a question: the old behaviour, the half copy is removed and .old comes back', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    const late: TempFs = {
      ...fs,
      rename: async (from, to) => {
        if (!from.endsWith('.tmp')) return fs.rename(from, to);
        await fs.rename(from, to);
        files.set(NAME, 'half');
        throw new Error('rename failed');
      },
    };
    await expect(writeThroughTemp(late, NAME, 'nieuw', 'p1')).rejects.toBeInstanceOf(AutoBackupError);
    expect([...files]).toEqual([[NAME, 'oud']]);
  });

  it('still wanted: the normal path, with the old file aside until keep', async () => {
    const { fs, files } = memoryFs({ [NAME]: 'oud' });
    const written = await writeThroughTemp(fs, NAME, 'nieuw', 'p1', { stillWanted: () => true });
    expect(Object.fromEntries(files)).toEqual({ [NAME]: 'nieuw', [`${NAME}.p1.old`]: 'oud' });
    await written.keep();
    expect([...files]).toEqual([[NAME, 'nieuw']]);
  });
});

describe('checking does not give up too early', () => {
  it('not readable the first time, readable the second time: good', async () => {
    let calls = 0;
    expect(await verifySettled({ verify: async () => ++calls > 1 }, NAME, 5, { pauseMs: 0 })).toBe('ok');
    expect(calls).toBe(2);
  });

  it('if it keeps failing, it stops after three times', async () => {
    let calls = 0;
    const verify = async () => {
      calls++;
      throw new Error('stat failed');
    };
    // An error while checking says nothing about the file.
    expect(await verifySettled({ verify }, NAME, 5, { pauseMs: 0 })).toBe('unknown');
    expect(calls).toBe(3);
  });

  it('read but it is wrong: broken, and that differs from not readable', async () => {
    expect(await verifySettled({ verify: async () => 'broken' }, NAME, 5, { pauseMs: 0 })).toBe('broken');
    expect(await verifySettled({ verify: async () => false }, NAME, 5, { pauseMs: 0 })).toBe('broken');
    expect(await verifySettled({ verify: async () => 'unknown' }, NAME, 5, { pauseMs: 0 })).toBe('unknown');
  });

  it('read once and wrong, then not readable: doubtful, also when the later look hangs', async () => {
    let calls = 0;
    expect(await verifySettled({ verify: async () => (++calls === 1 ? 'broken' : 'unknown') }, NAME, 5, { pauseMs: 0 })).toBe('doubtful');
    calls = 0;
    const hangs = () => (++calls === 1 ? Promise.resolve('broken' as const) : new Promise<never>(() => undefined));
    expect(await verifySettled({ verify: hangs }, NAME, 5, { pauseMs: 0, limitMs: 20 })).toBe('doubtful');
  });
});

describe('leftovers of an attempt', () => {
  it('only an id with the fixed start counts as leftover; an own word of ten characters does not', () => {
    const id = newAttemptId(new Date(2026, 10, 15, 20));
    expect(isAttemptRest(`${NAME}.${id}.tmp`, NAME)).toBe(true);
    expect(isAttemptRest(`${NAME}.${id}.old`, NAME)).toBe(true);
    for (const yours of ['mijnkopie1', 'zondagavond2', 'kopie', 'mi0abc12x9k3', 'ascpoging']) {
      expect(isAttemptRest(`${NAME}.${yours}.old`, NAME)).toBe(false);
    }
    // A leftover on another name does not count.
    expect(isAttemptRest(`ascend-2026-11-01.ascend-backup.json.${id}.tmp`, NAME)).toBe(false);
  });

  it('two attempts get a different id', () => {
    const now = new Date(2026, 10, 15, 20);
    expect(newAttemptId(now)).not.toBe(newAttemptId(now));
  });
});
