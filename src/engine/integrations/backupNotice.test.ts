import { describe, expect, it } from 'vitest';
import { autoBackupFailureText } from './autoBackup';
import { backupNotice } from './backupNotice';
import { failedBackupText } from './manualBackup';

const base = { logsSinceBackup: 13, neverBackedUp: true, due: false, busy: false };

describe('backupNotice', () => {
  it('without a back-up: the row says how much is only here, the sheet the dry fact', () => {
    const n = backupNotice(base);
    expect(n.row).toBe('13 trainingen alleen hier');
    expect(n.lead).toBe('Je hebt nog geen back-up.');
    expect(n.more).toMatch(/^Je 13 trainingen staan alleen op deze telefoon\./);
    expect(n.alert).toBe(false);
    expect(backupNotice({ ...base, logsSinceBackup: 1 }).row).toBe('1 training alleen hier');
    expect(backupNotice({ ...base, logsSinceBackup: 0 }).row).toBe('Nog geen back-up');
  });

  it('after an earlier back-up and at the moment of the automatic one', () => {
    expect(backupNotice({ ...base, neverBackedUp: false }).row).toBe('13 trainingen sinds je back-up');
    expect(backupNotice({ ...base, neverBackedUp: false }).lead).toBe('13 trainingen sinds je laatste back-up.');
    expect(backupNotice({ ...base, neverBackedUp: false, due: true }).lead).toBe('Tijd voor je back-up.');
    expect(backupNotice({ ...base, neverBackedUp: false, due: true, logsSinceBackup: 0 }).row).toBe('Tijd voor je back-up');
  });

  it('busy, succeeded and failed are on the row; failed with the amber dot', () => {
    expect(backupNotice({ ...base, busy: true }).row).toBe('Back-up maken…');
    expect(backupNotice({ ...base, result: { text: 'Back-up gedownload.', state: 'made' } })).toMatchObject({ row: 'Back-up gemaakt', alert: false });
    expect(backupNotice({ ...base, result: { text: 'x', state: 'failed' } })).toMatchObject({ row: 'Back-up mislukt', alert: true });
    // Waiting for a second tap is no failure, also not after an automatic one that failed.
    expect(backupNotice({ ...base, failure: 'x', result: { text: 'x', state: 'ready' } })).toMatchObject({ row: 'Back-up staat klaar', alert: false });
    expect(backupNotice({ ...base, due: true, failure: 'Opslaan lukte niet.' })).toMatchObject({ row: 'Back-up mislukt', alert: true });
  });

  it('written but not checked is not called failed, by hand and automatic, and keeps the dot', () => {
    expect(backupNotice({ ...base, result: { text: failedBackupText('write', 'unread'), state: 'failed' } })).toMatchObject({ row: 'Back-up niet nagekeken', alert: true });
    expect(backupNotice({ ...base, failure: autoBackupFailureText('unread', 'app') })).toMatchObject({ row: 'Back-up niet nagekeken', alert: true });
  });

  it('no dashes', () => {
    for (const n of [backupNotice(base), backupNotice({ ...base, neverBackedUp: false, due: true })]) expect(Object.values(n).join(' ')).not.toMatch(/[–—]/);
  });
});
