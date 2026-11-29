// I-185: Langer maken voor de rit en Liever niet per training zijn optionele velden. Een oude back-up zonder de velden
// importeert zonder overgeslagen waarde en krijgt het advies; rommel valt weg; samenvoegen verliest geen Liever niet.
import { describe, expect, it } from 'vitest';
import { cleanSettings } from './backupClean';
import { mergeSettingsHistory } from './backupMerge';
import { migrateLongerForDrive } from './migrations';
import { resolveLongerForDrive } from '../engine/longerForDrive';
import type { AppSettings } from './database';

describe('Langer maken voor de rit in een back-up', () => {
  it('zonder de velden: niets overgeslagen, het advies Aan', () => {
    const count = { n: 0 };
    const out = cleanSettings({ routeDriveFactor: 3 }, count);
    expect(out && ('routeLongerForDrive' in out || 'routeLongerDeclined' in out)).toBe(false);
    expect(count.n).toBe(0);
    expect(resolveLongerForDrive(out?.routeLongerForDrive)).toBe('on');
  });
  it('geldige waarden blijven, rommel valt weg en telt', () => {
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
  it('samenvoegen houdt elke Liever niet van beide kanten', () => {
    const merged = mergeSettingsHistory({ routeLongerDeclined: ['ps_a'] } as AppSettings, { routeLongerDeclined: ['ps_b', 'ps_a'] });
    expect([...(merged.routeLongerDeclined ?? [])].sort()).toEqual(['ps_a', 'ps_b']);
  });
});
