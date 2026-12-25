import { beforeEach, describe, expect, it } from 'vitest';
import { MetaRepo, PlanChangeProposalsRepo, PlannedSessionsRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { forgetHalfWritten, forgetAutoBackupFolder, getAutoBackupStatus, noteBackupMade, readAutoBackupState, runAutoBackupIfDue } from './autoBackup';
import { CURRENT_BACKUP_SCHEMA_VERSION } from './backupTypes';
import { buildBackupEnvelope } from './backupExport';
import { normalizeBackupToCurrentModel } from './backupNormalize';
import { migrateAutoBackupSettings } from '../core/migrations';
import { AutoBackupError, autoBackupFailureText, NameTakenError, type AutoBackupFailureReason } from '../../engine/integrations/autoBackup';
import { isAttemptRest, writeThroughTemp, type AutoBackupTarget, type FolderAccess, type TempFs } from '../../integrations/backupFolder';
import type { PlannedSession, SessionLog } from '../../models/training';

// Made-up data: one planned session, so that there is something to keep. MONDAY really is a Monday.
const session: PlannedSession = { id: 'ps_a', templateId: 'tpl_easy_run', scheduledDate: '2026-11-03', weekStartDate: '2026-11-02', status: 'planned', order: 0 };
const MONDAY = new Date(2026, 10, 2, 8, 0);
const name = (day: string) => `ascend-${day}.ascend-backup.json`;

const INSTALL = 'installatie-a';

// A folder in memory with the files that were there. `foreign` files are not from the automatic backup: the folder
// refuses to overwrite them, so that a test fails when it happens after all.
function fakeTarget(opts: {
  access?: FolderAccess;
  fail?: AutoBackupFailureReason | 'hang' | 'boom';
  files?: string[];
  foreign?: string[];
  label?: string;
  install?: string;
  corrupt?: boolean;
  hangAccess?: boolean;
  hidden?: string[];
  verifyFails?: number;
  verifyUnknown?: number;
  removeFails?: boolean;
} = {}) {
  let verifyFails = opts.verifyFails ?? 0;
  let verifyUnknown = opts.verifyUnknown ?? 0;
  const files = new Map<string, string>([...(opts.files ?? []), ...(opts.foreign ?? [])].map((f) => [f, '{}']));
  const foreign = new Set(opts.foreign ?? []);
  const removed: string[] = [];
  const overwritten: string[] = [];
  const attempts: string[] = [];
  const hidden = new Set(opts.hidden ?? []);
  const target: AutoBackupTarget = {
    platform: 'app',
    access: async () => (opts.hangAccess ? new Promise<FolderAccess>(() => undefined) : opts.access ?? 'ready'),
    where: async () => ({ kind: 'folder', label: opts.label ?? 'Interne opslag > Documents > ASCEND' }),
    exists: async (n) => files.has(n),
    write: async (n, text, attemptId) => {
      attempts.push(attemptId);
      if (hidden.has(n)) throw new NameTakenError(n);
      if (opts.fail === 'hang') return new Promise<void>(() => undefined);
      if (opts.fail === 'boom') throw new Error('kapot');
      if (opts.fail) throw new AutoBackupError(opts.fail);
      if (foreign.has(n)) throw new Error(`vreemd bestand overschreven: ${n}`);
      if (files.has(n)) overwritten.push(n);
      files.set(n, opts.corrupt ? text.slice(0, 10) : text);
    },
    verify: async (n, bytes) => {
      if (verifyUnknown-- > 0) return 'unknown';
      return verifyFails-- > 0 ? false : new TextEncoder().encode(files.get(n) ?? '').length === bytes;
    },
    remove: async (n) => {
      if (foreign.has(n)) throw new Error(`vreemd bestand weggehaald: ${n}`);
      if (opts.removeFails) throw new Error('weghalen lukte niet');
      removed.push(n);
      files.delete(n);
    },
    installId: async () => opts.install ?? INSTALL,
  };
  return { target, files, removed, overwritten, attempts };
}

describe('the automatic backup', () => {
  beforeEach(async () => {
    forgetHalfWritten();
    await wipeAllData();
    await PlannedSessionsRepo.put(session);
  });

  it('at the moment itself makes the same file as Back-up maken, with the date in the name', async () => {
    const { target, files } = fakeTarget();
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    const [[file, text]] = [...files];
    expect(file).toMatch(/^ascend-\d{4}-\d{2}-\d{2}\.ascend-backup\.json$/);
    const envelope = JSON.parse(text);
    expect(envelope.backupSchemaVersion).toBe(CURRENT_BACKUP_SCHEMA_VERSION);
    // The same schema and the same import.
    expect(normalizeBackupToCurrentModel(envelope).plannedSessions?.map((s) => s.id)).toEqual(['ps_a']);
    expect((await SettingsRepo.get()).lastExportedAt).toBe(MONDAY.toISOString());
    const state = await readAutoBackupState();
    expect(state.where).toEqual({ kind: 'folder', label: 'Interne opslag > Documents > ASCEND' });
    expect(state.files).toEqual([file]);
  });

  it('writes schema 6: a repeated explanation is in the file once and comes back on import', async () => {
    const why = 'Na elke wijziging gaan je weken langs vaste regels; wat vanzelf gepland was, wordt rechtgezet.';
    const check = (id: string, minute: number) => ({ id, trigger: 'plan_check' as const, issue: 'Weekcontrole', changes: [], alternatives: [], consequences: 'Duurloop van di 3 naar wo 4', explanation: why, createdAt: new Date(2026, 10, 1, 7, minute).toISOString() });
    await PlanChangeProposalsRepo.put(check('pc_1', 0));
    await PlanChangeProposalsRepo.put(check('pc_2', 5));
    const { target, files } = fakeTarget();
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    const [[, text]] = [...files];
    expect(text.split(why)).toHaveLength(2);
    expect(text).toContain('"$tekst"');
    const back = normalizeBackupToCurrentModel(JSON.parse(text));
    expect(back.planChangeProposals?.map((p) => p.explanation)).toEqual([why, why]);
    expect(back.skippedInvalid).toBe(0);
  });

  it('waits when the moment has not come yet, or when it is off', async () => {
    const { target, files } = fakeTarget();
    await SettingsRepo.set({ lastExportedAt: new Date(2026, 10, 1, 19).toISOString() });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('not-due');
    await SettingsRepo.set({ lastExportedAt: undefined, autoBackup: 'off' });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('off');
    expect(files.size).toBe(0);
  });

  it('an empty app gets no backup', async () => {
    await wipeAllData();
    const { target, files } = fakeTarget();
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('not-due');
    expect(files.size).toBe(0);
  });

  it('the browser without a silent folder: no error, the card on Vandaag takes over', async () => {
    const { target, files } = fakeTarget({ access: 'needs-tap' });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('needs-tap');
    expect(files.size).toBe(0);
    expect((await readAutoBackupState()).failure).toBeUndefined();
    expect(getAutoBackupStatus()).toMatchObject({ checked: true, outcome: 'needs-tap' });
  });

  it('no access: never silent, the reason is kept and the last backup stays as it was', async () => {
    const { target } = fakeTarget({ access: 'denied' });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('failed');
    expect((await readAutoBackupState()).failure).toEqual({ at: MONDAY.toISOString(), reason: 'permission' });
    expect((await SettingsRepo.get()).lastExportedAt).toBeUndefined();
    expect(getAutoBackupStatus().failure?.reason).toBe('permission');
  });

  it('writing fails: again after an hour, and a successful attempt removes the line', async () => {
    expect(await runAutoBackupIfDue({ now: MONDAY, target: fakeTarget({ fail: 'write' }).target })).toBe('failed');
    const working = fakeTarget();
    expect(await runAutoBackupIfDue({ now: new Date(2026, 10, 2, 8, 30), target: working.target })).toBe('failed');
    expect(working.files.size).toBe(0);
    expect(await runAutoBackupIfDue({ now: new Date(2026, 10, 2, 9, 5), target: working.target })).toBe('saved');
    expect((await readAutoBackupState()).failure).toBeUndefined();
  });

  it('an unknown error counts as not saved, an attempt that keeps hanging stops after the time limit', async () => {
    expect(await runAutoBackupIfDue({ now: MONDAY, target: fakeTarget({ fail: 'boom' }).target })).toBe('failed');
    expect((await readAutoBackupState()).failure?.reason).toBe('write');
    await MetaRepo.set('autoBackupState', { files: [] });
    expect(await runAutoBackupIfDue({ now: MONDAY, target: fakeTarget({ fail: 'hang' }).target, timeoutMs: 20 })).toBe('failed');
    expect((await readAutoBackupState()).failure?.reason).toBe('timeout');
  });

  it('keeps the last 8 own files and only cleans up own older ones', async () => {
    const own = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01'].map(name);
    // A backup the user put in the folder, with the same shape of name, is not ASCEND's.
    const yours = name('2026-08-30');
    await MetaRepo.set('autoBackupState', { files: own, filesIn: 'In Documenten/ASCEND', filesBy: INSTALL });
    const { target, files, removed } = fakeTarget({ files: own, foreign: [yours, 'notities.txt'] });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(removed).toEqual([name('2026-09-06'), name('2026-09-13')]);
    expect(files.has(yours)).toBe(true);
    expect(files.has('notities.txt')).toBe(true);
    expect((await readAutoBackupState()).files).toHaveLength(8);
  });

  it('a state with the old label of the folder stays own and is converted', async () => {
    const own = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01'].map(name);
    await MetaRepo.set('autoBackupState', { files: own, filesIn: 'In Documenten/ASCEND', where: { kind: 'folder', label: 'Documenten/ASCEND' }, filesBy: INSTALL });
    const state = await readAutoBackupState();
    expect(state.filesIn).toBe('In Interne opslag > Documents > ASCEND');
    expect(state.where).toEqual({ kind: 'folder', label: 'Interne opslag > Documents > ASCEND' });
    // Storage recognises the list as its own and tidies the oldest.
    const { target, removed } = fakeTarget({ files: own, label: 'Interne opslag > Documents > ASCEND' });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(removed).toEqual([name('2026-09-06'), name('2026-09-13')]);
  });

  it('new files that the app cannot see never push out an older one that was checked', async () => {
    await SettingsRepo.set({ autoBackupKeep: 4 });
    const { target, files, removed } = fakeTarget();
    const day = (n: number) => new Date(2026, 10, 2 + 7 * n, 8, 0);
    expect(await runAutoBackupIfDue({ now: day(0), target, verifyPauseMs: 0 })).toBe('saved');
    const write = target.write;
    target.write = async (...a) => {
      await write(...a);
      return { proven: true, keep: async () => undefined, undo: async () => undefined };
    };
    target.verify = async () => 'unknown';
    for (let n = 1; n <= 6; n++) expect(await runAutoBackupIfDue({ now: day(n), target, verifyPauseMs: 0 })).toBe('saved');
    expect(removed).toEqual([]);
    expect(files.has(name('2026-11-02'))).toBe(true);
  });

  it('after the rename an unreadable name: the next attempt replaces it, never a second file', async () => {
    const { target, files } = fakeTarget();
    const write = target.write;
    target.write = async (...a) => {
      await write(...a);
      throw new AutoBackupError('write', 'unread');
    };
    for (let h = 0; h < 3; h++) expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + h * 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('failed');
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
  });

  it('only a name of its own may be replaced: a free name that is taken during the write stays of the other', async () => {
    const { target } = fakeTarget();
    const write = target.write;
    const never: (boolean | undefined)[] = [];
    target.write = async (n, text, id, opts) => {
      never.push(opts?.neverReplace);
      await write(n, text, id, opts);
      if (never.length === 1) throw new AutoBackupError('write', 'unread');
    };
    await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 });
    await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 });
    expect(never).toEqual([true, false]);
  });

  // A target that writes and reads back beforehand, and counts what happens to the earlier file.
  function provenTarget(looks: ('ok' | 'broken' | 'unknown')[]) {
    const fake = fakeTarget();
    const { target } = fake;
    const write = target.write;
    const did: string[] = [];
    target.write = async (...a) => {
      await write(...a);
      return { proven: true, keep: async () => void did.push('keep'), undo: async () => void did.push('undo') };
    };
    target.tidy = async () => void did.push('tidy');
    target.verify = async () => looks.shift() ?? 'unknown';
    return { ...fake, did };
  }

  it('the earlier file is only tidied once the new one was seen, not when the app cannot see it', async () => {
    const seen = provenTarget(['ok']);
    expect(await runAutoBackupIfDue({ now: MONDAY, target: seen.target, verifyPauseMs: 0 })).toBe('saved');
    expect(seen.did).toEqual(['keep', 'tidy']);
    const unseen = provenTarget([]);
    expect(await runAutoBackupIfDue({ now: new Date(2026, 10, 9, 8, 0), target: unseen.target, verifyPauseMs: 0 })).toBe('saved');
    expect(unseen.did).toEqual([]);
  });

  it('read back wrong once and then not readable: never saved, and nothing is removed', async () => {
    const { target, files, did } = provenTarget(['broken']);
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    expect(getAutoBackupStatus().failure?.reason).toBe('unread');
    expect(did).toEqual([]);
    expect(files.has(name('2026-11-02'))).toBe(true);
    expect((await readAutoBackupState()).autoAt).toBeUndefined();
    expect((await SettingsRepo.get()).lastExportedAt).toBeUndefined();
  });

  it('a failed rename that left nothing behind: a file of your own under that name stays', async () => {
    const { target, files } = fakeTarget();
    const write = target.write;
    let first = true;
    target.write = async (...a) => {
      if (first) {
        first = false;
        throw new AutoBackupError('write', 'rename');
      }
      return write(...a);
    };
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    files.set(name('2026-11-02'), 'van jou');
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect(files.get(name('2026-11-02'))).toBe('van jou');
    expect(files.size).toBe(2);
  });

  it('written but never read back: the sentence says that, not that it failed', async () => {
    const { target } = fakeTarget({ verifyUnknown: 9 });
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    expect(getAutoBackupStatus().failure?.reason).toBe('unread');
    expect(autoBackupFailureText('unread', 'app')).toBe('De automatische back-up is weggeschreven, maar ASCEND kan niet nakijken of hij heel is. Maak voor de zekerheid zelf een back-up.');
  });

  it('keeping everything cleans up nothing', async () => {
    const own = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01'].map(name);
    await MetaRepo.set('autoBackupState', { files: own, filesIn: 'In Documenten/ASCEND', filesBy: INSTALL });
    await SettingsRepo.set({ autoBackupKeep: 0 });
    const { target, removed } = fakeTarget({ files: own });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(removed).toEqual([]);
  });

  it('names from another folder are never cleaned up in this folder', async () => {
    const own = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01'].map(name);
    await MetaRepo.set('autoBackupState', { files: own, filesIn: 'In oude-map', filesBy: INSTALL });
    const { target, removed } = fakeTarget({ files: own, label: 'nieuwe-map' });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(removed).toEqual([]);
    expect((await readAutoBackupState()).files).toHaveLength(1);
  });

  it('choosing another folder forgets the old names and the failed attempt', async () => {
    await MetaRepo.set('autoBackupState', { files: [name('2026-11-01')], failure: { at: MONDAY.toISOString(), reason: 'folder' } });
    await forgetAutoBackupFolder();
    const state = await readAutoBackupState();
    expect(state.files).toEqual([]);
    expect(state.failure).toBeUndefined();
  });

  it('Back-up maken by hand says where it is and resolves a failed attempt', async () => {
    await MetaRepo.set('autoBackupState', { files: [], failure: { at: MONDAY.toISOString(), reason: 'write' } });
    await noteBackupMade({ kind: 'download' }, MONDAY.toISOString());
    const state = await readAutoBackupState();
    expect(state.failure).toBeUndefined();
    expect(state.where).toEqual({ kind: 'download' });
    expect(state.lastAt).toBe(MONDAY.toISOString());
  });

  it('a broken state reads as empty, never as an error', async () => {
    await MetaRepo.set('autoBackupState', { files: 'veel', failure: { reason: 'onbekend' }, where: { kind: 'wolk' } });
    expect(await readAutoBackupState()).toEqual({ files: [] });
  });

  it('a foreign file with today\'s name stays: the backup gets a sequence number', async () => {
    const yours = name('2026-11-02');
    const { target, files } = fakeTarget({ foreign: [yours] });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(files.get(yours)).toBe('{}');
    expect(files.has('ascend-2026-11-02-2.ascend-backup.json')).toBe(true);
    expect((await readAutoBackupState()).files).toEqual(['ascend-2026-11-02-2.ascend-backup.json']);
  });

  it('a name that seemed free but is taken (an invisible file): the next sequence number', async () => {
    const { target, files } = fakeTarget({ hidden: [name('2026-11-02')] });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect([...files.keys()]).toEqual(['ascend-2026-11-02-2.ascend-backup.json']);
    expect((await readAutoBackupState()).files).toEqual(['ascend-2026-11-02-2.ascend-backup.json']);
  });

  it('too many taken names in a row: fails, instead of going on forever', async () => {
    const hidden = [name('2026-11-02'), ...[2, 3, 4, 5, 6, 7].map((n) => `ascend-2026-11-02-${n}.ascend-backup.json`)];
    const { target, files } = fakeTarget({ hidden });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('failed');
    expect(files.size).toBe(0);
    expect((await readAutoBackupState()).failure?.reason).toBe('write');
  });

  it('each attempt has its own id for its temporary file', async () => {
    const first = fakeTarget({ fail: 'write' });
    await runAutoBackupIfDue({ now: MONDAY, target: first.target });
    const second = fakeTarget();
    await runAutoBackupIfDue({ now: new Date(2026, 10, 2, 9, 5), target: second.target });
    expect(first.attempts).toHaveLength(1);
    expect(second.attempts).toHaveLength(1);
    expect(first.attempts[0]).not.toBe(second.attempts[0]);
  });

  it('an own file of today may be overwritten', async () => {
    await MetaRepo.set('autoBackupState', { files: [name('2026-11-02')], filesIn: 'In Documenten/ASCEND', filesBy: INSTALL });
    const { target, overwritten } = fakeTarget({ files: [name('2026-11-02')] });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(overwritten).toEqual([name('2026-11-02')]);
  });

  it('an own name from another installation counts as foreign', async () => {
    await MetaRepo.set('autoBackupState', { files: [name('2026-11-02')], filesIn: 'In Documenten/ASCEND', filesBy: 'oude-telefoon' });
    const { target, overwritten, files } = fakeTarget({ foreign: [name('2026-11-02')] });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(overwritten).toEqual([]);
    expect(files.has('ascend-2026-11-02-2.ascend-backup.json')).toBe(true);
  });

  it('a list from another installation (the Android backup) cleans up nothing', async () => {
    const own = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01'].map(name);
    await MetaRepo.set('autoBackupState', { files: own, filesIn: 'In Documenten/ASCEND', filesBy: 'oude-telefoon' });
    const { target, removed } = fakeTarget({ foreign: own });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(removed).toEqual([]);
    const state = await readAutoBackupState();
    expect(state.files).toEqual([name('2026-11-02')]);
    expect(state.filesBy).toBe(INSTALL);
  });

  it('check first, then clean up: a file that is not whole has failed and cleans up nothing', async () => {
    const own = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01'].map(name);
    await MetaRepo.set('autoBackupState', { files: own, filesIn: 'In Documenten/ASCEND', filesBy: INSTALL });
    const { target, removed } = fakeTarget({ files: own, corrupt: true });
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('failed');
    // Only the half file of today goes; nothing of the old backups.
    expect(removed).toEqual([name('2026-11-02')]);
    expect((await readAutoBackupState()).failure?.reason).toBe('write');
    expect((await SettingsRepo.get()).lastExportedAt).toBeUndefined();
  });

  it('the check comes too early (first time after opening): the second look is good and the backup has succeeded', async () => {
    const { target, files } = fakeTarget({ verifyFails: 1 });
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('saved');
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
  });

  it('writing succeeds, checking and removing do not: the next attempt replaces the half file, without a sequence number', async () => {
    const { target, files, overwritten } = fakeTarget({ verifyFails: 3, removeFails: true });
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
    // After an hour it may try again.
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
    expect(overwritten).toEqual([name('2026-11-02')]);
  });

  it('after a clean write reading back fails three times: the file stays, and the next attempt replaces it without a sequence number', async () => {
    const { target, files, removed, overwritten } = fakeTarget({ verifyUnknown: 3 });
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    // A read error never removes anything.
    expect(removed).toEqual([]);
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
    expect((await readAutoBackupState()).failure?.reason).toBe('unread');
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
    expect(overwritten).toEqual([name('2026-11-02')]);
  });

  it('the check does not answer within the limit: the file stays', async () => {
    const { target, files, removed } = fakeTarget();
    target.verify = () => new Promise(() => undefined);
    expect(await runAutoBackupIfDue({ now: MONDAY, target, timeoutMs: 20 })).toBe('failed');
    expect(removed).toEqual([]);
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
  });

  it('your own backup of today is never lost to a broken successor: it comes back', async () => {
    const today = name('2026-11-02');
    await MetaRepo.set('autoBackupState', { files: [today], filesIn: 'In Interne opslag > Documents > ASCEND', filesBy: INSTALL });
    const files = new Map<string, string>([[today, 'de goede van vanochtend']]);
    const { target } = fakeTarget();
    // A folder that writes like the app's: the old file stands aside until the check is done.
    target.exists = async (n) => files.has(n);
    target.write = async (n, text) => {
      const before = files.get(n);
      files.set(n, text.slice(0, 10));
      return {
        proven: false,
        keep: async () => undefined,
        undo: async () => {
          if (before === undefined) files.delete(n);
          else files.set(n, before);
        },
      };
    };
    target.verify = async (n, bytes) => (new TextEncoder().encode(files.get(n) ?? '').length === bytes ? 'ok' : 'broken');
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    expect([...files]).toEqual([[today, 'de goede van vanochtend']]);
  });

  it('a folder with undo where removing fails: the name is remembered and the next attempt replaces the broken file, without a sequence number', async () => {
    const today = name('2026-11-02');
    const files = new Map<string, string>();
    let cut = true;
    const { target } = fakeTarget();
    target.exists = async (n) => files.has(n);
    target.write = async (n, text) => {
      files.set(n, cut ? text.slice(0, 10) : text);
      // `undo` never throws, also not when the broken file will not go.
      return { proven: false, keep: async () => undefined, undo: async () => undefined };
    };
    target.verify = async (n, bytes) => (new TextEncoder().encode(files.get(n) ?? '').length === bytes ? 'ok' : 'broken');
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    expect([...files.keys()]).toEqual([today]);
    cut = false;
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect([...files.keys()]).toEqual([today]);
    expect(files.get(today)!.length).toBeGreaterThan(10);
  });

  it('after undo there is no telling whether the broken file is gone: doubt counts as "still there", so no sequence number', async () => {
    const today = name('2026-11-02');
    const files = new Map<string, string>();
    let cut = true;
    let blind = false;
    const { target } = fakeTarget();
    target.exists = async (n) => {
      if (blind) {
        blind = false;
        throw new Error('stat failed');
      }
      return files.has(n);
    };
    target.write = async (n, text) => {
      files.set(n, cut ? text.slice(0, 10) : text);
      return {
        proven: false,
        keep: async () => undefined,
        undo: async () => {
          blind = true;
        },
      };
    };
    target.verify = async (n, bytes) => (new TextEncoder().encode(files.get(n) ?? '').length === bytes ? 'ok' : 'broken');
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    cut = false;
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect([...files.keys()]).toEqual([today]);
  });

  it('the broken file really went: the name is forgotten, and a foreign file there later stays whole', async () => {
    const today = name('2026-11-02');
    const files = new Map<string, string>();
    let mode: 'unreadable' | 'cut' | 'fine' = 'unreadable';
    const { target } = fakeTarget();
    target.exists = async (n) => files.has(n);
    target.write = async (n, text) => {
      if (files.get(n) === 'van jou') throw new Error(`vreemd bestand overschreven: ${n}`);
      files.set(n, mode === 'cut' ? text.slice(0, 10) : text);
      return {
        proven: false,
        keep: async () => undefined,
        undo: async () => {
          files.delete(n);
        },
      };
    };
    target.verify = async (n, bytes) => (mode === 'unreadable' ? 'unknown' : new TextEncoder().encode(files.get(n) ?? '').length === bytes ? 'ok' : 'broken');
    // Attempt 1: not readable, so the file stays and the name is remembered.
    expect(await runAutoBackupIfDue({ now: MONDAY, target, verifyPauseMs: 0 })).toBe('failed');
    expect([...files.keys()]).toEqual([today]);
    // Attempt 2 replaces it, arrives broken and really goes: the name is forgotten.
    mode = 'cut';
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('failed');
    expect(files.size).toBe(0);
    // Meanwhile someone puts a file of their own under that name. Attempt 3 leaves it whole and takes a number.
    files.set(today, 'van jou');
    mode = 'fine';
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 4 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect(files.get(today)).toBe('van jou');
    expect([...files.keys()]).toEqual([today, 'ascend-2026-11-02-2.ascend-backup.json']);
  });

  it('a late answer after the time limit: the file belongs to the app, the next attempt replaces it without a sequence number', async () => {
    const { target, files, removed, overwritten } = fakeTarget();
    const write = target.write;
    let slow = true;
    target.write = (n, text, id) => (slow ? new Promise((resolve) => setTimeout(() => resolve(write(n, text, id)), 60)) : write(n, text, id));
    expect(await runAutoBackupIfDue({ now: MONDAY, target, timeoutMs: 20, verifyPauseMs: 0 })).toBe('failed');
    expect((await readAutoBackupState()).failure?.reason).toBe('timeout');
    // The phone answers after all: the file is there, in no list.
    await new Promise((r) => setTimeout(r, 100));
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
    slow = false;
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
    expect(overwritten).toEqual([name('2026-11-02')]);
    // A time limit never removes a file; it is in the own list now and is tidied later.
    expect(removed).toEqual([]);
    expect((await readAutoBackupState()).files).toEqual([name('2026-11-02')]);
  });

  it('the whole attempt is given up and the file lands anyway: the next attempt replaces it without a sequence number', async () => {
    const { target, files, removed } = fakeTarget();
    const write = target.write;
    let slow = true;
    target.write = (n, text, id) => (slow ? new Promise((resolve) => setTimeout(() => resolve(write(n, text, id)), 60)) : write(n, text, id));
    expect(await runAutoBackupIfDue({ now: MONDAY, target, attemptMs: 20, verifyPauseMs: 0 })).toBe('failed');
    await new Promise((r) => setTimeout(r, 120));
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
    // The attempt that was given up updates nothing: "Laatste back-up" stays empty.
    expect((await SettingsRepo.get()).lastExportedAt).toBeUndefined();
    slow = false;
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
    expect(removed).toEqual([]);
  });

  it('a second attempt after a timeout without a late answer: simply the first name', async () => {
    const { target, files } = fakeTarget();
    const write = target.write;
    let hang = true;
    target.write = (n, text, id) => (hang ? new Promise(() => undefined) : write(n, text, id));
    expect(await runAutoBackupIfDue({ now: MONDAY, target, timeoutMs: 20 })).toBe('failed');
    hang = false;
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target, verifyPauseMs: 0 })).toBe('saved');
    expect([...files.keys()]).toEqual([name('2026-11-02')]);
  });

  it('another folder chosen after a timeout: a foreign file with today\'s name stays, the backup gets -2', async () => {
    const a = fakeTarget();
    a.target.write = () => new Promise(() => undefined);
    expect(await runAutoBackupIfDue({ now: MONDAY, target: a.target, timeoutMs: 20 })).toBe('failed');
    // As chooseBackupFolder does after another folder was picked.
    await forgetAutoBackupFolder();
    // The new folder, for example shared with another device, already has a file with the name of today.
    const b = fakeTarget({ foreign: [name('2026-11-02')], label: 'Een andere map' });
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target: b.target, verifyPauseMs: 0 })).toBe('saved');
    expect([...b.files.keys()].sort()).toEqual([name('2026-11-02'), name('2026-11-02-2')].sort());
    expect(b.files.get(name('2026-11-02'))).toBe('{}');
    expect(b.overwritten).toEqual([]);
  });

  it('a remembered name counts only in its own folder, also without choosing another folder', async () => {
    const a = fakeTarget();
    a.target.write = () => new Promise(() => undefined);
    expect(await runAutoBackupIfDue({ now: MONDAY, target: a.target, timeoutMs: 20 })).toBe('failed');
    const b = fakeTarget({ foreign: [name('2026-11-02')], label: 'Een andere map' });
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target: b.target, verifyPauseMs: 0 })).toBe('saved');
    expect(b.files.get(name('2026-11-02'))).toBe('{}');
    expect(b.files.has(name('2026-11-02-2'))).toBe(true);
  });

  it('on a successful backup keeps which trainings are in it, with the same timestamp', async () => {
    await SessionLogsRepo.put({ id: 'log_a', plannedSessionId: 'ps_a', completedAt: new Date(2026, 10, 1, 9).toISOString() } as SessionLog);
    const { target } = fakeTarget();
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    const settings = await SettingsRepo.get();
    expect(settings.lastBackupLogs).toEqual({ at: MONDAY.toISOString(), ids: ['log_a'] });
    expect(settings.lastExportedAt).toBe(MONDAY.toISOString());
  });

  it('through the app state onSaved gets the timestamp and the ids', async () => {
    await SessionLogsRepo.put({ id: 'log_a', plannedSessionId: 'ps_a', completedAt: new Date(2026, 10, 1, 9).toISOString() } as SessionLog);
    const seen: unknown[] = [];
    expect(await runAutoBackupIfDue({ now: MONDAY, target: fakeTarget().target, onSaved: (at, ids) => seen.push(at, ids) })).toBe('saved');
    expect(seen).toEqual([MONDAY.toISOString(), ['log_a']]);
  });

  it('an error after a successful file does not make the backup failed', async () => {
    const { target } = fakeTarget();
    const outcome = await runAutoBackupIfDue({ now: MONDAY, target, onSaved: () => Promise.reject(new Error('app-staat weg')) });
    expect(outcome).toBe('saved');
    expect((await readAutoBackupState()).failure).toBeUndefined();
  });

  it('an attempt that hangs somewhere stops after the time limit, and the next one can go again', async () => {
    expect(await runAutoBackupIfDue({ now: MONDAY, target: fakeTarget({ hangAccess: true }).target, attemptMs: 30 })).toBe('failed');
    expect((await readAutoBackupState()).failure?.reason).toBe('timeout');
    expect(await runAutoBackupIfDue({ now: new Date(2026, 10, 2, 10), target: fakeTarget().target })).toBe('saved');
  });

  it('"Niet nu" on the card does not stop the silent backup', async () => {
    await SettingsRepo.set({ lastExportReminderDismissedAt: new Date(2026, 10, 2, 7).toISOString() });
    const { target, files } = fakeTarget();
    expect(await runAutoBackupIfDue({ now: MONDAY, target })).toBe('saved');
    expect(files.size).toBe(1);
  });

  it('the state of the automatic backup never travels in a backup', async () => {
    await MetaRepo.set('autoBackupState', { files: [name('2026-11-01')], where: { kind: 'folder', label: 'Documenten/ASCEND' } });
    const { target, files } = fakeTarget();
    await runAutoBackupIfDue({ now: MONDAY, target });
    const [text] = [...files.values()];
    expect(text).not.toContain('autoBackupState');
    expect(text).not.toContain('Documents > ASCEND');
  });
});

// A folder in memory that writes like the app (a temporary file, then a rename; the target goes first). With `hang` the
// write of the temporary file waits until `release`.
function tempTarget() {
  const files = new Map<string, string>();
  let gate: Promise<void> | undefined;
  let open: (() => void) | undefined;
  const fs: TempFs = {
    exists: async (n) => files.has(n),
    writeFile: async (n, t) => {
      const waitFor = gate;
      if (waitFor) await waitFor;
      files.set(n, t);
    },
    rename: async (from, to) => {
      if (!files.has(from)) throw new Error('File does not exist');
      files.set(to, files.get(from)!);
      files.delete(from);
    },
    remove: async (n) => {
      files.delete(n);
    },
    holds: async (n, t) => (!files.has(n) ? 'absent' : files.get(n) === t ? 'same' : 'different'),
    pauseMs: 0,
  };
  const target: AutoBackupTarget = {
    platform: 'app',
    access: async () => 'ready',
    where: async () => ({ kind: 'folder', label: 'Documenten > ASCEND' }),
    exists: fs.exists,
    write: (n, t, id, opts) => writeThroughTemp(fs, n, t, id, opts),
    tidy: async (n) => {
      for (const f of [...files.keys()]) if (isAttemptRest(f, n)) files.delete(f);
    },
    verify: async (n, bytes) => (!files.has(n) ? 'unknown' : new TextEncoder().encode(files.get(n)!).length === bytes ? 'ok' : 'broken'),
    remove: async (n) => {
      files.delete(n);
    },
    installId: async () => INSTALL,
  };
  return {
    target,
    files,
    hang: () => {
      gate = new Promise((r) => {
        open = r;
      });
    },
    // Lets go only of the write that hung already; new writes do not wait.
    unhang: () => {
      gate = undefined;
    },
    release: () => open?.(),
  };
}

describe('a late answer after the second attempt', () => {
  beforeEach(async () => {
    forgetHalfWritten();
    await wipeAllData();
    await PlannedSessionsRepo.put(session);
  });

  it('the first write only answers after the successful second: the newer backup stays under the name, without leftovers', async () => {
    const t = tempTarget();
    t.hang();
    expect(await runAutoBackupIfDue({ now: MONDAY, target: t.target, timeoutMs: 20, verifyPauseMs: 0 })).toBe('failed');
    // A training between the two attempts.
    await SessionLogsRepo.put({ id: 'log_tussendoor', plannedSessionId: 'ps_a', completedAt: new Date(2026, 10, 2, 9).toISOString() } as SessionLog);
    t.unhang();
    expect(await runAutoBackupIfDue({ now: new Date(MONDAY.getTime() + 2 * 3_600_000), target: t.target, verifyPauseMs: 0 })).toBe('saved');
    const newer = t.files.get(name('2026-11-02'));
    expect(newer).toContain('log_tussendoor');
    // Now the phone answers the first write after all.
    t.release();
    await new Promise((r) => setTimeout(r, 30));
    expect([...t.files.keys()]).toEqual([name('2026-11-02')]);
    expect(t.files.get(name('2026-11-02'))).toBe(newer);
    expect((await SettingsRepo.get()).lastBackupLogs?.ids).toContain('log_tussendoor');
  });

  it('the ordinary path without hiccups is unchanged: one file each time, no leftovers', async () => {
    const t = tempTarget();
    expect(await runAutoBackupIfDue({ now: MONDAY, target: t.target, verifyPauseMs: 0 })).toBe('saved');
    expect([...t.files.keys()]).toEqual([name('2026-11-02')]);
    const first = t.files.get(name('2026-11-02'));
    await SessionLogsRepo.put({ id: 'log_later', plannedSessionId: 'ps_a', completedAt: new Date(2026, 10, 2, 9).toISOString() } as SessionLog);
    // A week later the next one is due.
    expect(await runAutoBackupIfDue({ now: new Date(2026, 10, 9, 8), target: t.target, verifyPauseMs: 0 })).toBe('saved');
    expect([...t.files.keys()].sort()).toEqual([name('2026-11-02'), name('2026-11-09')].sort());
    expect(t.files.get(name('2026-11-02'))).toBe(first);
    expect(t.files.get(name('2026-11-09'))).toContain('log_later');
  });
});

describe('the setting in a backup', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('travels along and comes back', async () => {
    await SettingsRepo.set({ autoBackup: 'daily', autoBackupKeep: 16 });
    const back = normalizeBackupToCurrentModel(JSON.parse(JSON.stringify(await buildBackupEnvelope())));
    expect(back.settings?.autoBackup).toBe('daily');
    expect(back.settings?.autoBackupKeep).toBe(16);
  });

  it('an older backup without the fields imports as before: the advice applies', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    delete envelope.payload.settings.autoBackup;
    delete envelope.payload.settings.autoBackupKeep;
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.autoBackup).toBeUndefined();
    expect(back.settings?.autoBackupKeep).toBeUndefined();
  });

  it('a damaged value is left out and counted', () => {
    expect(migrateAutoBackupSettings({ autoBackup: 'elk uur', autoBackupKeep: 7 })).toEqual({ value: {}, skipped: 2 });
    expect(migrateAutoBackupSettings({ autoBackup: 'off', autoBackupKeep: 0 })).toEqual({ value: { autoBackup: 'off', autoBackupKeep: 0 }, skipped: 0 });
    expect(migrateAutoBackupSettings({})).toEqual({ value: {}, skipped: 0 });
  });

  it('a damaged value in a backup drops out, the rest stays', async () => {
    const envelope = JSON.parse(JSON.stringify(await buildBackupEnvelope()));
    envelope.payload.settings = { ...envelope.payload.settings, autoBackup: 'elk uur', autoBackupKeep: 8 };
    const back = normalizeBackupToCurrentModel(envelope);
    expect(back.settings?.autoBackup).toBeUndefined();
    expect(back.settings?.autoBackupKeep).toBe(8);
  });
});
