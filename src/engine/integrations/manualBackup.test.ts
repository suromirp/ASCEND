import { describe, expect, it } from 'vitest';
import { lastAutoBackupLine, manualBackupName, failedBackupText, savedBackupText, backupOutcomeText } from './manualBackup';
import { isAutoBackupName } from './autoBackup';

describe('name of a back-up made by hand', () => {
  const at = new Date(2026, 10, 2, 9, 5);
  it('has date and time', () => {
    expect(manualBackupName(at)).toBe('ascend-2026-11-02-09u05.ascend-backup.json');
    expect(manualBackupName(at, 3)).toBe('ascend-2026-11-02-09u05-3.ascend-backup.json');
  });
  it('never looks like a name of the automatic back-up', () => {
    expect(isAutoBackupName(manualBackupName(at))).toBe(false);
    expect(isAutoBackupName(manualBackupName(at, 2))).toBe(false);
  });
});

describe('teksten', () => {
  it('confirmation and error', () => {
    expect(savedBackupText('Documenten/ASCEND', 'a.json')).toBe('Back-up opgeslagen in Documenten/ASCEND als a.json.');
    expect(failedBackupText('timeout')).toMatch(/^Opslaan lukte niet: .*\.$/);
    expect(failedBackupText('unknown')).toMatch(/^Opslaan lukte niet/);
  });
  it('no dashes', () => {
    for (const r of ['permission', 'folder', 'write', 'timeout', 'unknown'] as const) expect(failedBackupText(r)).not.toMatch(/[–—]/);
  });
});

describe('last automatic back-up', () => {
  it('not run yet', () => {
    expect(lastAutoBackupLine(undefined, 'Documenten/ASCEND')).toBe('De automatische back-up heeft nog niet gedraaid.');
  });
  it('with date and time', () => {
    const at = new Date(2026, 10, 2, 9, 5).toISOString();
    expect(lastAutoBackupLine(at, 'Documenten/ASCEND')).toContain('lukte op 2 november om 09:05');
  });
});

describe('the sentence after a back-up on an iPhone', () => {
  it('says where a download is, and after sharing only that it was handed over', () => {
    expect(backupOutcomeText({ status: 'downloaded', inFiles: true })).toBe('Back-up gedownload. Kijk in Bestanden, map Downloads, of hij er staat.');
    expect(backupOutcomeText({ status: 'shared' })).toBe('Back-up doorgegeven.');
  });
});
