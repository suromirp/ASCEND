import { describe, expect, it } from 'vitest';
import { backupNotice } from './backupNotice';

const base = { logsSinceBackup: 13, neverBackedUp: true, due: false, busy: false };

describe('backupNotice', () => {
  it('zonder back-up: de rij zegt hoeveel alleen hier staat, het blad het droge feit', () => {
    const n = backupNotice(base);
    expect(n.row).toBe('13 trainingen alleen hier');
    expect(n.lead).toBe('Je hebt nog geen back-up.');
    expect(n.more).toMatch(/^Je 13 trainingen staan alleen op deze telefoon\./);
    expect(n.alert).toBe(false);
    expect(backupNotice({ ...base, logsSinceBackup: 1 }).row).toBe('1 training alleen hier');
    expect(backupNotice({ ...base, logsSinceBackup: 0 }).row).toBe('Nog geen back-up');
  });

  it('na een eerdere back-up en op het moment van de automatische', () => {
    expect(backupNotice({ ...base, neverBackedUp: false }).row).toBe('13 trainingen sinds je back-up');
    expect(backupNotice({ ...base, neverBackedUp: false }).lead).toBe('13 trainingen sinds je laatste back-up.');
    expect(backupNotice({ ...base, neverBackedUp: false, due: true }).lead).toBe('Tijd voor je back-up.');
    expect(backupNotice({ ...base, neverBackedUp: false, due: true, logsSinceBackup: 0 }).row).toBe('Tijd voor je back-up');
  });

  it('bezig, gelukt en mislukt staan op de rij; mislukt met de amber stip', () => {
    expect(backupNotice({ ...base, busy: true }).row).toBe('Back-up maken…');
    expect(backupNotice({ ...base, result: { text: 'Back-up gedownload.', ok: true } })).toMatchObject({ row: 'Back-up gemaakt', alert: false });
    expect(backupNotice({ ...base, result: { text: 'x', ok: false } })).toMatchObject({ row: 'Back-up mislukt', alert: true });
    expect(backupNotice({ ...base, due: true, failure: 'Opslaan lukte niet.' })).toMatchObject({ row: 'Back-up mislukt', alert: true });
  });

  it('geen gedachtestreepjes', () => {
    for (const n of [backupNotice(base), backupNotice({ ...base, neverBackedUp: false, due: true })]) expect(Object.values(n).join(' ')).not.toMatch(/[–—]/);
  });
});
