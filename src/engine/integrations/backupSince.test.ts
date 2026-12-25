import { describe, expect, it } from 'vitest';
import { backupMadeSettings, backupPairAfterRestore, logsNotInLastBackup, newestBackupPair, readLastBackupLogs, straightBackupPair } from './backupSince';

// Made-up logs. The backup is from 20:00 local time; "gisteren" is a Forge log that was finished only after the backup,
// dated on the day of its last set.
const BACKUP_AT = '2026-11-15T19:00:00.000Z';
const before = { id: 'log_oud', completedAt: '2026-11-10T08:00:00.000Z' };
const yesterdayAfterBackup = { id: 'log_forge_gisteren', completedAt: '2026-11-14T17:30:00.000Z' };
const later = { id: 'log_morgen', completedAt: '2026-11-16T07:00:00.000Z' };

describe('trainings that are not in your last back-up', () => {
  it('never a back-up yet: everything counts', () => {
    expect(logsNotInLastBackup([before, later], {})).toBe(2);
  });

  it('counts by id: a log of yesterday that was saved after the back-up of today counts', () => {
    const settings = backupMadeSettings(BACKUP_AT, ['log_oud']);
    expect(logsNotInLastBackup([before, yesterdayAfterBackup, later], settings)).toBe(2);
  });

  it('a log in the back-up never counts, even if its time is after the back-up', () => {
    const settings = backupMadeSettings(BACKUP_AT, ['log_oud', 'log_morgen']);
    expect(logsNotInLastBackup([before, later], settings)).toBe(0);
  });

  it('without a list (an older app or an old back-up): as before, by time', () => {
    expect(logsNotInLastBackup([before, yesterdayAfterBackup, later], { lastExportedAt: BACKUP_AT })).toBe(1);
  });

  it('a list of another back-up than the last does not count: as before, by time', () => {
    const settings = { lastExportedAt: BACKUP_AT, lastBackupLogs: { at: '2026-11-01T19:00:00.000Z', ids: [] } };
    expect(logsNotInLastBackup([before, later], settings)).toBe(1);
  });

  it('a broken value reads as unknown, never as an error', () => {
    expect(readLastBackupLogs(undefined)).toBeUndefined();
    expect(readLastBackupLogs('x')).toBeUndefined();
    expect(readLastBackupLogs({ at: BACKUP_AT })).toBeUndefined();
    expect(readLastBackupLogs({ at: BACKUP_AT, ids: ['a', 3, null] })).toEqual({ at: BACKUP_AT, ids: ['a'] });
    expect(logsNotInLastBackup([before, later], { lastExportedAt: BACKUP_AT, lastBackupLogs: { at: BACKUP_AT, ids: 'kapot' } })).toBe(1);
  });

  it('without ids after a back-up only the timestamp', () => {
    expect(backupMadeSettings(BACKUP_AT, undefined)).toEqual({ lastExportedAt: BACKUP_AT });
  });
});

describe('backupPairAfterRestore', () => {
  const OLDER = '2026-11-08T19:00:00.000Z';
  const device = backupMadeSettings(BACKUP_AT, ['log_oud']);
  const NOW_AT = '2026-11-20T12:00:00.000Z';
  const NOW = Date.parse(NOW_AT);

  it('the device is newer than the file: the pair of the device stays', () => {
    expect(backupPairAfterRestore(device, OLDER, ['x'], NOW)).toEqual(device);
  });

  it('the device is as old as the file: the pair of the device stays', () => {
    expect(backupPairAfterRestore(device, BACKUP_AT, ['x'], NOW)).toEqual(device);
  });

  it('the file is newer: its timestamp, with the trainings in it', () => {
    const old = backupMadeSettings(OLDER, ['log_oud']);
    expect(backupPairAfterRestore(old, BACKUP_AT, ['log_oud', 'log_morgen'], NOW)).toEqual(backupMadeSettings(BACKUP_AT, ['log_oud', 'log_morgen']));
  });

  it('a device without a back-up: the file is the last back-up, even if it is empty', () => {
    expect(backupPairAfterRestore({}, BACKUP_AT, [], NOW)).toEqual({ lastExportedAt: BACKUP_AT, lastBackupLogs: { at: BACKUP_AT, ids: [] } });
  });

  it('a file without a usable timestamp changes nothing', () => {
    for (const at of [undefined, '', 'geen datum']) {
      expect(backupPairAfterRestore(device, at, ['x'], NOW)).toEqual(device);
      expect(backupPairAfterRestore({}, at, ['x'], NOW)).toEqual({ lastExportedAt: undefined, lastBackupLogs: undefined });
    }
  });

  it('compares the moment, not the text: a timestamp with a time zone counts well and is stored as UTC', () => {
    // 21:00 in +02:00 is 19:00 UTC, the same moment as on the device.
    expect(backupPairAfterRestore(device, '2026-11-15T21:00:00+02:00', ['x'], NOW)).toEqual(device);
    expect(backupPairAfterRestore({}, '2026-11-15T21:00:00+02:00', ['x'], NOW)).toEqual(backupMadeSettings(BACKUP_AT, ['x']));
  });

  it('a device with only a timestamp (an older app) keeps it, without a list', () => {
    expect(backupPairAfterRestore({ lastExportedAt: BACKUP_AT }, OLDER, ['x'], NOW)).toEqual({ lastExportedAt: BACKUP_AT, lastBackupLogs: undefined });
  });

  it('a broken timestamp on the device counts as no back-up: the file wins', () => {
    expect(backupPairAfterRestore({ lastExportedAt: 'kapot', lastBackupLogs: 7 }, OLDER, ['x'], NOW)).toEqual(backupMadeSettings(OLDER, ['x']));
  });

  it('a file from the future counts as now: Laatste back-up is now, with the trainings from the file', () => {
    expect(backupPairAfterRestore(device, '2027-11-20T12:00:00.000Z', ['x'], NOW)).toEqual(backupMadeSettings(NOW_AT, ['x']));
    expect(backupPairAfterRestore({}, '2027-11-20T12:00:00.000Z', ['x'], NOW)).toEqual(backupMadeSettings(NOW_AT, ['x']));
  });

  it('a file exactly at now or a second before keeps its own timestamp', () => {
    expect(backupPairAfterRestore(device, NOW_AT, ['x'], NOW)).toEqual(backupMadeSettings(NOW_AT, ['x']));
    expect(backupPairAfterRestore(device, '2026-11-20T11:59:59.000Z', ['x'], NOW)).toEqual(backupMadeSettings('2026-11-20T11:59:59.000Z', ['x']));
  });

  it('a device already at now wins over a file from the future', () => {
    const fresh = backupMadeSettings(NOW_AT, ['log_oud']);
    expect(backupPairAfterRestore(fresh, '2027-11-20T12:00:00.000Z', ['x'], NOW)).toEqual(fresh);
  });
});

describe('straightBackupPair', () => {
  const NOW_AT = '2026-11-20T12:00:00.000Z';
  const NOW = Date.parse(NOW_AT);

  it('a timestamp in the future becomes now, and the list that went with it gets the same timestamp', () => {
    const future = backupMadeSettings('2027-11-20T12:00:00.000Z', ['a', 'b']);
    const straight = straightBackupPair(future, NOW);
    expect(straight).toEqual(backupMadeSettings(NOW_AT, ['a', 'b']));
    // The count goes by id, so nothing is counted too few.
    expect(logsNotInLastBackup([{ id: 'a', completedAt: '2026-11-01T10:00:00.000Z' }, { id: 'c', completedAt: '2026-11-01T10:00:00.000Z' }], straight)).toBe(1);
  });

  it('the day itself: earlier today and exactly now stay as they are, later today becomes now', () => {
    for (const at of ['2026-11-20T00:00:01.000Z', '2026-11-20T11:59:59.999Z', NOW_AT]) {
      const pair = backupMadeSettings(at, ['a']);
      expect(straightBackupPair(pair, NOW)).toBe(pair);
    }
    expect(straightBackupPair(backupMadeSettings('2026-11-20T12:00:00.001Z', ['a']), NOW)).toEqual(backupMadeSettings(NOW_AT, ['a']));
    expect(straightBackupPair(backupMadeSettings('2026-11-20T23:30:00.000Z', ['a']), NOW)).toEqual(backupMadeSettings(NOW_AT, ['a']));
  });

  it('a list that does not belong to the timestamp stays as it is, and so counts by time', () => {
    const loose = { lastExportedAt: '2027-01-01T00:00:00.000Z', lastBackupLogs: { at: '2026-11-08T19:00:00.000Z', ids: ['a'] } };
    expect(straightBackupPair(loose, NOW)).toEqual({ lastExportedAt: NOW_AT, lastBackupLogs: loose.lastBackupLogs });
    expect(straightBackupPair({ lastExportedAt: '2027-01-01T00:00:00.000Z' }, NOW)).toEqual({ lastExportedAt: NOW_AT });
  });

  it('no timestamp or an unreadable timestamp: nothing changes, other fields stay', () => {
    for (const pair of [{}, { lastExportedAt: 'geen datum' }, { lastExportedAt: '' }]) expect(straightBackupPair(pair, NOW)).toBe(pair);
    expect(straightBackupPair({ lastExportedAt: '2027-01-01T00:00:00.000Z', restDay: 1 }, NOW)).toEqual({ lastExportedAt: NOW_AT, restDay: 1 });
  });

  it('a device with a timestamp in the future no longer wins over a file from after it', () => {
    const future = backupMadeSettings('2027-11-20T12:00:00.000Z', ['a']);
    // A file from an hour before now is older than the corrected device, so the device stays, corrected.
    expect(backupPairAfterRestore(future, '2026-11-20T11:00:00.000Z', ['x'], NOW)).toEqual(backupMadeSettings(NOW_AT, ['a']));
    // A week later a new file is newer than the device.
    const later = NOW + 7 * 86_400_000;
    const straight = straightBackupPair(future, NOW);
    expect(backupPairAfterRestore(straight, '2026-11-25T12:00:00.000Z', ['a', 'b'], later)).toEqual(backupMadeSettings('2026-11-25T12:00:00.000Z', ['a', 'b']));
  });
});

describe('newestBackupPair', () => {
  const OLDER = '2026-11-08T19:00:00.000Z';
  const NOW_AT = '2026-11-20T12:00:00.000Z';
  const NOW = Date.parse(NOW_AT);
  const newer = backupMadeSettings(BACKUP_AT, ['a', 'b']);
  const older = backupMadeSettings(OLDER, ['a']);

  it('the device is newer than the copy: the pair of the device stays', () => {
    expect(newestBackupPair(newer, older, NOW)).toEqual(newer);
  });

  it('the copy is newer than the device: the pair of the copy comes back, timestamp and list together', () => {
    expect(newestBackupPair(older, newer, NOW)).toEqual(newer);
  });

  it('equally old: the device stays', () => {
    const own = backupMadeSettings(BACKUP_AT, ['a', 'b', 'x']);
    expect(newestBackupPair(own, newer, NOW)).toEqual(own);
  });

  it('the device too: a timestamp in the future without a matching list drops out', () => {
    // Counting too much as not saved yet is safer than a reminder that stays silent for seven days.
    const future = { lastExportedAt: '2026-12-01T10:00:00.000Z', lastBackupLogs: { at: '2026-11-01T10:00:00.000Z', ids: ['a'] } };
    expect(newestBackupPair(future, older, NOW)).toEqual(older);
    expect(newestBackupPair(future, {}, NOW)).toEqual({});
    // With the list that belongs to it, it counts as now, as in a normal import.
    const withList = backupMadeSettings('2026-12-01T10:00:00.000Z', ['a', 'b']);
    expect(newestBackupPair(withList, older, NOW)).toEqual(backupMadeSettings(NOW_AT, ['a', 'b']));
  });

  it('a device without a back-up gets the pair of the copy; a copy without a back-up changes nothing', () => {
    expect(newestBackupPair({}, older, NOW)).toEqual(older);
    expect(newestBackupPair(newer, {}, NOW)).toEqual(newer);
    expect(newestBackupPair(newer, { lastExportedAt: 'geen datum', lastBackupLogs: { at: 'geen datum', ids: ['z'] } }, NOW)).toEqual(newer);
    expect(newestBackupPair({}, {}, NOW)).toEqual({ lastExportedAt: undefined, lastBackupLogs: undefined });
  });

  it('a copy with a timestamp in the future counts as now', () => {
    const future = backupMadeSettings('2027-11-20T12:00:00.000Z', ['a']);
    expect(newestBackupPair(older, future, NOW)).toEqual(backupMadeSettings(NOW_AT, ['a']));
    // A device in the future is corrected too, also when it wins.
    expect(newestBackupPair(future, older, NOW)).toEqual(backupMadeSettings(NOW_AT, ['a']));
  });

  it('compares the moment, not the text', () => {
    // 20:30 in +02:00 is 18:30 UTC, older than the device at 19:00 UTC, although the text sorts after it.
    expect(newestBackupPair(newer, { lastExportedAt: '2026-11-15T20:30:00+02:00' }, NOW)).toEqual(newer);
  });
});

describe('a timestamp in the future without a list, on an import', () => {
  const NOW = Date.parse('2026-11-20T12:00:00.000Z');
  const FUTURE = '2099-01-01T00:00:00.000Z';

  it('the pair of the device is left out: the reminder does not stay silent', () => {
    expect(backupPairAfterRestore({ lastExportedAt: FUTURE }, undefined, [], NOW)).toEqual({});
    expect(backupPairAfterRestore({ lastExportedAt: FUTURE, lastBackupLogs: { at: '2098-01-01T00:00:00.000Z', ids: ['a'] } }, undefined, [], NOW)).toEqual({});
  });

  it('the file then wins over a left out pair', () => {
    const next = backupPairAfterRestore({ lastExportedAt: FUTURE }, '2026-11-10T10:00:00.000Z', ['a'], NOW);
    expect(next).toEqual(backupMadeSettings('2026-11-10T10:00:00.000Z', ['a']));
  });

  it('with a list that belongs to it, it still becomes now, with the list', () => {
    const at = new Date(NOW).toISOString();
    expect(backupPairAfterRestore(backupMadeSettings(FUTURE, ['a']), undefined, [], NOW)).toEqual(backupMadeSettings(at, ['a']));
  });

  it('a copy without a list in the future changes nothing about the pair of the device', () => {
    const device = backupMadeSettings('2026-11-15T19:00:00.000Z', ['a']);
    expect(newestBackupPair(device, { lastExportedAt: FUTURE }, NOW)).toEqual(device);
  });
});
