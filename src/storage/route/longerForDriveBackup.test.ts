// "Langer voor de rit" and "Liever niet" per training are optional fields: an old backup imports
// without a skipped value and gets the advice, junk drops, and merging loses no "Liever niet".
import { describe, expect, it } from 'vitest';
import { cleanSettings } from '../integrations/backupClean/cleanSettings';
import { mergeSettingsHistory } from '../integrations/backupMerge';
import { migrateLongerForDrive } from '../core/migrations';
import { resolveLongerForDrive } from '../../engine/route/longerForDrive';
import type { AppSettings } from '../core/database';

describe('Langer maken voor de rit in a backup', () => {
  it('without the fields: nothing skipped, the advice Aan', () => {
    const count = { n: 0 };
    const out = cleanSettings({ routeDriveFactor: 3 }, count);
    expect(out && ('routeLongerForDrive' in out || 'routeLongerDeclined' in out)).toBe(false);
    expect(count.n).toBe(0);
    expect(resolveLongerForDrive(out?.routeLongerForDrive)).toBe('on');
  });
  it('valid values stay, junk drops out and is counted', () => {
    const ok = { n: 0 };
    expect(cleanSettings({ routeLongerForDrive: 'off', routeLongerDeclined: ['ps_1'] }, ok)).toMatchObject({ routeLongerForDrive: 'off', routeLongerDeclined: ['ps_1'] });
    expect(ok.n).toBe(0);
    const bad = { n: 0 };
    const out = cleanSettings({ routeLongerForDrive: 'misschien', routeLongerDeclined: ['ps_1', 7] }, bad);
    expect(out && 'routeLongerForDrive' in out).toBe(false);
    expect(out?.routeLongerDeclined).toEqual(['ps_1']);
    expect(bad.n).toBe(2);
    expect(migrateLongerForDrive({ routeLongerDeclined: 'x' })).toEqual({ value: {}, skipped: 1 });
  });
  it('merging keeps every Liever niet of both sides', () => {
    const merged = mergeSettingsHistory({ routeLongerDeclined: ['ps_a'] } as AppSettings, { routeLongerDeclined: ['ps_b', 'ps_a'] });
    expect([...(merged.routeLongerDeclined ?? [])].sort()).toEqual(['ps_a', 'ps_b']);
  });
});
