import { describe, expect, it } from 'vitest';
import {
  AUTO_BACKUP_ADVICE,
  AUTO_BACKUP_KEEP_ADVICE,
  autoBackupFailureText,
  autoBackupFileName,
  autoBackupSlot,
  backupCardOnToday,
  shownBackupCard,
  backupWhereText,
  filesToPrune,
  isAutoBackupDue,
  isAutoBackupName,
  mayRetryAutoBackup,
  rememberFile,
  resolveAutoBackup,
  resolveAutoBackupKeep,
} from './autoBackup';

// Local time, as the phone sees it. The first of November in these tests is a Sunday.
const at = (y: number, m: number, d: number, h: number, min = 0) => new Date(y, m - 1, d, h, min);
const iso = (y: number, m: number, d: number, h: number, min = 0) => at(y, m, d, h, min).toISOString();

const name = (day: string) => `ascend-${day}.ascend-backup.json`;

describe('the choices of Automatische back-up', () => {
  it('the advice is weekly and keeping the last 8', () => {
    expect(AUTO_BACKUP_ADVICE).toBe('weekly');
    expect(AUTO_BACKUP_KEEP_ADVICE).toBe(8);
  });

  it('reads defensively: something unknown becomes the advice', () => {
    expect(resolveAutoBackup('daily')).toBe('daily');
    expect(resolveAutoBackup('off')).toBe('off');
    expect(resolveAutoBackup('elk uur')).toBe('weekly');
    expect(resolveAutoBackup(undefined)).toBe('weekly');
    expect(resolveAutoBackupKeep(16)).toBe(16);
    expect(resolveAutoBackupKeep(0)).toBe(0);
    expect(resolveAutoBackupKeep(7)).toBe(8);
  });
});

describe('the moment', () => {
  it('weekly is Sunday evening at 18:00, the last one already past', () => {
    expect(autoBackupSlot('weekly', at(2026, 10, 31, 10))).toEqual(at(2026, 10, 25, 18));
    expect(autoBackupSlot('weekly', at(2026, 11, 1, 17, 59))).toEqual(at(2026, 10, 25, 18));
    expect(autoBackupSlot('weekly', at(2026, 11, 1, 18))).toEqual(at(2026, 11, 1, 18));
    expect(autoBackupSlot('weekly', at(2026, 11, 2, 8))).toEqual(at(2026, 11, 1, 18));
  });

  it('daily is every evening at 18:00', () => {
    expect(autoBackupSlot('daily', at(2026, 11, 2, 8))).toEqual(at(2026, 11, 1, 18));
    expect(autoBackupSlot('daily', at(2026, 11, 2, 19))).toEqual(at(2026, 11, 2, 18));
  });

  it('off has no moment', () => {
    expect(autoBackupSlot('off', at(2026, 11, 2, 19))).toBeNull();
  });
});

describe('is a back-up needed', () => {
  const base = { frequency: 'weekly' as const, hasData: true };

  it('weekly: not before Sunday evening, but after it', () => {
    const last = iso(2026, 10, 25, 19);
    expect(isAutoBackupDue({ ...base, now: at(2026, 10, 31, 10), lastBackupAt: last })).toBe(false);
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 1, 17), lastBackupAt: last })).toBe(false);
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 1, 18, 30), lastBackupAt: last })).toBe(true);
  });

  it('weekly: a missed Sunday comes the next time you open', () => {
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 2, 8), lastBackupAt: iso(2026, 10, 25, 19) })).toBe(true);
  });

  it('weekly: a back-up on Sunday itself counts, the one of the morning too', () => {
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 1, 20), lastBackupAt: iso(2026, 11, 1, 9) })).toBe(false);
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 3, 8), lastBackupAt: iso(2026, 11, 1, 9) })).toBe(false);
  });

  it('daily: already made today is enough', () => {
    const daily = { frequency: 'daily' as const, hasData: true };
    expect(isAutoBackupDue({ ...daily, now: at(2026, 11, 2, 19), lastBackupAt: iso(2026, 11, 2, 8) })).toBe(false);
    expect(isAutoBackupDue({ ...daily, now: at(2026, 11, 2, 19), lastBackupAt: iso(2026, 11, 1, 19) })).toBe(true);
    // In the morning the evening of the day before still counts, and that backup was made.
    expect(isAutoBackupDue({ ...daily, now: at(2026, 11, 2, 8), lastBackupAt: iso(2026, 11, 1, 18, 30) })).toBe(false);
    expect(isAutoBackupDue({ ...daily, now: at(2026, 11, 2, 8), lastBackupAt: iso(2026, 10, 31, 18, 30) })).toBe(true);
  });

  it('never a back-up yet: right away, if there is something to keep', () => {
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 2, 8) })).toBe(true);
    expect(isAutoBackupDue({ ...base, hasData: false, now: at(2026, 11, 2, 8) })).toBe(false);
  });

  it('off is never needed', () => {
    expect(isAutoBackupDue({ frequency: 'off', hasData: true, now: at(2026, 11, 2, 8) })).toBe(false);
  });

  it('Niet nu on the card waits until the next moment', () => {
    const last = iso(2026, 10, 25, 19);
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 2, 8), lastBackupAt: last, dismissedAt: iso(2026, 11, 2, 7) })).toBe(false);
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 8, 19), lastBackupAt: last, dismissedAt: iso(2026, 11, 2, 7) })).toBe(true);
  });

  it('a broken date counts as no back-up', () => {
    expect(isAutoBackupDue({ ...base, now: at(2026, 11, 2, 8), lastBackupAt: 'gisteren' })).toBe(true);
  });
});

describe('the card on Vandaag', () => {
  const base = { frequency: 'weekly' as const, hasData: true, now: at(2026, 11, 2, 8), lastBackupAt: iso(2026, 10, 25, 19) };

  it('off: the old reminder after 7 days, nothing else', () => {
    expect(backupCardOnToday({ ...base, frequency: 'off', checked: true, reminderDue: true })).toBe('reminder');
    expect(backupCardOnToday({ ...base, frequency: 'off', checked: true, reminderDue: false })).toBeNull();
  });

  it('on: Tijd voor je back-up at the moment, only once it has been checked whether it could be done silently', () => {
    expect(backupCardOnToday({ ...base, checked: false, reminderDue: true })).toBeNull();
    expect(backupCardOnToday({ ...base, checked: true, reminderDue: false })).toBe('due');
    expect(backupCardOnToday({ ...base, checked: true, reminderDue: true, lastBackupAt: iso(2026, 11, 1, 19) })).toBeNull();
  });
});

describe('after a failed attempt', () => {
  it('only again after an hour, not every time you return to the app', () => {
    expect(mayRetryAutoBackup(undefined, at(2026, 11, 2, 8))).toBe(true);
    expect(mayRetryAutoBackup(iso(2026, 11, 2, 8), at(2026, 11, 2, 8, 30))).toBe(false);
    expect(mayRetryAutoBackup(iso(2026, 11, 2, 8), at(2026, 11, 2, 9))).toBe(true);
    expect(mayRetryAutoBackup('kapot', at(2026, 11, 2, 9))).toBe(true);
  });
});

describe('cleaning up old files', () => {
  const days = ['2026-09-06', '2026-09-13', '2026-09-20', '2026-09-27', '2026-10-04', '2026-10-11', '2026-10-18', '2026-10-25', '2026-11-01', '2026-11-08'];

  it('keeps the last 8 and cleans up the oldest', () => {
    expect(filesToPrune(days.map(name), 8)).toEqual([name('2026-09-06'), name('2026-09-13')]);
  });

  it('looks at the date in the name, not at the order of the list', () => {
    expect(filesToPrune([...days].reverse().map(name), 8)).toEqual([name('2026-09-06'), name('2026-09-13')]);
  });

  it('only files ASCEND made itself: a strange name always stays', () => {
    const own = [...days.map(name), 'vakantiefoto.json', 'ascend-2026-01-01.json'];
    const out = filesToPrune(own, 2);
    expect(out).not.toContain('vakantiefoto.json');
    expect(out).not.toContain('ascend-2026-01-01.json');
    expect(out).toHaveLength(8);
  });

  it('keeping everything cleans up nothing', () => {
    expect(filesToPrune(days.map(name), 0)).toEqual([]);
  });

  it('few files: nothing to clean up', () => {
    expect(filesToPrune(days.slice(0, 3).map(name), 8)).toEqual([]);
  });

  it('recognising and remembering a name, without duplicates', () => {
    expect(isAutoBackupName(name('2026-11-01'))).toBe(true);
    expect(isAutoBackupName('ascend-2026-11-01.json')).toBe(false);
    expect(isAutoBackupName('../ascend-2026-11-01.ascend-backup.json')).toBe(false);
    expect(rememberFile([name('2026-11-01')], name('2026-11-01'))).toEqual([name('2026-11-01')]);
    expect(rememberFile([name('2026-11-01')], name('2026-11-08'))).toEqual([name('2026-11-01'), name('2026-11-08')]);
    expect(rememberFile([], 'vreemd.txt')).toEqual([]);
  });

  it('a second name on the same day, if the first is not from ASCEND', () => {
    expect(autoBackupFileName('2026-11-02', 1)).toBe(name('2026-11-02'));
    expect(autoBackupFileName('2026-11-02', 2)).toBe('ascend-2026-11-02-2.ascend-backup.json');
    expect(isAutoBackupName('ascend-2026-11-02-2.ascend-backup.json')).toBe(true);
    expect(isAutoBackupName('ascend-2026-11-02-0.ascend-backup.json')).toBe(false);
    expect(isAutoBackupName('ascend-2026-11-02-1.ascend-backup.json')).toBe(false);
  });

  it('cleaning up looks at day and sequence number: -2 is newer than the ordinary name of that day', () => {
    const own = [name('2026-11-01'), 'ascend-2026-11-01-2.ascend-backup.json', name('2026-10-25'), 'ascend-2026-11-08-10.ascend-backup.json', 'ascend-2026-11-08-9.ascend-backup.json'];
    expect(filesToPrune(own, 2)).toEqual([name('2026-10-25'), name('2026-11-01'), 'ascend-2026-11-01-2.ascend-backup.json']);
  });
});

describe('what the user reads', () => {
  it('where the last back-up is', () => {
    expect(backupWhereText({ kind: 'folder', label: 'Documenten/ASCEND' })).toBe('In Documenten/ASCEND');
    expect(backupWhereText({ kind: 'download' })).toBe('In je downloads');
    expect(backupWhereText({ kind: 'file' })).toBe('Op de plek die je koos');
    expect(backupWhereText(undefined)).toBeUndefined();
  });

  it('a failed back-up says what you can do, in one sentence', () => {
    for (const reason of ['permission', 'folder', 'write', 'timeout'] as const) {
      for (const platform of ['app', 'browser'] as const) {
        const text = autoBackupFailureText(reason, platform);
        expect(text.startsWith('De automatische back-up lukte niet')).toBe(true);
        expect(text).not.toMatch(/[\u2013\u2014!]/);
      }
    }
    expect(autoBackupFailureText('permission', 'app')).toContain('Vaste map');
    expect(autoBackupFailureText('folder', 'browser')).toContain('Vaste map');
  });
});

describe('the back-up card while you make a back-up', () => {
  it('keeps the kind it had at the tap while busy and while the outcome shows, so its sheet stays', () => {
    for (const held of ['reminder', 'due'] as const) {
      expect(shownBackupCard({ live: null, held, busy: true, hasResult: false })).toBe(held);
      expect(shownBackupCard({ live: null, held, busy: false, hasResult: true })).toBe(held);
    }
  });
  it('follows the app again after "Begrepen" or a cancelled back-up', () => {
    expect(shownBackupCard({ live: null, held: 'due', busy: false, hasResult: false })).toBe(null);
    expect(shownBackupCard({ live: 'due', held: 'due', busy: false, hasResult: false })).toBe('due');
  });
});

describe('where the last back-up is, on an iPhone', () => {
  it('names the Files app for a download and no place for a share', () => {
    expect(backupWhereText({ kind: 'download' }, true)).toBe('Gedownload, kijk in Bestanden');
    expect(backupWhereText({ kind: 'file' }, true)).toBe('Doorgegeven via Deel');
    expect(backupWhereText({ kind: 'download' })).toBe('In je downloads');
    expect(backupWhereText({ kind: 'file' })).toBe('Op de plek die je koos');
  });
});
