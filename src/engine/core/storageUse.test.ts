import { describe, expect, it } from 'vitest';
import { ANDROID_BACKUP_WARN_TEXT, formatSize, storageUseText } from './storageUse';

describe('formatSize', () => {
  it('B, KB, MB and GB with a comma', () => {
    expect(formatSize(512)).toBe('512 B');
    expect(formatSize(850_000)).toBe('850 KB');
    expect(formatSize(4_200_000)).toBe('4,2 MB');
    expect(formatSize(24_000_000)).toBe('24 MB');
    expect(formatSize(1_400_000_000)).toBe('1,4 GB');
  });
});

describe('storageUseText', () => {
  it('not measured yet: nothing', () => {
    expect(storageUseText(undefined)).toBeUndefined();
  });

  it('ordinary: what the app uses and what the browser gives', () => {
    expect(storageUseText({ kind: 'measured', usage: 24_000_000, quota: 2_000_000_000 })).toEqual({ value: '24 MB', sub: 'Van de 2 GB die beschikbaar is' });
  });

  it('without a quota only the use', () => {
    expect(storageUseText({ kind: 'measured', usage: 1_000_000 })).toEqual({ value: '1 MB' });
    expect(storageUseText({ kind: 'measured', usage: 1_000_000, quota: 0 })).toEqual({ value: '1 MB' });
  });

  it('tight from 80 %, with a warning', () => {
    expect(storageUseText({ kind: 'measured', usage: 79, quota: 100 })?.tight).toBeUndefined();
    const tight = storageUseText({ kind: 'measured', usage: 860_000_000, quota: 1_000_000_000 })!;
    expect(tight.tight).toBe(true);
    expect(tight.value).toBe('860 MB');
    expect(tight.sub).toBe('Bijna vol: 86 % van 1 GB. Maak een back-up en ruim reeksen op');
  });

  it('not available or too slow: a neat text, dimmed', () => {
    expect(storageUseText({ kind: 'unavailable' })).toMatchObject({ value: 'Niet te zien', dim: true });
    expect(storageUseText({ kind: 'timeout' })).toMatchObject({ value: 'Niet te zien', dim: true });
    expect(storageUseText({ kind: 'timeout' })!.sub).toContain('niet op tijd');
  });
});

describe('the back-up of Android', () => {
  it('above 20 MB in the app a line in amber', () => {
    const r = storageUseText({ kind: 'measured', usage: 21_000_000, quota: 1_000_000_000 }, true);
    expect(r).toMatchObject({ value: '21 MB', tight: true, sub: ANDROID_BACKUP_WARN_TEXT });
  });
  it('not in the browser and not below 20 MB', () => {
    expect(storageUseText({ kind: 'measured', usage: 21_000_000, quota: 1_000_000_000 })?.tight).toBeUndefined();
    expect(storageUseText({ kind: 'measured', usage: 19_000_000, quota: 1_000_000_000 }, true)?.tight).toBeUndefined();
  });
});
