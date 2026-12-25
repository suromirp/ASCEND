import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearDraft, clearDraftIfSame, draftKey, draftNumber, draftSnapshot, loadDraft, saveDraft } from './loggerDraft';

function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('the draft of the tick-off sheet', () => {
  beforeEach(() => vi.stubGlobal('sessionStorage', fakeStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps and returns per session', () => {
    const key = draftKey('tpl_easy_run', 'p1', '2026-10-22');
    saveDraft(key, { notes: 'zwaar', rpe: 7 });
    expect(loadDraft<{ notes: string; rpe: number }>(key)).toEqual({ notes: 'zwaar', rpe: 7 });
    expect(loadDraft(draftKey('tpl_easy_run', 'p2', '2026-10-22'))).toBeUndefined();
  });

  it('a loose training gets a key of training and day', () => {
    expect(draftKey('tpl_x', undefined, '2026-10-22')).not.toBe(draftKey('tpl_x', undefined, '2026-10-23'));
  });

  it('a late yes only clears the draft if it has not changed since Opslaan', () => {
    const key = draftKey('tpl_bike', undefined, '2026-11-15');
    saveDraft(key, { duration: 45 });
    const snapshot = draftSnapshot(key);
    // The screen was opened again with other input: that stays.
    saveDraft(key, { duration: 60 });
    clearDraftIfSame(key, snapshot);
    expect(loadDraft<{ duration: number }>(key)).toEqual({ duration: 60 });
    // Nothing changed: the draft goes.
    clearDraftIfSame(key, draftSnapshot(key));
    expect(loadDraft(key)).toBeUndefined();
  });

  it('clears the draft', () => {
    const key = draftKey('t', 'p', undefined);
    saveDraft(key, { a: 1 });
    clearDraft(key);
    expect(loadDraft(key)).toBeUndefined();
  });

  it('a broken draft gives nothing back instead of an error', () => {
    const key = draftKey('t', 'p', undefined);
    sessionStorage.setItem(key, '{kapot');
    expect(loadDraft(key)).toBeUndefined();
    sessionStorage.setItem(key, '[1,2]');
    expect(loadDraft(key)).toBeUndefined();
  });

  it('works without sessionStorage (the tick-off sheet then simply works)', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => { throw new Error('geblokkeerd'); },
      setItem: () => { throw new Error('geblokkeerd'); },
      removeItem: () => { throw new Error('geblokkeerd'); },
    });
    expect(() => saveDraft('k', { a: 1 })).not.toThrow();
    expect(loadDraft('k')).toBeUndefined();
    expect(() => clearDraft('k')).not.toThrow();
  });

  it('draftNumber takes only numbers and empty', () => {
    expect(draftNumber(45, 30)).toBe(45);
    // A downhill slope stays negative in the draft.
    expect(draftNumber(-2.5, '')).toBe(-2.5);
    expect(draftNumber('', 30)).toBe('');
    expect(draftNumber('abc', 30)).toBe(30);
    expect(draftNumber(undefined, 30)).toBe(30);
  });
});
