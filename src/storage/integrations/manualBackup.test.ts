import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AutoBackupError, NameTakenError } from '../../engine/integrations/autoBackup';

// An Android folder in memory, behind the mocked Filesystem plugin.
const mem = vi.hoisted(() => ({
  files: new Map<string, string>(),
  permission: 'granted' as string,
  hang: false,
  failWrite: false,
  hidden: new Set<string>(),
  // The folder ASCEND exists only after a write with `recursive`.
  noDir: false,
  // So many renames fail without doing anything (a cold start).
  renameFails: 0,
  // So many renames copy to the real name and then report an error, which is how the plugin falls back.
  renameCopiesThenFails: 0,
  // So many times stat gives nothing for a backup (the check comes too soon).
  statMisses: 0,
  deleteFails: false,
  // A write answers only after so many ms (a late answer of the phone).
  writeDelayMs: 0,
  writes: 0,
  // So many times stat on a backup fails with another error than "does not exist".
  statErrors: 0,
  // So many times reading a backup back fails.
  readErrors: 0,
  // So many renames succeed while the bridge reports an error all the same.
  renameWorksThenFails: 0,
  // As on some phones: after a write straight into Documents Android indexes the file, and a rename that
  // overtakes it leaves a whole file that the app cannot see under its new name.
  indexRace: false,
  indexing: new Set<string>(),
  unseen: new Set<string>(),
  copyFails: false,
  // Reading a temporary file back fails, so nothing is known before the rename.
  tmpUnread: false,
}));

vi.mock('@capacitor/core', async (original) => ({
  ...(await original<typeof import('@capacitor/core')>()),
  Capacitor: { getPlatform: () => 'android', isNativePlatform: () => true },
}));
vi.mock('@capacitor/filesystem', async () => {
  const { fakeCapacitorPlugin } = await import('../../test/capacitorProxy');
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  // The path as the tests name it: in Documents as it is, in the app's own cache with CACHE/ before it.
  const at = (path: string, directory?: string) => (directory === 'CACHE' ? `CACHE/${path}` : path);
  return {
    Directory: { Documents: 'DOCUMENTS', Data: 'DATA', Cache: 'CACHE' },
    Encoding: { UTF8: 'utf8' },
    Filesystem: fakeCapacitorPlugin({
      checkPermissions: () => ({ publicStorage: mem.permission }),
      requestPermissions: () => {
        mem.permission = mem.permission === 'denied' ? 'denied' : 'granted';
        return { publicStorage: mem.permission };
      },
      stat: (o) => {
        const p = (o as { path: string }).path;
        if (p.endsWith('.json') && mem.statErrors > 0) {
          mem.statErrors--;
          throw new Error('I/O error');
        }
        if (!mem.files.has(p) || mem.unseen.has(p)) throw new Error('File does not exist');
        if (p.endsWith('.json') && mem.statMisses > 0) {
          mem.statMisses--;
          throw new Error('File does not exist');
        }
        return { size: bytes(mem.files.get(p)!) };
      },
      readFile: (o) => {
        const p = (o as { path: string }).path;
        if (p.endsWith('.json') && mem.readErrors > 0) {
          mem.readErrors--;
          throw new Error('I/O error');
        }
        if (p.endsWith('.tmp') && mem.tmpUnread) throw new Error('I/O error');
        if (!mem.files.has(p) || mem.unseen.has(p)) throw new Error("'readFile' failed because file does not exist.");
        return { data: mem.files.get(p)! };
      },
      writeFile: (o) => {
        if (mem.hang) return new Promise(() => undefined);
        if (mem.failWrite) throw new Error('No space left on device');
        const { path: bare, data, recursive, directory } = o as { path: string; data: string; recursive?: boolean; directory?: string };
        const path = at(bare, directory);
        if (directory !== 'CACHE') {
          if (mem.noDir && !recursive) throw new Error('Parent directory does not exist');
          mem.noDir = false;
          mem.indexing.add(path);
        }
        mem.writes++;
        if (mem.writeDelayMs > 0) {
          return new Promise((resolve) => setTimeout(() => {
            mem.files.set(path, data);
            resolve({});
          }, mem.writeDelayMs));
        }
        mem.files.set(path, data);
        return {};
      },
      mkdir: async () => {
        if (!mem.noDir) throw new Error('Directory already exists, cannot be overwritten.');
        mem.noDir = false;
      },
      copy: (o) => {
        const { from, to, directory, toDirectory } = o as { from: string; to: string; directory?: string; toDirectory?: string };
        if (mem.copyFails || mem.noDir) throw new Error('Parent directory does not exist');
        mem.files.set(at(to, toDirectory), mem.files.get(at(from, directory))!);
      },
      rename: (o) => {
        const { from, to } = o as { from: string; to: string };
        if (mem.renameFails > 0) {
          mem.renameFails--;
          throw new Error('rename failed');
        }
        if (mem.renameCopiesThenFails > 0) {
          mem.renameCopiesThenFails--;
          mem.files.set(to, mem.files.get(from)!);
          throw new Error('Unknown error');
        }
        // As the plugin really renames (ionfilesystem renameFile): the target goes first.
        if (mem.unseen.has(to)) throw new Error('rename failed');
        if (mem.indexRace && mem.indexing.has(from)) mem.unseen.add(to);
        mem.files.delete(to);
        if (mem.hidden.has(to)) throw new Error('rename failed');
        if (mem.renameWorksThenFails > 0) {
          mem.renameWorksThenFails--;
          mem.files.set(to, mem.files.get(from)!);
          mem.files.delete(from);
          throw new Error('bridge error');
        }
        mem.files.set(to, mem.files.get(from)!);
        mem.files.delete(from);
      },
      readdir: (o) => {
        const { path: bare, directory } = o as { path: string; directory?: string };
        const dir = directory === 'CACHE' ? 'CACHE/' : `${bare}/`;
        return { files: [...mem.files.keys()].filter((k) => k.startsWith(dir)).map((k) => ({ name: k.slice(dir.length) })) };
      },
      deleteFile: (o) => {
        const { path: bare, directory } = o as { path: string; directory?: string };
        const p = at(bare, directory);
        if (mem.deleteFails && p.endsWith('.json')) throw new Error('delete failed');
        mem.files.delete(p);
      },
    }),
  };
});

import { webBackupFileAdapter } from './backupFileAdapter';
import { manualBackupLimitMs } from '../../engine/integrations/manualBackup';
import { forgetManualBackupAttempts, runManualBackup, saveManualBackup } from './manualBackup';
import { APP_BACKUP_LABEL, appBackupFolder, newAttemptId, type AppBackupFolder, type Written } from '../../integrations/backupFolder';

const NOW = new Date(2026, 10, 2, 14, 30);
const NAME = 'ascend-2026-11-02-14u30.ascend-backup.json';
const TEXT = JSON.stringify({ backupSchemaVersion: 5, payload: {} });

beforeEach(() => {
  forgetManualBackupAttempts();
  mem.files.clear();
  mem.permission = 'granted';
  mem.hang = false;
  mem.failWrite = false;
  mem.hidden.clear();
  mem.noDir = false;
  mem.renameFails = 0;
  mem.renameCopiesThenFails = 0;
  mem.statMisses = 0;
  mem.deleteFails = false;
  mem.writeDelayMs = 0;
  mem.writes = 0;
  mem.statErrors = 0;
  mem.readErrors = 0;
  mem.renameWorksThenFails = 0;
  mem.indexRace = false;
  mem.tmpUnread = false;
  mem.indexing.clear();
  mem.unseen.clear();
  mem.copyFails = false;
});

describe('Back-up maken in the Android app', () => {
  it('writes to Documenten/ASCEND under its own name with date and time', async () => {
    const folder = appBackupFolder()!;
    const { name } = await saveManualBackup(folder, TEXT, { now: NOW });
    expect(name).toBe(NAME);
    expect([...mem.files.keys()]).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
  });

  it('never overwrites an existing file, not even a foreign file with the same name', async () => {
    mem.files.set(`ASCEND/${NAME}`, 'vreemd');
    const { name } = await saveManualBackup(appBackupFolder()!, TEXT, { now: NOW });
    expect(name).toBe('ascend-2026-11-02-14u30-2.ascend-backup.json');
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe('vreemd');
  });

  it('a name that turns out to be taken but that the app does not see: the next sequence number', async () => {
    mem.hidden.add(`ASCEND/${NAME}`);
    const { name } = await saveManualBackup(appBackupFolder()!, TEXT, { now: NOW });
    expect(name).toBe('ascend-2026-11-02-14u30-2.ascend-backup.json');
    expect([...mem.files.keys()].some((k) => k.endsWith('.tmp'))).toBe(false);
  });

  it('asks for permission after the tap if it is still missing (Android 10 and older)', async () => {
    mem.permission = 'prompt';
    await saveManualBackup(appBackupFolder()!, TEXT, { now: NOW });
    expect(mem.permission).toBe('granted');
  });

  it('no permission: a clear error and no file', async () => {
    mem.permission = 'denied';
    await expect(saveManualBackup(appBackupFolder()!, TEXT, { now: NOW })).rejects.toMatchObject({ reason: 'permission' });
    expect(mem.files.size).toBe(0);
  });

  it('timeout: the promise ends with an error instead of hanging', async () => {
    mem.hang = true;
    await expect(saveManualBackup(appBackupFolder()!, TEXT, { now: NOW, limitMs: 50 })).rejects.toMatchObject({ reason: 'timeout' });
  });

  it('the adapter returns the folder and the name', async () => {
    const result = await webBackupFileAdapter.saveBackup(new Blob([TEXT]), 'ascend-2026-11-02.ascend-backup.json');
    expect(result.success).toBe(true);
    expect(result.folder).toBe(APP_BACKUP_LABEL);
    expect(result.savedTo).toMatch(/^ascend-\d{4}-\d{2}-\d{2}-\d{2}u\d{2}(-\d+)?\.ascend-backup\.json$/);
    expect(result.viaDownload).toBeUndefined();
  });
});

describe('outcome and Laatste back-up', () => {
  const prepare = async () => ({ text: TEXT, fileName: 'x.ascend-backup.json', logIds: ['log_a', 'log_b'] });

  it('succeeded: visible outcome and Laatste back-up updated, with the trainings in the file', async () => {
    const markMade = vi.fn(async () => undefined);
    const outcome = await runManualBackup({ prepare, adapter: webBackupFileAdapter, markMade });
    expect(outcome.status).toBe('saved');
    expect(markMade).toHaveBeenCalledTimes(1);
    expect(markMade.mock.calls[0]).toEqual([expect.any(String), { kind: 'folder', label: APP_BACKUP_LABEL }, ['log_a', 'log_b']]);
  });

  it('failed: an error with a reason and Laatste back-up stays untouched', async () => {
    mem.failWrite = true;
    const markMade = vi.fn(async () => undefined);
    const outcome = await runManualBackup({ prepare, adapter: webBackupFileAdapter, markMade });
    expect(outcome).toEqual({ status: 'failed', message: expect.stringMatching(/^Opslaan lukte niet: /) });
    expect(markMade).not.toHaveBeenCalled();
  });

  it('timeout: an error and Laatste back-up stays untouched', async () => {
    const markMade = vi.fn(async () => undefined);
    const adapter = { saveBackup: async () => { throw new AutoBackupError('timeout'); } };
    const outcome = await runManualBackup({ prepare, adapter, markMade });
    expect(outcome).toMatchObject({ status: 'failed', message: expect.stringContaining('te lang') });
    expect(markMade).not.toHaveBeenCalled();
  });

  it('the whole route has a time limit, also when the preparation hangs', async () => {
    const markMade = vi.fn(async () => undefined);
    const outcome = await runManualBackup({ prepare: () => new Promise(() => undefined), adapter: webBackupFileAdapter, markMade, limitMs: 50 });
    expect(outcome).toMatchObject({ status: 'failed', message: expect.stringContaining('Kijk in de map of hij er toch staat') });
    expect(markMade).not.toHaveBeenCalled();
  });

  it('the time limit grows with the runs that have watch series, up to 90 seconds', () => {
    expect([0, 8, 312, 600, 5000].map(manualBackupLimitMs)).toEqual([30_000, 30_800, 61_200, 90_000, 90_000]);
  });

  it('counting the runs that fails or never answers does not stop the backup', async () => {
    vi.useFakeTimers();
    const deps = { prepare, adapter: { saveBackup: async () => ({ success: true, savedTo: 'x.json', folder: 'Documents/ASCEND' }) }, markMade: async () => undefined };
    expect(await runManualBackup({ ...deps, runsWithSeries: async () => { throw new Error('kapot'); } })).toMatchObject({ status: 'saved' });
    const silent = runManualBackup({ ...deps, runsWithSeries: () => new Promise(() => undefined) });
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await silent).toMatchObject({ status: 'saved' });
    vi.useRealTimers();
  });

  it('a slow preparation gets the longer time', async () => {
    vi.useFakeTimers();
    const slow = async () => { await new Promise((resolve) => setTimeout(resolve, 45_000)); return prepare(); };
    const made = runManualBackup({ prepare: slow, adapter: { saveBackup: async () => ({ success: true }) }, markMade: async () => undefined, runsWithSeries: async () => 312 });
    await vi.advanceTimersByTimeAsync(46_000);
    expect(await made).toMatchObject({ status: 'saved' });
    vi.useRealTimers();
  });

  it('a slow write gets what is left of the whole limit, not a fixed 20 seconds', async () => {
    mem.writeDelayMs = 25_000;
    vi.useFakeTimers();
    const markMade = vi.fn(async () => undefined);
    const made = runManualBackup({ prepare, adapter: webBackupFileAdapter, markMade, runsWithSeries: async () => 312 });
    await vi.advanceTimersByTimeAsync(40_000);
    expect(await made).toMatchObject({ status: 'saved' });
    expect(markMade).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('a second tap never starts a second file while the first may still write', async () => {
    mem.writeDelayMs = 80_000;
    vi.useFakeTimers();
    const folder = appBackupFolder()!;
    const first = saveManualBackup(folder, TEXT, { now: NOW, limitMs: 85_000 });
    await vi.advanceTimersByTimeAsync(65_000);
    const second = saveManualBackup(folder, TEXT, { now: NOW, limitMs: 85_000 });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await Promise.all([first, second])).toEqual([{ name: NAME }, { name: NAME }]);
    expect(mem.writes).toBe(1);
    vi.useRealTimers();
  });

  it('a second tap that joins a running write names the trainings of that file, not its own', async () => {
    mem.writeDelayMs = 60;
    const marked: (string[] | undefined)[] = [];
    const tap = (logIds: string[]) => runManualBackup({ prepare: async () => ({ text: TEXT, fileName: 'x.json', logIds }), adapter: webBackupFileAdapter, markMade: async (_at, _where, ids) => { marked.push(ids); } });
    await Promise.all([tap(['log_a']), new Promise((resolve) => setTimeout(resolve, 20)).then(() => tap(['log_a', 'log_b']))]);
    expect(mem.writes).toBe(1);
    expect(marked).toEqual([['log_a'], ['log_a']]);
  });

  it('after the limit nothing is saved any more: no download or dialog after "lukte niet"', async () => {
    const saveBackup = vi.fn(async () => ({ success: true }));
    const outcome = await runManualBackup({ prepare: async () => { await new Promise((resolve) => setTimeout(resolve, 60)); return prepare(); }, adapter: { saveBackup }, markMade: async () => undefined, limitMs: 20 });
    expect(outcome.status).toBe('failed');
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(saveBackup).not.toHaveBeenCalled();
  });

  it('a hanging Laatste back-up does not report a written file as failed', async () => {
    const outcome = await runManualBackup({ prepare, adapter: { saveBackup: async () => ({ success: true, savedTo: 'x.json', folder: 'Documents/ASCEND' }) }, markMade: () => new Promise(() => undefined), limitMs: 50 });
    expect(outcome).toEqual({ status: 'saved', name: 'x.json', folder: 'Documents/ASCEND' });
  });

  it('a successful backup is never reported as failed, not even when Laatste back-up fails', async () => {
    const markMade = vi.fn(async () => { throw new Error('opslag vol'); });
    const outcome = await runManualBackup({ prepare, adapter: webBackupFileAdapter, markMade });
    expect(outcome.status).toBe('saved');
  });

  it('an existing file is not replaced in the folder itself either (neverReplace)', async () => {
    mem.files.set(`ASCEND/${NAME}`, 'vreemd');
    mem.hidden.add(`ASCEND/${NAME}`);
    await saveManualBackup(appBackupFolder()!, TEXT, { now: NOW });
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe('vreemd');
  });

  it('aborted by the user: no error and nothing updated', async () => {
    const markMade = vi.fn(async () => undefined);
    const outcome = await runManualBackup({ prepare, adapter: { saveBackup: async () => ({ success: false }) }, markMade });
    expect(outcome).toEqual({ status: 'cancelled' });
    expect(markMade).not.toHaveBeenCalled();
  });
});

// On a cold start a first tap can report a failure while the file is there; the second tap must not add a file with -2.
describe('the first tap after opening', () => {
  const N2 = 'ascend-2026-11-02-14u30-2.ascend-backup.json';
  const names = () => [...mem.files.keys()];
  const fast = { now: NOW, verifyPauseMs: 0 };
  // A folder that could not read the text back before the rename, so only the check afterwards counts.
  const unproven = (): AppBackupFolder => {
    const folder = appBackupFolder()!;
    return { ...folder, write: async (...a: Parameters<typeof folder.write>) => ({ ...(await folder.write(...a) as Written), proven: false }) };
  };

  it('cold start, the rename fails once: still the first name, no sequence number and no leftover', async () => {
    mem.renameFails = 1;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('the rename reports an error while the file is there: succeeded under the first name, never -2', async () => {
    mem.renameCopiesThenFails = 1;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
  });

  it('the folder ASCEND does not exist yet: it is made at writing', async () => {
    mem.noDir = true;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('name taken by a really different file: a sequence number, and the other stays whole', async () => {
    mem.files.set(`ASCEND/${NAME}`, 'een eerdere back-up');
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: N2 });
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe('een eerdere back-up');
  });

  it('writing succeeds, checking comes too early: the second look is good and there is no error', async () => {
    // The first two checks do not see the file yet.
    mem.statMisses = 2;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('writing succeeds, checking keeps failing: the real reason, the file is gone and the next tap gets the first name', async () => {
    const original = mem.files.set.bind(mem.files);
    // The file arrives damaged: shorter than what was written.
    mem.files.set = (k, v) => original(k, k.endsWith('.tmp') ? v.slice(0, 5) : v);
    const outcome = await runManualBackup({ prepare: async () => ({ text: TEXT, fileName: 'x.json' }), adapter: { saveBackup: async (d) => ({ success: true, savedTo: (await saveManualBackup(appBackupFolder()!, await d.text(), fast)).name }) }, markMade: async () => undefined });
    mem.files.set = original;
    expect(outcome).toEqual({ status: 'failed', message: 'Opslaan lukte niet: het bestand kwam niet heel in de map. Probeer het nog eens.' });
    expect(names()).toEqual([]);
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('one character changes on the way, the same size: damaged, and an earlier file is not touched', async () => {
    const original = mem.files.set.bind(mem.files);
    mem.files.set = (k, v) => original(k, k.endsWith('.tmp') ? v.replace('{', ' ') : v);
    await expect(saveManualBackup(appBackupFolder()!, TEXT, fast)).rejects.toMatchObject({ reason: 'write', step: 'verify' });
    mem.files.set = original;
    expect(names()).toEqual([]);
  });

  it('read back whole, and then the check hangs: succeeded', async () => {
    const real = appBackupFolder()!;
    const folder = { ...real, verify: () => new Promise<never>(() => undefined) };
    expect(await saveManualBackup(folder, TEXT, { ...fast, aftercareMs: 10, limitMs: 2_000 })).toEqual({ name: NAME });
  });

  it('a copy that stayed in the cache of the app goes with the next backup', async () => {
    mem.files.set('CACHE/ascend-2026-11-01-09u00.ascend-backup.json.ascpogingmi0abc12x9k3.tmp', 'half');
    mem.files.set('CACHE/kaart.png', 'iets anders');
    const running = `CACHE/ascend-2026-11-02.ascend-backup.json.${newAttemptId(new Date())}.tmp`;
    mem.files.set(running, 'the automatic one, busy now');
    await saveManualBackup(appBackupFolder()!, TEXT, fast);
    expect(names().sort()).toEqual([`ASCEND/${NAME}`, running, 'CACHE/kaart.png'].sort());
  });

  it('checking fails and removing too: the next tap replaces your own half file, without -2', async () => {
    mem.tmpUnread = true;
    const original = mem.files.set.bind(mem.files);
    mem.files.set = (k, v) => original(k, k.endsWith('.tmp') ? v.slice(0, 5) : v);
    mem.deleteFails = true;
    await expect(saveManualBackup(appBackupFolder()!, TEXT, fast)).rejects.toMatchObject({ reason: 'write', step: 'verify' });
    mem.files.set = original;
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    mem.deleteFails = false;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
  });

  it('renaming succeeds, the bridge still reports an error and the first read back fails: the file stays and it has succeeded', async () => {
    mem.renameWorksThenFails = 1;
    mem.readErrors = 1;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
  });

  it('after an error at the name reading back keeps failing: the file stays, and the next tap replaces it without -2', async () => {
    mem.renameWorksThenFails = 1;
    mem.readErrors = 3;
    await expect(saveManualBackup(appBackupFolder()!, TEXT, fast)).rejects.toMatchObject({ reason: 'write', step: 'unread' });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
    const later = TEXT.replace('{}', '{"later":true}');
    expect(await saveManualBackup(appBackupFolder()!, later, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(later);
  });

  it('stat hiccups on a name where a really different file is: taken, so a sequence number and the other stays whole', async () => {
    mem.files.set(`ASCEND/${NAME}`, 'een eerdere back-up');
    mem.statErrors = 2;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: N2 });
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe('een eerdere back-up');
    expect(mem.files.get(`ASCEND/${N2}`)).toBe(TEXT);
  });

  it('after a clean rename reading back fails three times: read back before the rename, so it succeeded', async () => {
    mem.readErrors = 3;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
  });

  it('the earlier file is only tidied once the new one was seen', async () => {
    for (const [looks, expected] of [[['ok'], ['keep', 'tidy']], [[], []]] as const) {
      const folder = { ...appBackupFolder()! };
      const left: ('ok' | 'unknown')[] = [...looks];
      const did: string[] = [];
      folder.write = async () => ({ proven: true, keep: async () => void did.push('keep'), undo: async () => void did.push('undo') });
      folder.tidy = async () => void did.push('tidy');
      folder.verify = async () => left.shift() ?? 'unknown';
      expect(await saveManualBackup(folder, TEXT, fast)).toEqual({ name: NAME });
      expect(did).toEqual(expected);
    }
  });

  it('read back wrong once and then not readable: never reported as made, and the file stays', async () => {
    const folder = { ...appBackupFolder()! };
    let looks = 0;
    folder.verify = async () => (++looks === 1 ? 'broken' : 'unknown');
    await expect(saveManualBackup(folder, TEXT, fast)).rejects.toMatchObject({ reason: 'write', step: 'unread' });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('the same without the read before the rename: the file stays, and the next tap replaces it without -2', async () => {
    const folder = unproven();
    mem.readErrors = 3;
    await expect(saveManualBackup(folder, TEXT, fast)).rejects.toMatchObject({ reason: 'write', step: 'unread' });
    // The complete backup is still there: a read error never removes anything.
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
    const later = TEXT.replace('{}', '{"later":true}');
    expect(await saveManualBackup(folder, later, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(later);
  });

  it('after a clean rename stat hiccups three times: then too the file stays', async () => {
    // The looks beforehand (exists, twice) see a free name; after that stat fails at every check.
    const folder = unproven();
    const verify = folder.verify.bind(folder);
    folder.verify = async (n, b) => {
      mem.statErrors = 1;
      return verify(n, b);
    };
    await expect(saveManualBackup(folder, TEXT, fast)).rejects.toMatchObject({ reason: 'write', step: 'unread' });
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
  });

  it('Android indexes a file in Documents while it is renamed: the backup never goes that way, so it can be read back', async () => {
    mem.indexRace = true;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(mem.unseen.size).toBe(0);
    expect([...mem.files.keys()]).toEqual([`ASCEND/${NAME}`]);
  });

  it('the copy does not work and the app cannot see the renamed file: it was read back before, so it succeeded', async () => {
    mem.indexRace = true;
    mem.copyFails = true;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(mem.unseen.has(`ASCEND/${NAME}`)).toBe(true);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('never read back, not before the rename either: the sentence says it is not checked, not that saving failed', async () => {
    const blind = { ...unproven(), verify: async () => 'unknown' as const };
    const outcome = await runManualBackup({ prepare: async () => ({ text: TEXT, fileName: 'x.json' }), adapter: { saveBackup: async (d) => ({ success: true, savedTo: (await saveManualBackup(blind, await d.text(), fast)).name }) }, markMade: async () => undefined });
    expect(outcome).toEqual({ status: 'failed', message: 'Je back-up is weggeschreven, maar ASCEND kan niet nakijken of hij heel is. Maak er voor de zekerheid nog een.' });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('a good backup is never lost to a broken successor: the earlier file comes back', async () => {
    const folder = unproven();
    // Tap 1: written whole, reading back fails three times; the file stays.
    mem.readErrors = 3;
    await expect(saveManualBackup(folder, TEXT, fast)).rejects.toMatchObject({ step: 'unread' });
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
    // Tap 2 in the same minute may replace it, but the new file arrives cut off.
    const original = mem.files.set.bind(mem.files);
    mem.files.set = (k, v) => original(k, k.endsWith('.tmp') ? v.slice(0, 5) : v);
    await expect(saveManualBackup(folder, TEXT.replace('{}', '{"later":true}'), fast)).rejects.toMatchObject({ step: 'verify' });
    mem.files.set = original;
    // The whole backup of tap 1 is back, and nothing else.
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
  });

  it('stat keeps hiccuping on a name where a really different file is: it is never overwritten', async () => {
    mem.files.set(`ASCEND/${NAME}`, 'een eerdere back-up');
    mem.statErrors = 999;
    await expect(saveManualBackup(appBackupFolder()!, TEXT, fast)).rejects.toMatchObject({ reason: 'write', step: 'names' });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe('een eerdere back-up');
  });

  it('stat hiccups three times in a row on a really different file: taken, a sequence number, and the other stays whole', async () => {
    mem.files.set(`ASCEND/${NAME}`, 'een eerdere back-up');
    // Both looks at the first name, and the first look at the second.
    mem.statErrors = 3;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: N2 });
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe('een eerdere back-up');
  });

  it('stat hiccups once on an empty folder: after a second look simply the first name, no sequence number', async () => {
    mem.statErrors = 1;
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('after a successful backup own leftovers of that name go away, and nothing else', async () => {
    mem.files.set(`ASCEND/${NAME}.ascpogingmi0abc12x9k3.tmp`, 'half');
    mem.files.set(`ASCEND/${NAME}.ascpogingmi0abc12x9k3.old`, 'opzij');
    mem.files.set('ASCEND/notities.txt', 'van jou');
    // Not a leftover of an attempt: someone renamed a backup, also with a word of ten characters or more. Those stay,
    // and so does a leftover of an older app, which lacks the fixed beginning.
    const yours = [`${NAME}.old`, `${NAME}.mijn kopie.old`, `${NAME}.kopie.old`, `${NAME}.mijnkopie1.old`, `${NAME}.zondagavond2.tmp`, `${NAME}.mi0abc12x9k3.old`, 'ascend-2026-11-01-09u00.ascend-backup.json.x.old'].map((n) => `ASCEND/${n}`);
    for (const n of yours) mem.files.set(n, 'van jou');
    expect(await saveManualBackup(appBackupFolder()!, TEXT, fast)).toEqual({ name: NAME });
    expect(names().sort()).toEqual([...yours, `ASCEND/${NAME}`, 'ASCEND/notities.txt'].sort());
  });

  it('the temporary file does not succeed: the sentence about space, and nothing is left behind', async () => {
    mem.failWrite = true;
    await expect(saveManualBackup(appBackupFolder()!, TEXT, fast)).rejects.toMatchObject({ reason: 'write', step: 'temp' });
    expect(names()).toEqual([]);
  });

  it('second tap while the first is still running: the same attempt, one file, the same name', async () => {
    mem.writeDelayMs = 30;
    const folder = appBackupFolder()!;
    const [a, b] = await Promise.all([saveManualBackup(folder, TEXT, fast), saveManualBackup(folder, TEXT, fast)]);
    expect(a).toEqual({ name: NAME });
    expect(b).toEqual({ name: NAME });
    expect(mem.writes).toBe(1);
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('late answer after the time limit: first "duurde te lang", the tap after reports the same file and makes no second', async () => {
    mem.writeDelayMs = 60;
    const folder = appBackupFolder()!;
    await expect(saveManualBackup(folder, TEXT, { ...fast, limitMs: 10 })).rejects.toMatchObject({ reason: 'timeout' });
    // The phone answers after all; the next tap falls in the same minute.
    expect(await saveManualBackup(folder, TEXT, fast)).toEqual({ name: NAME });
    expect(mem.writes).toBe(1);
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(TEXT);
  });

  it('an attempt that never answers does not hold the button forever: after the limit a new one begins', async () => {
    mem.hang = true;
    const folder = appBackupFolder()!;
    await expect(saveManualBackup(folder, TEXT, { ...fast, limitMs: 10 })).rejects.toMatchObject({ reason: 'timeout' });
    mem.hang = false;
    expect(await saveManualBackup(folder, TEXT, { ...fast, staleMs: 0 })).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('a given up attempt that still lands in the same minute: the new tap replaces it, one file and no -2', async () => {
    mem.writeDelayMs = 60;
    const folder = appBackupFolder()!;
    await expect(saveManualBackup(folder, TEXT, { ...fast, limitMs: 10 })).rejects.toMatchObject({ reason: 'timeout' });
    // The first attempt counts as given up (staleMs 0) and still writes; the second falls in the same minute.
    const text2 = JSON.stringify({ backupSchemaVersion: 5, payload: { tweede: true } });
    expect(await saveManualBackup(folder, text2, { ...fast, staleMs: 0 })).toEqual({ name: NAME });
    await new Promise((r) => setTimeout(r, 150));
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('the given up attempt only lands after the new one: it puts nothing beside it and cleans up nothing', async () => {
    const folder = appBackupFolder()!;
    mem.writeDelayMs = 80;
    await expect(saveManualBackup(folder, TEXT, { ...fast, limitMs: 10 })).rejects.toMatchObject({ reason: 'timeout' });
    mem.writeDelayMs = 0;
    const text2 = JSON.stringify({ backupSchemaVersion: 5, payload: { tweede: true } });
    expect(await saveManualBackup(folder, text2, { ...fast, staleMs: 0 })).toEqual({ name: NAME });
    await new Promise((r) => setTimeout(r, 150));
    expect(names()).toEqual([`ASCEND/${NAME}`]);
    expect(mem.files.get(`ASCEND/${NAME}`)).toBe(text2);
  });

  it('a given up attempt that met a foreign file: the new tap never replaces that file', async () => {
    const NAME2 = NAME.replace('.ascend-backup', '-2.ascend-backup');
    const stored = new Map<string, string>();
    const replacedForeign: string[] = [];
    let hangLook = true;
    const folder: AppBackupFolder = {
      platform: 'app',
      access: async () => 'ready',
      requestAccess: async () => true,
      where: async () => ({ kind: 'folder', label: APP_BACKUP_LABEL }),
      installId: async () => 'installatie',
      // The first name is taken by a file the app cannot see; the look at the second hangs at first.
      exists: async (n) => (n === NAME2 && hangLook ? new Promise<boolean>(() => undefined) : stored.has(n)),
      write: async (n, text, _id, opts) => {
        if (n === NAME) {
          if (!opts?.neverReplace) replacedForeign.push(n);
          throw new NameTakenError(n);
        }
        stored.set(n, text);
      },
      verify: async () => 'ok',
      remove: async () => undefined,
    };
    await expect(saveManualBackup(folder, TEXT, { ...fast, limitMs: 20 })).rejects.toMatchObject({ reason: 'timeout' });
    hangLook = false;
    expect(await saveManualBackup(folder, TEXT, { ...fast, staleMs: 0 })).toEqual({ name: NAME2 });
    expect(replacedForeign).toEqual([]);
  });

  it('finishing (keep) keeps hanging: after its own limit the backup has simply succeeded', async () => {
    const real = appBackupFolder()!;
    const folder = { ...real, write: async (...args: Parameters<typeof real.write>) => {
      const w = await real.write(...args);
      return { proven: false, keep: () => new Promise<void>(() => undefined), undo: w ? w.undo : async () => undefined };
    } };
    expect(await saveManualBackup(folder, TEXT, { ...fast, aftercareMs: 10, limitMs: 2_000 })).toEqual({ name: NAME });
    expect(names()).toEqual([`ASCEND/${NAME}`]);
  });

  it('cleaning up (tidy) keeps hanging: after its own limit the backup has simply succeeded, and a next tap can go again', async () => {
    const real = appBackupFolder()!;
    const folder = { ...real, tidy: () => new Promise<void>(() => undefined) };
    expect(await saveManualBackup(folder, TEXT, { ...fast, aftercareMs: 10, limitMs: 2_000 })).toEqual({ name: NAME });
    expect(await saveManualBackup(folder, TEXT, { ...fast, aftercareMs: 10, limitMs: 2_000 })).toEqual({ name: NAME.replace('.ascend-backup', '-2.ascend-backup') });
  });
});
